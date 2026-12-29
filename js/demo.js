/* Live routing demo: sample tickets arrive, get routed, and the side panel shows
   similar past requests. Also renders the ticker chips. Exposed as window.Demo. */
(function () {
  'use strict';
  const { esc, reduced } = window.FX;
  const POOL = window.DISTMO.tickets;
  const ROWS = 5;
  const TICK_MS = 2800;
  const ROUTE_MS = 950;

  let head = 2;
  let timer = null, routeTimer = null;
  let paused = false, inView = false;
  const $ = (id) => document.getElementById(id);

  const at = (k) => POOL[((head - k) % POOL.length + POOL.length) % POOL.length];

  function rowHtml(item, k, cls) {
    const fb = !!item.fallback;
    const tag = fb ? 'A person or your AI' : item.tag;
    return `<li class="row ${fb ? 'fb' : ''} ${cls}">
      <div class="row-text"><small>Invented example</small>${esc(item.text)}</div>
      <span class="row-tag">${esc(tag)}</span>
      <div class="row-conf"><span>${fb ? 'unsure' : 'confident'}</span><span class="meter"><i style="--c:${item.conf}"></i></span></div>
      <span class="scan-label">routing…</span>
    </li>`;
  }

  function render(animate) {
    const list = $('inboxList');
    if (!list) return;
    list.innerHTML = Array.from({ length: ROWS }, (_, k) => {
      const cls = !animate ? '' : (k === 0 ? 'enter routing' : 'shift');
      return rowHtml(at(k), k, cls);
    }).join('');
  }

  function latestRouted() {
    for (let k = 0; k < POOL.length; k++) {
      const it = at(k);
      if (!it.fallback) return it;
    }
    return POOL[0];
  }

  function updateWhy(item) {
    const panel = $('whyPanel');
    if (!panel) return;
    $('whyTag').textContent = item.tag;
    $('whyQ').textContent = `\u201C${item.text}\u201D`;
    const ref = (text) => `<small>Past ticket \u2192 ${esc(item.tag)}</small>\u201C${esc(text)}\u201D`;
    $('whyA').innerHTML = ref(item.a);
    $('whyB').innerHTML = ref(item.b);
    panel.classList.remove('pulse');
    void panel.offsetWidth; // restart the CSS animation
    panel.classList.add('pulse');
  }

  function tick() {
    head = (head + 1) % POOL.length;
    const animate = !reduced();
    render(animate);
    clearTimeout(routeTimer);
    const finish = () => {
      const first = document.querySelector('#inboxList .row');
      if (first) first.classList.remove('routing');
      if (!at(0).fallback) updateWhy(at(0));
    };
    if (animate) routeTimer = setTimeout(finish, ROUTE_MS); else finish();
  }

  function schedule() {
    clearInterval(timer);
    timer = null;
    if (paused || !inView || reduced()) return;
    timer = setInterval(tick, TICK_MS);
  }

  function initControls() {
    const toggle = $('demoToggle');
    const next = $('demoNext');
    if (toggle) toggle.addEventListener('click', () => {
      paused = !paused;
      toggle.textContent = paused ? 'Play' : 'Pause';
      toggle.setAttribute('aria-pressed', String(paused));
      schedule();
    });
    if (next) next.addEventListener('click', () => { tick(); schedule(); });
    if (reduced() && toggle) toggle.hidden = true;
  }

  function initTicker() {
    const rows = document.querySelectorAll('.ticker-row');
    const chip = (it) => `<span class="chip">${esc(it.text)}<span class="chip-tag ${it.fallback ? 'fb' : ''}">${esc(it.fallback ? 'a person or your AI' : it.tag)}</span></span>`;
    rows.forEach((row, r) => {
      const order = r === 0 ? POOL : POOL.slice().reverse();
      const html = order.map(chip).join('');
      row.innerHTML = html + html; // doubled for a seamless loop
    });
  }

  /* The recorded demo, shown under the animated one as soon as DISTMO.demoVideo is set. */
  function initVideo() {
    const box = $('demoVideo');
    const video = window.DISTMO.demoVideo;
    if (!box || !video || !video.src) return;
    const captions = video.captions ? `<track kind="captions" srclang="en" label="English" src="${esc(video.captions)}" default>` : '';
    box.innerHTML = `<video controls playsinline preload="metadata" src="${esc(video.src)}" poster="${esc(video.poster || '')}" aria-label="${esc(video.title || 'distmo demo')}">${captions}</video>`;
    box.querySelector('video').addEventListener('error', () => { box.hidden = true; }); // never leave a broken player
    box.hidden = false;
  }

  function init() {
    if (!$('inboxList')) return;
    initTicker();
    initVideo();
    render(false);
    updateWhy(latestRouted());
    initControls();
    const grid = document.querySelector('.demo-grid');
    if (!grid || !('IntersectionObserver' in window)) { inView = true; schedule(); return; }
    const demoObserver = new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
      schedule();
    }, { threshold: 0.25 });
    demoObserver.observe(grid);
  }

  window.Demo = Object.freeze({ init });
})();
