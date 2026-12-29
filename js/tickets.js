/* Results show: every dot is one real test request. The dots tell the results as you scroll.
   Act 0 a cloud, act 1 the Baton Rouge rows, act 2 one ball of 100 dots (86 of them right),
   act 3 the Bloomington rows.
   The text lives in the HTML; this file moves the dots and picks which act is on. Exposed as window.Tickets.

   Dots ease toward targets on their own clock, so a fast scroll never leaves a result half drawn.
   Reduced motion, or a screen too short to pin (a phone on its side): the acts are stacked and each
   final state is drawn once. */
(function () {
  'use strict';
  const { clamp, reduced, pinProgress, playFor } = window.FX;

  const BATON = 2881, BLOOM = 2977;      // test requests per city; each table row shows every one of them
  const PER_ROW = [0, BATON, 0, BLOOM];  // dots in one table row, per act
  const DOTS = BATON * 4;                // the most any act needs: four Baton Rouge rows
  const BALL = 100, BALL_RIGHT = 86;     // "in its top 3 for 86 of 100 requests"
  const BALL_EDGE = 1.08;                // how far round the ball the dots reach, in radians (all 100 face you)
  const BALL_SWAY = 0.12;                // the ball rocks a little instead of spinning, so it stays countable

  /* Share of the pinned scroll at which each act begins. */
  const ACT_STARTS = [0, 0.16, 0.44, 0.7];
  const JUMP_INSET = 0.03;               // land a little inside an act when jumping to it

  const RACE_MS = 1300, RACE_HOLD = 0.2; // the first fifth lets the rows form before they light up
  const DPR_MAX = 2;
  const NARROW = 900;                    // same breakpoint as results.css
  const MIN_LIVE_HEIGHT = 580, MIN_LIVE_HEIGHT_NARROW = 610;
  const SCATTER_TRIES = 40;              // stop looking for a free spot when the text fills the screen
  const SLOW_FRAME_MS = 40, SAMPLE_FRAMES = 50; // above 33 ms, so a phone saving power at 30 fps is not "slow"
  const CLOUD_PAD = 34, CLOUD_FADE = 1.1; // room around the cloud's text, and how fast the cloud thins out
  const SWAY_PX = 9;
  const PUSH_RADIUS = 90, PUSH_PX = 26;
  const LABEL_ROOM = 62, LABEL_GAP = 14; // space kept under the ball for its caption
  const ROUND_FROM = 4;                  // dots this big are drawn as circles, smaller ones as squares
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));

  const OFF = 0, GREY_LOW = 1, GREY = 2, ORANGE = 3;
  const TONES = ['#2b2c2e', '#5c5f63', '#a4a8ad', '#ff4d00'];

  const $ = (id) => document.getElementById(id);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  let section, stage, canvas, ctx, acts, rail, groups;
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
  const homeX = new Float32Array(BATON), homeY = new Float32Array(BATON); // resting place in the cloud
  const rate = floats(), tone = new Uint8Array(DOTS);
  const ra = Float32Array.from({ length: BLOOM }, Math.random);
  const rb = Float32Array.from({ length: BLOOM }, Math.random);

  /* ---------- layout: read the empty slots the CSS lays out ---------- */
  function measure() {
    const base = stage.getBoundingClientRect();
    const box = (el) => {
      const r = el.getBoundingClientRect();
      const left = r.left - base.left, top = r.top - base.top;
      return { x: left, y: top, w: r.width, h: r.height, cx: left + r.width / 2, cy: top + r.height / 2 };
    };
    /* The ball fills its slot; the caption (in the HTML) hangs just below it through --below. */
    const ball = (el) => {
      const b = box(el), r = Math.max(8, Math.min(b.w / 2, (b.h - LABEL_ROOM) / 2));
      const cy = b.cy - LABEL_ROOM / 2;
      el.style.setProperty('--below', `${Math.round(cy + r - b.y + LABEL_GAP)}px`);
      return { cx: b.cx, cy, r };
    };
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    W = base.width; H = base.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scatterCloud(box(acts[0]), box(acts[0].querySelector('.act-text')));
    L = { rows: groups.map((g) => g.bars.map(box)), ball: ball($('slotBall')) };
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
    for (let i = 0; i < BATON; i++) [homeX[i], homeY[i]] = outside();
  }

  /* ---------- targets for each act ---------- */
  const shrinkFrom = (i) => ts.fill(0, i);

  function aimCloud(time) {
    shrinkFrom(BATON);
    for (let i = 0; i < DOTS; i++) {
      const k = i % BATON, phase = ra[k] * Math.PI * 2;
      tx[i] = homeX[k] + Math.cos(time * 0.4 + phase) * SWAY_PX;
      ty[i] = homeY[k] + Math.sin(time * 0.3 + phase) * SWAY_PX;
      if (i < BATON) ts[i] = 1.6 + ra[(k * 7) % BATON] * 2.2;
      tone[i] = k % 3 ? GREY_LOW : GREY;
      rate[i] = 2 + rb[k] * 3;
    }
  }

  /* One table row: one dot per request, filled from the left and lit up to the share that was right. */
  function aimRow(b, from, count, m, top) {
    const down = Math.max(1, Math.round(Math.sqrt(count * b.h / b.w)));
    const across = Math.ceil(count / down);
    const cw = b.w / across, ch = b.h / down;
    const size = Math.min(cw, ch) * 0.68;
    const lit = m.ours ? ORANGE : GREY;
    const on = Math.round(Math.min(m.share, race * top) * count);
    for (let i = 0; i < count; i++) {
      const j = from + i, col = Math.floor(i / down);
      tx[j] = b.x + (col + 0.5) * cw;
      ty[j] = b.y + ((i % down) + 0.5) * ch;
      ts[j] = size;
      tone[j] = i < on ? lit : OFF;
      rate[j] = 3 + 4 * (1 - col / across) + ra[i] * 2;    // the left side lands first
    }
  }

  function aimRows(which) {
    const g = groups[which], count = PER_ROW[which];
    shrinkFrom(count * g.scores.length);
    g.scores.forEach((m, i) => aimRow(L.rows[which][i], i * count, count, m, g.top));
  }

  /* 100 places on the side of a ball that faces you. The 14 wrong ones sit together, lower right. */
  const ballSpots = (() => {
    const depth = 1 - Math.cos(BALL_EDGE), rim = Math.sin(BALL_EDGE);
    const spots = Array.from({ length: BALL }, (_, i) => {
      const angle = Math.acos(1 - ((i + 0.5) / BALL) * depth), a = i * GOLDEN, d = Math.sin(angle) / rim;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, near: Math.sqrt(Math.cos(angle)) };
    });
    const corner = (p) => Math.hypot(p.x - 0.72, p.y - 0.72);
    return spots.sort((p, q) => corner(q) - corner(p));   // farthest from that corner first, so the last 14 are the group
  })();

  /* Every request flies into one of the 100 dots. */
  function aimBall(time) {
    const b = L.ball, turn = Math.sin(time * 0.5) * BALL_SWAY, c = Math.cos(turn), n = Math.sin(turn);
    const reach = b.r * 0.94, size = b.r * 0.135;
    shrinkFrom(BATON);
    for (let i = 0; i < BATON; i++) {
      const k = i % BALL, p = ballSpots[k];
      tx[i] = b.cx + (p.x * c - p.y * n) * reach;
      ty[i] = b.cy + (p.x * n + p.y * c) * reach;
      ts[i] = size * p.near;
      tone[i] = k < BALL_RIGHT ? ORANGE : GREY;
      rate[i] = 3 + ra[i] * 4;
    }
  }

  function aim(which, time) {
    if (which === 0) aimCloud(time);
    else if (which === 2) aimBall(time);
    else aimRows(which);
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

  function writeNumbers(g) {
    g.scores.forEach((m) => setText(m.el, `${Math.round(Math.min(race * g.top, m.share) * 100)}%`));
  }

  /* The race plays each time you scroll down into a table. FX.playFor ends it on time whatever happens. */
  function onActChange(before) {
    endRace();
    const g = groups[act];
    if (!g.scores.length || before !== act - 1) return;
    endRace = playFor(RACE_MS, (k) => {
      race = easeOut(clamp((k - RACE_HOLD) / (1 - RACE_HOLD), 0, 1));
      writeNumbers(g);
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
    groups = acts.map((el) => {
      const scores = Array.from(el.querySelectorAll('.acc'), (n) => ({ el: n, share: Number(n.dataset.v) / 100, ours: n.classList.contains('hot') }));
      return { scores, bars: Array.from(el.querySelectorAll('.bar')), top: Math.max(0, ...scores.map((m) => m.share)) };
    });
    rail = Array.from(section.querySelectorAll('.show-rail button'));

    setMode();
    if (live) { aim(act, 0); jumpToTargets(); }
    listen();
    // The web font changes how much room the text takes, so lay the dots out again once it is in.
    if (document.fonts) { document.fonts.ready.then(setMode); document.fonts.addEventListener('loadingdone', setMode); }
  }

  window.Tickets = Object.freeze({ init });
})();
