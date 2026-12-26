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

  /* ---- split headings into masked words ---- */
  function splitWords(el) {
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map((w, i) =>
      `<span class="sw-line" aria-hidden="true"><span class="sw-word" style="--i:${i}">${esc(w)}</span></span>`
    ).join(' ');
  }

  /* ---- anything that counts ----
     Calls draw(0..1) for ms milliseconds. A timer, not only animation frames, makes sure draw(1) happens:
     also when frames are slow or paused, and at once when the tab goes to the background. */
  const COUNT_MS = 1300;
  const FINISH_GRACE_MS = 100;   // the timer ends the count by 1.4 s even if no frame ever ran

  function playFor(ms, draw) {
    if (reduced() || document.hidden) { draw(1); return () => {}; }
    let done = false, timer = 0;
    const onHide = () => { if (document.hidden) finish(); };
    function finish() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHide);
      draw(1);
    }
    timer = setTimeout(finish, ms + FINISH_GRACE_MS);
    document.addEventListener('visibilitychange', onHide);
    const t0 = performance.now();
    const step = () => {
      if (done) return;
      const k = (performance.now() - t0) / ms;
      if (k >= 1) { finish(); return; }
      draw(k);
      requestAnimationFrame(step);
    };
    draw(0);
    requestAnimationFrame(step);
    return finish;
  }

  /* The HTML already holds each final value (for crawlers, link previews and no-JS readers);
     this only replays it from 0, and ends on the exact text from the HTML. */
  function countUp(el) {
    const target = parseFloat(el.dataset.count), final = el.textContent;
    const digits = parseInt(el.dataset.dec || '0', 10), suffix = el.dataset.suffix || '';
    playFor(COUNT_MS, (k) => {
      el.textContent = k >= 1 ? final : (target * (1 - Math.pow(1 - k, 4))).toFixed(digits) + suffix;
    });
  }

  /* ---- reveal on enter ----
     Reveals fire while an element is still below the fold (positive bottom margin),
     so text has finished moving by the time it is on screen. Anything already on
     screen at load is shown at once, with no transition. */
  const REVEAL_LEAD = '0px 0px 25% 0px';

  function initReveal() {
    document.querySelectorAll('[data-split]').forEach(splitWords);
    const targets = Array.from(document.querySelectorAll('[data-reveal], [data-split], .card'));
    const show = (el) => el.classList.add('in');
    if (!('IntersectionObserver' in window) || reduced()) { targets.forEach(show); return; }

    const vh = window.innerHeight;
    const isOnScreen = (el) => { const r = el.getBoundingClientRect(); return r.top < vh && r.bottom > 0; };
    const onScreen = targets.filter(isOnScreen);
    // Numbers count up only if they are on screen at load. Anywhere else they simply show their value.
    Array.from(document.querySelectorAll('[data-count]')).filter(isOnScreen).forEach(countUp);
    onScreen.forEach((el) => { el.classList.add('instant'); show(el); });
    requestAnimationFrame(() => requestAnimationFrame(() => onScreen.forEach((el) => el.classList.remove('instant'))));

    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        show(e.target);
        revealObserver.unobserve(e.target);
      });
    }, { threshold: 0, rootMargin: REVEAL_LEAD });
    targets.filter((el) => !onScreen.includes(el)).forEach((el) => revealObserver.observe(el));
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
    reduced, clamp, lerp, esc, pinProgress, playFor,
    initReveal, initMagnetic, initSpotlight, initChrome, initMarquees
  });
})();
