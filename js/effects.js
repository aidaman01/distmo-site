/* Shared motion utilities: reveals, split text, counters, magnetic buttons,
   spotlight + tilt, nav/progress, marquees. Exposed as window.FX. */
(function () {
  'use strict';

  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => !!(mq && mq.matches);
  const finePointer = () => window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

  /** Progress (0..1) of an element scrolling through the viewport while pinned. */
  function pinProgress(el) {
    const r = el.getBoundingClientRect();
    const span = r.height - window.innerHeight;
    return span <= 0 ? (r.top <= 0 ? 1 : 0) : clamp(-r.top / span, 0, 1);
  }

  /** Progress (0..1) of an element from entering the bottom to leaving the top. */
  function passProgress(el) {
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    return clamp((vh - r.top) / (vh + r.height), 0, 1);
  }

  /* ---- split headings into masked words ---- */
  function splitWords(el) {
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map((w, i) =>
      `<span class="sw-line" aria-hidden="true"><span class="sw-word" style="--i:${i}">${esc(w)}</span></span>`
    ).join(' ');
  }

  /* ---- count up numbers ---- */
  /* The HTML already holds each final value (for crawlers, link previews and no-JS readers);
     this only replays it from 0 once the number reaches the screen. */
  const COUNT_MS = 1600;
  const formatCount = (el, v) => v.toFixed(parseInt(el.dataset.dec || '0', 10)) + (el.dataset.suffix || '');

  function countUp(el) {
    const target = parseFloat(el.dataset.count);
    const fmt = (v) => formatCount(el, v);
    if (reduced()) { el.textContent = fmt(target); return; }
    const dur = COUNT_MS;
    const t0 = performance.now();
    const step = (t) => {
      const k = clamp((t - t0) / dur, 0, 1);
      el.textContent = fmt(target * (1 - Math.pow(1 - k, 4)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---- reveal on enter ----
     Reveals fire while an element is still below the fold (positive bottom margin),
     so text has finished moving by the time it is on screen. Anything already on
     screen at load is shown at once, with no transition. */
  const REVEAL_LEAD = '0px 0px 25% 0px';
  const COUNT_MARGIN = '0px 0px -8% 0px';
  const COUNT_VISIBLE = 0.6; // share of the number that must be on screen; 1 can fail on sub-pixel layouts

  function initReveal() {
    document.querySelectorAll('[data-split]').forEach(splitWords);
    const targets = Array.from(document.querySelectorAll('[data-reveal], [data-split], .card, [data-count]'));
    const show = (el) => { el.classList.add('in'); if (el.dataset.count) countUp(el); };
    if (!('IntersectionObserver' in window) || reduced()) { targets.forEach(show); return; }
    // Numbers wait at 0 until they reach the screen (the HTML keeps the real values).
    targets.filter((el) => el.dataset.count).forEach((el) => { el.textContent = formatCount(el, 0); });

    const vh = window.innerHeight;
    const onScreen = targets.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top < vh && r.bottom > 0 && !el.dataset.count;
    });
    onScreen.forEach((el) => { el.classList.add('instant'); show(el); });
    requestAnimationFrame(() => requestAnimationFrame(() => onScreen.forEach((el) => el.classList.remove('instant'))));

    const observeOnce = (options) => {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          show(e.target);
          observer.unobserve(e.target);
        });
      }, options);
      return observer;
    };
    // Fades start early; count-ups wait until the number is actually on screen.
    const revealObserver = observeOnce({ threshold: 0, rootMargin: REVEAL_LEAD });
    const countObserver = observeOnce({ threshold: COUNT_VISIBLE, rootMargin: COUNT_MARGIN });
    targets.filter((el) => !onScreen.includes(el))
      .forEach((el) => (el.dataset.count ? countObserver : revealObserver).observe(el));
  }

  /* ---- magnetic buttons ---- */
  function initMagnetic() {
    if (!finePointer() || reduced()) return;
    document.querySelectorAll('[data-magnetic]').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * 0.28;
        const y = (e.clientY - r.top - r.height / 2) * 0.4;
        el.style.transform = `translate(${x}px, ${y}px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  /* ---- cursor spotlight on cards, tilt on tiles ---- */
  function initSpotlight() {
    document.addEventListener('pointermove', (e) => {
      const card = e.target.closest && e.target.closest('[data-spot]');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
      if (card.classList.contains('tile') && !reduced()) {
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty('--ry', `${px * 8}deg`);
        card.style.setProperty('--rx', `${py * -8}deg`);
      }
    }, { passive: true });
    document.addEventListener('pointerout', (e) => {
      const card = e.target.closest && e.target.closest('.tile');
      if (card && !card.contains(e.relatedTarget)) {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      }
    });
  }

  /* ---- nav state + scroll progress ---- */
  function initChrome() {
    const nav = document.getElementById('nav');
    const bar = document.getElementById('progress');
    let last = window.scrollY;
    const update = () => {
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (bar) bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
      if (nav) {
        nav.classList.toggle('solid', y > 40);
        nav.classList.toggle('hide', y > last && y > 400);
      }
      last = y;
    };
    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  /* ---- marquees that speed up with scroll velocity ---- */
  function initMarquees() {
    const rows = Array.from(document.querySelectorAll('[data-marquee]'));
    if (!rows.length) return;
    const state = rows.map((el) => ({ el, dir: parseFloat(el.dataset.marquee) || 1, x: 0, w: 0, on: false }));
    const measure = () => state.forEach((s) => { s.w = s.el.scrollWidth / 2; });
    measure();
    window.addEventListener('resize', measure);
    if (reduced() || !('IntersectionObserver' in window)) return;

    let lastY = window.scrollY, boost = 0, running = false;
    const tick = () => {
      const live = state.filter((s) => s.on && s.w);
      if (!live.length) { running = false; return; } // nothing on screen: stop the loop
      const y = window.scrollY;
      boost = lerp(boost, clamp(Math.abs(y - lastY) * 0.35, 0, 18), 0.12);
      lastY = y;
      live.forEach((s) => {
        s.x -= (0.55 + boost) * s.dir;
        if (s.x <= -s.w) s.x += s.w;
        if (s.x > 0) s.x -= s.w;
        s.el.style.transform = `translate3d(${s.x}px,0,0)`;
      });
      requestAnimationFrame(tick);
    };
    const marqueeObserver = new IntersectionObserver((entries) => {
      entries.forEach((e) => { const s = state.find((x) => x.el === e.target); if (s) s.on = e.isIntersecting; });
      if (!running && state.some((s) => s.on)) { running = true; lastY = window.scrollY; requestAnimationFrame(tick); }
    });
    state.forEach((s) => marqueeObserver.observe(s.el));
  }

  window.FX = Object.freeze({
    reduced, clamp, lerp, esc, pinProgress, passProgress,
    initReveal, initMagnetic, initSpotlight, initChrome, initMarquees
  });
})();
