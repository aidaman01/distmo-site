/* Hero canvas: a wide, slow galaxy of particles (your past requests) that condenses
   into a small, dense, spinning orb (distmo) as the hero scrolls. Exposed as window.Hero.

   Performance: particle count is capped, the loop pauses when the hero is off screen or
   the tab is hidden, and if frames stay slow the canvas drops to the static final state.
   Reduced motion: only the static final state is drawn. */
(function () {
  'use strict';
  const { clamp, lerp, reduced } = window.FX;

  const ACCENT = [255, 77, 0];
  const GREY = [150, 155, 160];
  const SHADES = 24;
  const MOUSE_RADIUS = 130;
  const DPR_CAP = 1.5;
  const MAX_PARTS_WIDE = 1400;
  const MAX_PARTS_NARROW = 700;
  const NARROW = 760;
  const SAMPLE_FRAMES = 60;        // frames per frame-rate sample
  const WARMUP_FRAMES = 30;        // ignore the first frames after (re)starting
  const SLOW_FRAME_MS = 28;        // average above this (~36 fps) counts as slow
  const SIDE_GAP = 48;             // space between the hero text and the orb

  const palette = Array.from({ length: SHADES }, (_, i) => {
    const t = i / (SHADES - 1);
    const c = GREY.map((g, k) => Math.round(lerp(g, ACCENT[k], t)));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  });
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  let canvas, ctx, W = 0, H = 0;
  let L = null;                    // cached layout, rebuilt on resize
  let parts = [];
  let progress = 0, shown = 0;
  let running = false, onScreen = true, isStatic = false;
  const perf = { frames: 0, total: 0, last: 0, warm: 0, slow: 0, thinned: false };
  const mouse = { x: -9999, y: -9999 };
  const labels = {};

  /* Place the orb where it never sits on the text: beside the copy when there is room,
     otherwise in the free band between the nav and the copy. */
  function measureLayout() {
    const c = canvas.getBoundingClientRect();
    const copy = document.querySelector('.hero-copy');
    const nav = document.getElementById('nav');
    const navBottom = nav ? nav.getBoundingClientRect().height : 68;
    let textRight = W * 0.5, copyTop = H * 0.3;
    if (copy) {
      // Measure the text itself, not the full-width block boxes around it.
      const kids = Array.from(copy.children).map((k) => {
        const range = document.createRange();
        range.selectNodeContents(k);
        return range.getBoundingClientRect();
      });
      textRight = Math.max(...kids.map((r) => r.right)) - c.left;
      copyTop = Math.min(...kids.map((r) => r.top)) - c.top;
    }
    const sideRoom = W - textRight - SIDE_GAP;
    const sideRadius = Math.min(Math.min(W, H) * 0.13, sideRoom / 2.8);
    if (W >= NARROW && sideRadius >= 56) {
      return { side: true, cx: W * 0.64, cy: H * 0.48, cr: W * 0.48, ox: textRight + SIDE_GAP + sideRoom / 2, oy: H * 0.48, or: sideRadius, dim: 1 };
    }
    const band = Math.max(0, copyTop - navBottom);
    const or = clamp(band / 2 - 14, 20, W * 0.12);
    return { side: false, cx: W * 0.5, cy: H * 0.5, cr: Math.max(W, H) * 0.55, ox: W * 0.7, oy: navBottom + Math.max(band, or * 2 + 28) / 2, or, dim: 0.55 };
  }

  function build() {
    const cap = W < NARROW ? MAX_PARTS_NARROW : MAX_PARTS_WIDE;
    const count = Math.round(clamp((W * H) / 700, 400, cap));
    const golden = Math.PI * (3 - Math.sqrt(5));
    parts = Array.from({ length: count }, (_, i) => {
      const y = 1 - (i / (count - 1)) * 2;
      const rr = Math.sqrt(1 - y * y);
      const th = golden * i;
      return {
        r: Math.pow(Math.random(), 1.4),            // radius share in the galaxy (dense core)
        a: Math.random() * Math.PI * 2,              // galaxy angle
        flat: 0.45 + Math.random() * 0.25,           // vertical squash
        sx: Math.cos(th) * rr, sy: y, sz: Math.sin(th) * rr, // sphere point
        d: Math.random(),                            // stagger delay
        size: 1 + Math.random() * 1.6,
        ox: 0, oy: 0                                 // mouse offset; mutated in place in the hot loop
      };
    });
    perf.thinned = false;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    L = measureLayout();
    build();
    if (isStatic) drawStatic();
  }

  function placeLabels(p) {
    if (labels.llm) {
      labels.llm.style.transform = `translate(${L.cx + L.cr * 0.28}px, ${L.cy - L.cr * 0.3}px)`;
      labels.llm.classList.toggle('on', L.side && shown > 0 && p < 0.3);
    }
    if (labels.orb) {
      labels.orb.style.transform = `translate(${L.ox - L.or * 0.45}px, ${L.oy + L.or * 1.3}px)`;
      labels.orb.classList.toggle('on', L.side && p > 0.72);
    }
  }

  function draw(time) {
    const p = progress;
    ctx.clearRect(0, 0, W, H);

    const glowA = clamp((p - 0.35) / 0.5, 0, 1);
    if (glowA > 0) {
      const g = ctx.createRadialGradient(L.ox, L.oy, 0, L.ox, L.oy, L.or * 3.2);
      g.addColorStop(0, `rgba(255,77,0,${0.28 * glowA})`);
      g.addColorStop(1, 'rgba(255,77,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(L.ox - L.or * 3.2, L.oy - L.or * 3.2, L.or * 6.4, L.or * 6.4);
    }

    const spin = time * 0.00035;
    const cosS = Math.cos(spin), sinS = Math.sin(spin);
    const tilt = 0.35, cosT = Math.cos(tilt), sinT = Math.sin(tilt);

    for (let i = 0; i < parts.length; i++) {
      const q = parts[i];
      const ang = q.a + time * (0.00006 / (0.25 + q.r));
      const gx = L.cx + Math.cos(ang) * q.r * L.cr;
      const gy = L.cy + Math.sin(ang) * q.r * L.cr * q.flat;

      const x1 = q.sx * cosS + q.sz * sinS;
      const z1 = -q.sx * sinS + q.sz * cosS;
      const y2 = q.sy * cosT - z1 * sinT;
      const z2 = q.sy * sinT + z1 * cosT;
      const bx = L.ox + x1 * L.or;
      const by = L.oy + y2 * L.or;

      const t = easeInOut(clamp((p - q.d * 0.3) / 0.62, 0, 1));
      const swirl = Math.sin(t * Math.PI) * 60 * (q.d - 0.5);
      let x = lerp(gx, bx, t) + swirl;
      let y = lerp(gy, by, t) - swirl * 0.6;

      const dx = x - mouse.x, dy = y - mouse.y;
      const dist2 = dx * dx + dy * dy;
      let tx = 0, ty = 0;
      if (dist2 < MOUSE_RADIUS * MOUSE_RADIUS && t < 0.9) {
        const dist = Math.sqrt(dist2) || 1;
        const f = (1 - dist / MOUSE_RADIUS) * 42 * (1 - t);
        tx = (dx / dist) * f; ty = (dy / dist) * f;
      }
      q.ox = lerp(q.ox, tx, 0.08); q.oy = lerp(q.oy, ty, 0.08);
      x += q.ox; y += q.oy;

      const depth = (z2 + 1) / 2;
      const alpha = lerp((0.3 + (1 - q.r) * 0.6) * L.dim, 0.25 + depth * 0.75, t) * shown;
      const shade = Math.round(clamp(t * (0.55 + depth * 0.45), 0, 1) * (SHADES - 1));
      const s = lerp(q.size, q.size * (0.7 + depth * 0.9), t);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = palette[shade];
      ctx.fillRect(x, y, s, s);
    }
    ctx.globalAlpha = 1;
    placeLabels(p);
  }

  /* Final state, no motion: the formed orb, drawn once. */
  function drawStatic() {
    progress = 1; shown = 1;
    mouse.x = mouse.y = -9999;
    parts.forEach((q) => { q.ox = 0; q.oy = 0; });
    draw(0);
  }

  function goStatic() {
    isStatic = true;
    running = false;
    drawStatic();
  }

  /* Track average frame time; thin the particles once, then fall back to static. */
  function watchFrameRate(time) {
    const dt = perf.last ? time - perf.last : 0;
    perf.last = time;
    if (perf.warm < WARMUP_FRAMES) { perf.warm++; return; }
    if (dt <= 0 || dt > 250) return; // ignore gaps from tab switches
    perf.total += dt; perf.frames++;
    if (perf.frames < SAMPLE_FRAMES) return;
    const avg = perf.total / perf.frames;
    perf.total = 0; perf.frames = 0;
    if (avg <= SLOW_FRAME_MS) { perf.slow = 0; return; }
    perf.slow++;
    if (!perf.thinned) { perf.thinned = true; parts = parts.filter((_, i) => i % 2 === 0); return; }
    if (perf.slow >= 2) goStatic();
  }

  function frame(time) {
    if (!running) return;
    shown = Math.min(1, shown + 0.04);
    draw(time);
    watchFrameRate(time);
    if (running) requestAnimationFrame(frame);
  }

  function start() {
    if (running || isStatic || !onScreen || document.hidden) return;
    running = true;
    perf.last = 0; perf.warm = 0;
    requestAnimationFrame(frame);
  }

  function stop() { running = false; }

  function init(el) {
    canvas = el;
    ctx = canvas.getContext('2d');
    if (!ctx) return;
    labels.llm = document.getElementById('labelLlm');
    labels.orb = document.getElementById('labelOrb');
    isStatic = reduced();
    resize();
    window.addEventListener('resize', resize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
    if (isStatic) return;

    window.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
    }, { passive: true });
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

    if ('IntersectionObserver' in window) {
      const heroObserver = new IntersectionObserver((entries) => {
        onScreen = entries[0].isIntersecting;
        if (onScreen) start(); else stop();
      });
      heroObserver.observe(canvas.closest('section') || canvas);
    }
    start();
  }

  function setProgress(p) {
    if (!isStatic) progress = p;
  }

  window.Hero = Object.freeze({ init, setProgress });
})();
