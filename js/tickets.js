/* Results show: the 2,000 infrastructure test tickets, one dot each, tell the results as you scroll.
   Act 0 a cloud, act 1 four table rows (accuracy), act 2 two orbs (asking the LLM), act 3 eight discs (cost).
   The text lives in the HTML; this file moves the dots and picks which act is on. Exposed as window.Tickets.

   Dots ease toward targets on their own clock, so a fast scroll never leaves a result half drawn.
   Reduced motion, or a screen too short to pin (a phone on its side): the acts are stacked and each
   final state is drawn once. */
(function () {
  'use strict';
  const { clamp, reduced, pinProgress, playFor } = window.FX;

  const TICKETS = 2000;
  const ROWS = 4;                        // one table row per model, each ticket once per row
  const DOTS = TICKETS * ROWS;
  const ASKED = 250;                     // 12.5% of the tickets, 1 in 8, go to Claude Haiku
  const ANSWERED = TICKETS - ASKED;
  const FLOW = 36;                       // dots travelling from distmo to the LLM
  const DISCS = 7, SURE_DISCS = 5;       // "5 to 7 times cheaper": five bright discs, two dim ones
  const DISC_DOTS = ANSWERED / DISCS;    // 250, so the grey disc is the same size
  const DISC_GAP = 0.9;                  // disc size inside its hexagon cell

  /* Share of the pinned scroll at which each act begins. */
  const ACT_STARTS = [0, 0.14, 0.46, 0.74];
  const JUMP_INSET = 0.03;               // land a little inside an act when jumping to it

  const RACE_MS = 1300, RACE_HOLD = 0.2; // the first fifth lets the rows form before they light up
  const DPR_MAX = 2;
  const NARROW = 900;                    // same breakpoint as results.css
  const MIN_LIVE_HEIGHT = 500, MIN_LIVE_HEIGHT_NARROW = 610;
  const SCATTER_TRIES = 40;              // stop looking for a free spot when the text fills the screen
  const SLOW_FRAME_MS = 40, SAMPLE_FRAMES = 50; // above 33 ms, so a phone saving power at 30 fps is not "slow"
  const CLOUD_PAD = 34, CLOUD_FADE = 1.1; // room around the cloud's text, and how fast the cloud thins out
  const SWAY_PX = 9;
  const PUSH_RADIUS = 90, PUSH_PX = 26;
  const LABEL_ROOM = 44;                 // space kept under each round shape for its label
  const ROUND_FROM = 4;                  // dots this big are drawn as circles, smaller ones as squares
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));

  const OFF = 0, GREY_LOW = 1, GREY = 2, ORANGE_LOW = 3, ORANGE = 4;
  const TONES = ['#2b2c2e', '#5c5f63', '#a4a8ad', '#a83606', '#ff4d00'];

  const $ = (id) => document.getElementById(id);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  let section, stage, canvas, ctx, acts, rail, bars, scores, topScore;
  let W = 0, H = 0, L = null, dprCap = DPR_MAX;
  let act = 0;
  let race = 1, endRace = () => {};      // 1 = final numbers; below 1 only while the race runs
  let live = false, running = false, onScreen = false, last = 0;
  const perf = { total: 0, frames: 0 };
  const mouse = { x: -9999, y: -9999 };

  /* Dot state lives in typed arrays and is updated in place: this is the hot loop. */
  const floats = () => new Float32Array(DOTS);
  const x = floats(), y = floats(), s = floats();        // now
  const tx = floats(), ty = floats(), ts = floats();     // target
  const homeX = new Float32Array(TICKETS), homeY = new Float32Array(TICKETS); // resting place in the cloud
  const rate = floats(), tone = new Uint8Array(DOTS);
  const ra = Float32Array.from({ length: TICKETS }, Math.random);
  const rb = Float32Array.from({ length: TICKETS }, Math.random);

  /* ---------- layout: read the empty slots the CSS lays out ---------- */
  function measure() {
    const base = stage.getBoundingClientRect();
    const box = (el) => {
      const r = el.getBoundingClientRect();
      const left = r.left - base.left, top = r.top - base.top;
      return { x: left, y: top, w: r.width, h: r.height, cx: left + r.width / 2, cy: top + r.height / 2 };
    };
    /* A round shape inside a slot; its label (in the HTML) hangs just below it through --below. */
    const hang = (el, below) => el.style.setProperty('--below', `${Math.round(below)}px`);
    const round = (el) => {
      const b = box(el), r = Math.max(8, Math.min(b.w / 2, b.h / 2 - LABEL_ROOM));
      hang(el, r);
      return { ...b, r };
    };
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    W = base.width; H = base.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scatterCloud(box(acts[0]), box(acts[0].querySelector('.act-text')));
    const one = box($('slotOne')), seven = round($('slotSeven'));
    L = {
      rows: bars.map(box),
      orb: round($('slotOrb')), asked: round($('slotAsked')),
      one, seven, disc: Math.min(seven.r / 3, one.w / 2) * DISC_GAP
    };
    hang($('slotOne'), L.disc);
    hang($('slotSeven'), seven.r * 0.9);   // the six outer discs stop a little inside the circle
  }

  /* Scatter every ticket inside the screen, densest around the text but never on it. */
  function scatterCloud(b, text) {
    const rx = text.w / 2 + CLOUD_PAD, ry = text.h / 2 + CLOUD_PAD;
    const outside = () => {
      let spot = [b.cx, b.y];
      for (let n = 0; n < SCATTER_TRIES; n++) {
        const dx = (Math.random() - 0.5) * b.w, dy = (Math.random() - 0.5) * b.h;
        const e = Math.pow(Math.pow(dx / rx, 4) + Math.pow(dy / ry, 4), 0.25);   // rounded box: 1 = its edge
        if (e <= 1) continue;
        spot = [b.cx + dx, b.cy + dy];
        if (Math.random() < 0.12 + Math.exp(-(e - 1) * CLOUD_FADE)) return spot;
      }
      return spot;
    };
    for (let i = 0; i < TICKETS; i++) [homeX[i], homeY[i]] = outside();
  }

  /* ---------- targets for each act ---------- */
  const shrinkFrom = (i) => ts.fill(0, i);

  function aimCloud(time) {
    shrinkFrom(TICKETS);
    for (let i = 0; i < DOTS; i++) {
      const k = i % TICKETS, phase = ra[k] * Math.PI * 2;
      tx[i] = homeX[k] + Math.cos(time * 0.4 + phase) * SWAY_PX;
      ty[i] = homeY[k] + Math.sin(time * 0.3 + phase) * SWAY_PX;
      if (i < TICKETS) ts[i] = 1.6 + ra[(k * 7) % TICKETS] * 2.2;
      tone[i] = k % 3 ? GREY_LOW : GREY;
      rate[i] = 2 + rb[k] * 3;
    }
  }

  /* One table row: 2,000 dots filled from the left, lit up to the share the model got right. */
  function aimRow(b, from, share, lit) {
    const down = Math.max(1, Math.round(Math.sqrt(TICKETS * b.h / b.w)));
    const across = Math.ceil(TICKETS / down);
    const cw = b.w / across, ch = b.h / down;
    const size = Math.min(cw, ch) * 0.68;
    const on = Math.round(Math.min(share, race * topScore) * TICKETS);
    for (let i = 0; i < TICKETS; i++) {
      const j = from + i, col = Math.floor(i / down);
      tx[j] = b.x + (col + 0.5) * cw;
      ty[j] = b.y + ((i % down) + 0.5) * ch;
      ts[j] = size;
      tone[j] = i < on ? lit : OFF;
      rate[j] = 3 + 4 * (1 - col / across) + ra[i] * 2;    // the left side lands first
    }
  }

  function aimDisc(cx, cy, from, color, time) {
    const c = L.disc / Math.sqrt(DISC_DOTS), size = c * 1.3;
    for (let i = 0; i < DISC_DOTS; i++) {
      const j = from + i, d = c * Math.sqrt(i + 0.5), a = i * GOLDEN + time * 0.1;
      tx[j] = cx + Math.cos(a) * d;
      ty[j] = cy + Math.sin(a) * d;
      ts[j] = size;
      tone[j] = color;
      rate[j] = 3.5 + ra[i] * 3;
    }
  }

  /* Each disc is one request: a grey one for Claude Haiku, and one orange disc with six around it for distmo. */
  function aimCost(time) {
    const b = L.seven, step = (L.disc / DISC_GAP) * 2;
    shrinkFrom(TICKETS);
    for (let k = 0; k < DISCS; k++) {
      const a = Math.PI + (k * Math.PI) / 3, d = k ? step : 0;
      aimDisc(b.cx + Math.cos(a) * d, b.cy + Math.sin(a) * d, k * DISC_DOTS, k < SURE_DISCS ? ORANGE : ORANGE_LOW, time);
    }
    aimDisc(L.one.cx, L.one.cy, ANSWERED, GREY, time);
  }

  function aimSphere(b, from, count, time, low, high) {
    const R = b.r;
    const size = clamp(R * 0.028, 2, 7);
    const cosS = Math.cos(time * 0.3), sinS = Math.sin(time * 0.3);
    for (let i = 0; i < count; i++) {
      const v = 1 - ((i + 0.5) / count) * 2, rr = Math.sqrt(1 - v * v), th = GOLDEN * i;
      const px = Math.cos(th) * rr, pz = Math.sin(th) * rr;
      const depth = (pz * cosS - px * sinS + 1) / 2;
      const j = from + i;
      tx[j] = b.cx + (px * cosS + pz * sinS) * R;
      ty[j] = b.cy + v * R;
      ts[j] = size * (0.45 + depth * 0.75);
      tone[j] = depth > 0.45 ? high : low;
      rate[j] = 4 + ra[i] * 3;
    }
  }

  function aimAsk(time) {
    const a = L.orb, b = L.asked;
    shrinkFrom(TICKETS);
    aimSphere(a, 0, ANSWERED, time, ORANGE_LOW, ORANGE);
    aimSphere(b, ANSWERED, ASKED, -time, GREY_LOW, GREY);
    const lift = a.r * 0.6;
    for (let k = 0; k < FLOW; k++) {
      const i = TICKETS + k;
      const u = (time * 0.22 + k / FLOW) % 1, arc = Math.sin(u * Math.PI);
      tx[i] = a.cx + (b.cx - a.cx) * u + arc * lift * (ra[k] - 0.5);
      ty[i] = a.cy + (b.cy - a.cy) * u - arc * lift * rb[k];
      ts[i] = arc * 4.5;
      tone[i] = u < 0.5 ? ORANGE : GREY;
      rate[i] = 14;
    }
  }

  function aim(which, time) {
    if (which === 0) aimCloud(time);
    else if (which === 1) scores.forEach((m, i) => aimRow(L.rows[i], i * TICKETS, m.share, m.ours ? ORANGE : GREY));
    else if (which === 2) aimAsk(time);
    else aimCost(time);
  }

  /* ---------- moving and drawing ---------- */
  function move(dt) {
    for (let i = 0; i < DOTS; i++) {
      const k = 1 - Math.exp(-dt * rate[i]);
      x[i] += (tx[i] - x[i]) * k;
      y[i] += (ty[i] - y[i]) * k;
      s[i] += (ts[i] - s[i]) * k;
    }
  }

  function jumpToTargets() { x.set(tx); y.set(ty); s.set(ts); }

  function drawDots() {
    for (let t = 0; t < TONES.length; t++) {
      ctx.fillStyle = TONES[t];
      ctx.beginPath();
      for (let i = 0; i < DOTS; i++) {
        const d = s[i];
        if (tone[i] !== t || d < 0.25) continue;
        let px = x[i], py = y[i];
        const dx = px - mouse.x, dy = py - mouse.y, d2 = dx * dx + dy * dy;
        if (d2 < PUSH_RADIUS * PUSH_RADIUS) {
          const dist = Math.sqrt(d2) || 1, f = (1 - dist / PUSH_RADIUS) * PUSH_PX;
          px += (dx / dist) * f; py += (dy / dist) * f;
        }
        if (d >= ROUND_FROM) { ctx.moveTo(px + d / 2, py); ctx.arc(px, py, d / 2, 0, Math.PI * 2); }
        else ctx.fillRect(px - d / 2, py - d / 2, d, d);
      }
      ctx.fill();
    }
  }

  /* ---------- numbers that follow the dots ---------- */
  function setText(el, text) { if (el.textContent !== text) el.textContent = text; }

  function writeNumbers() {
    const v = race * topScore * 100;
    scores.forEach((m) => setText(m.el, `${Math.min(v, m.share * 100).toFixed(1)}%`));
  }

  /* The race plays each time you scroll down into the table. FX.playFor ends it on time whatever happens. */
  function onActChange(before) {
    endRace();
    if (act !== 1 || before !== 0) return;
    endRace = playFor(RACE_MS, (k) => {
      race = easeOut(clamp((k - RACE_HOLD) / (1 - RACE_HOLD), 0, 1));
      writeNumbers();
    });
  }

  /* On slow machines draw at normal instead of retina sharpness. */
  function watchFrameRate(ms) {
    if (ms <= 0 || ms > 250) return;
    perf.total += ms; perf.frames++;
    if (perf.frames < SAMPLE_FRAMES) return;
    const slow = perf.total / perf.frames > SLOW_FRAME_MS;
    perf.total = 0; perf.frames = 0;
    if (slow && dprCap > 1) { dprCap = 1; measure(); }
  }

  function frame(now) {
    if (!running) return;
    const ms = last ? now - last : 16;
    last = now;
    const dt = Math.min(ms, 50) / 1000;
    aim(act, now / 1000);
    move(dt);
    ctx.clearRect(0, 0, W, H);
    drawDots();
    watchFrameRate(ms);
    requestAnimationFrame(frame);
  }

  function start() {
    if (!live || running || !onScreen || document.hidden) return;
    running = true; last = 0;
    requestAnimationFrame(frame);
  }

  /* ---------- scroll ---------- */
  const lastIndex = (starts, p) => starts.reduce((found, from, i) => (p >= from ? i : found), 0);

  function onScroll() {
    if (!live) return;
    const p = pinProgress(section);
    const before = act;
    act = lastIndex(ACT_STARTS, p);
    if (act !== before) onActChange(before);
    acts.forEach((el, i) => el.classList.toggle('on', i === act));
    rail.forEach((b, i) => {
      const from = ACT_STARTS[i + 1], to = ACT_STARTS[i + 2] || 1;
      b.style.setProperty('--rp', clamp((p - from) / (to - from), 0, 1).toFixed(3));
      if (i + 1 === act) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    stage.classList.toggle('rail-on', act > 0);
  }

  function jumpTo(p) {
    const span = section.offsetHeight - window.innerHeight;
    const top = section.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (p + JUMP_INSET) * span, behavior: 'smooth' });
  }

  function drawStill() {
    endRace();
    measure();
    ctx.clearRect(0, 0, W, H);
    acts.forEach((_, i) => { ts.fill(0); aim(i, 0); jumpToTargets(); drawDots(); });
    writeNumbers();
  }

  /* Is there room to pin? Uses the height with the phone's address bar showing (.show-ruler is 100svh),
     so the layout never flips while the bar slides away. */
  function canPin() {
    const height = $('showRuler').offsetHeight || window.innerHeight;
    return !reduced() && height >= (window.innerWidth <= NARROW ? MIN_LIVE_HEIGHT_NARROW : MIN_LIVE_HEIGHT);
  }

  /* Pin the stage, or stack the acts. Runs at start and whenever the stage changes size. */
  function setMode() {
    live = canPin();
    section.classList.toggle('live', live);
    if (live) { measure(); onScroll(); start(); return; }
    running = false;
    drawStill();
  }

  /* Phones fire resize when the address bar slides away; only react if the stage really changed. */
  function onResize() {
    const r = stage.getBoundingClientRect();
    if (canPin() !== live || Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1) setMode();
  }

  function listen() {
    let queued = false;
    window.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; onScroll(); });
    }, { passive: true });
    window.addEventListener('resize', onResize);

    rail.forEach((b, i) => b.addEventListener('click', () => jumpTo(ACT_STARTS[i + 1])));

    stage.addEventListener('pointermove', (e) => {
      if (!live || e.pointerType !== 'mouse') return;
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
    }, { passive: true });
    stage.addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });

    document.addEventListener('visibilitychange', () => { if (document.hidden) running = false; else start(); });
    if (!('IntersectionObserver' in window)) { onScreen = true; start(); return; }
    new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      if (onScreen) start(); else running = false;
    }).observe(section);
  }

  function init() {
    section = $('results'); stage = $('showStage'); canvas = $('showCanvas');
    if (!section || !stage || !canvas) return;
    ctx = canvas.getContext('2d');
    if (!ctx) return;
    acts = Array.from(section.querySelectorAll('.act'));
    bars = Array.from(section.querySelectorAll('.bar'));
    scores = Array.from(section.querySelectorAll('.acc'), (el) => ({ el, share: Number(el.dataset.v) / 100, ours: el.classList.contains('hot') }));
    topScore = Math.max(...scores.map((m) => m.share));
    rail = Array.from(section.querySelectorAll('.show-rail button'));

    setMode();
    if (live) { aim(act, 0); jumpToTargets(); }
    listen();
    // The web font changes how much room the text takes, so lay the dots out again once it is in.
    if (document.fonts) { document.fonts.ready.then(setMode); document.fonts.addEventListener('loadingdone', setMode); }
  }

  window.Tickets = Object.freeze({ init });
})();
