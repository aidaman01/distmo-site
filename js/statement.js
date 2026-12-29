/* The two-line statement. Everything follows the scroll, so it also plays backwards:
   line 1 lights up word by word and slides up, orange dots fall out of its letters and build line 2,
   then line 2 lights up too. Exposed as window.Statement. */
(function () {
  'use strict';
  const { clamp, lerp, esc, reduced, pinProgress } = window.FX;

  /* Each part as [start, end] of the pinned scroll. */
  const LIGHT_ONE = [0.02, 0.3];
  const SLIDE = [0.32, 0.5];
  const FLY = [0.33, 0.64];
  const SHOW_TWO = [0.68, 0.76];         // the real letters take over from the dots
  const LIGHT_TWO = [0.76, 0.95];

  const DOTS_MAX = 5200, DOTS_MAX_PHONE = 2400, PHONE_W = 760;
  const STEP_MIN = 2;                    // smallest distance between two dots, in px
  const DOT_FILL = 0.86;                 // dot size as a share of that distance
  const FLIGHT = 0.5;                    // share of FLY that one dot is in the air
  const GROW = 0.15;                     // a dot reaches full size in this share of its flight
  const MIX = 0.22;                      // how far dots stray from falling straight down, as a share of the width
  const BEND_PX = 46;
  const DPR_MAX = 2;
  const FOLLOW = 10;                     // how quickly the picture follows the scroll
  const SETTLED = 0.0005;
  const SEED = 41;

  let section, stage, canvas, ctx, lines, words;
  let W = 0, H = 0, lift = 0, dots = [], dotSize = 0;
  let shown = 0, last = 0, running = false;

  const part = (p, [from, to]) => clamp((p - from) / (to - from), 0, 1);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function seededRandom(seed) {
    let s = seed;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  function splitLine(line) {
    line.innerHTML = line.textContent.trim().split(/\s+/).map((w) => `<span class="sw-w">${esc(w)}</span>`).join(' ');
    return Array.from(line.querySelectorAll('.sw-w'));
  }

  /* ---------- where the dots start and land ---------- */
  /* Draws the words exactly where the page shows them, so their pixels can be read. */
  function paintWords(list, base) {
    const sheet = document.createElement('canvas');
    sheet.width = W; sheet.height = H;
    const c = sheet.getContext('2d', { willReadFrequently: true });
    const style = getComputedStyle(list[0]);
    c.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    if ('letterSpacing' in c) c.letterSpacing = style.letterSpacing;
    list.forEach((el) => {
      const r = el.getBoundingClientRect(), m = c.measureText(el.textContent);
      c.save();
      c.translate(r.left - base.left, r.top - base.top + m.fontBoundingBoxAscent);
      c.scale(r.width / (m.width || 1), 1);
      c.fillText(el.textContent, 0, 0);
      c.restore();
    });
    return c.getImageData(0, 0, W, H).data;
  }

  function inkPoints(pixels, step) {
    const points = [];
    for (let y = step / 2; y < H; y += step) {
      for (let x = step / 2; x < W; x += step) {
        if (pixels[(Math.floor(y) * W + Math.floor(x)) * 4 + 3] > 127) points.push({ x, y });
      }
    }
    return points;
  }

  /* Left to right, but loosely, so the dots fall as a cloud and not as a curtain. */
  function looselySorted(points, rand) {
    return points.map((p) => ({ p, key: p.x + (rand() - 0.5) * W * MIX })).sort((a, b) => a.key - b.key).map((o) => o.p);
  }

  function buildDots(base) {
    const rand = seededRandom(SEED);
    const max = W < PHONE_W ? DOTS_MAX_PHONE : DOTS_MAX;
    const landing = paintWords(words[1], base);
    const ink = inkPoints(landing, STEP_MIN).length * STEP_MIN * STEP_MIN;
    const step = Math.max(STEP_MIN, Math.sqrt(ink / max));
    const ends = looselySorted(inkPoints(landing, step), rand);
    const starts = looselySorted(inkPoints(paintWords(words[0], base), step), rand);
    dotSize = step * DOT_FILL;
    if (!starts.length) return [];
    return ends.map((end, i) => ({
      from: starts[Math.floor((i / ends.length) * starts.length)],
      to: end,
      wait: rand() * (1 - FLIGHT),
      bend: (rand() - 0.5) * 2 * BEND_PX
    }));
  }

  function measure() {
    lines[0].style.transform = 'none';   // measure line 1 at its final place
    const base = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);
    W = Math.round(base.width); H = Math.round(base.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lift = (lines[1].getBoundingClientRect().bottom - lines[0].getBoundingClientRect().bottom) / 2;
    dots = W && H ? buildDots(base) : [];
    draw(shown);
  }

  /* ---------- drawing ---------- */
  function light(list, k) {
    const lit = Math.round(k * list.length);
    list.forEach((w, i) => w.classList.toggle('lit', i < lit));
  }

  function drawDots(fly, slideLeft, alpha) {
    ctx.clearRect(0, 0, W, H);
    if (fly <= 0 || alpha <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = getComputedStyle(section).getPropertyValue('--accent');
    ctx.beginPath();
    dots.forEach((d) => {
      const t = clamp((fly - d.wait) / FLIGHT, 0, 1);
      if (t <= 0) return;
      const k = easeInOut(t), r = (dotSize / 2) * Math.min(1, t / GROW);
      const x = lerp(d.from.x, d.to.x, k) + Math.sin(t * Math.PI) * d.bend;
      const y = lerp(d.from.y + slideLeft, d.to.y, k);
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    });
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function draw(p) {
    const slideLeft = (1 - easeInOut(part(p, SLIDE))) * lift;
    const two = part(p, SHOW_TWO);
    lines[0].style.transform = `translateY(${slideLeft.toFixed(2)}px)`;
    lines[1].style.opacity = two.toFixed(3);
    light(words[0], part(p, LIGHT_ONE));
    light(words[1], part(p, LIGHT_TWO));
    drawDots(part(p, FLY), slideLeft, 1 - two);
  }

  /* Runs only while the picture is still catching up with the scroll. */
  function frame(now) {
    const dt = Math.min(now - last, 50) / 1000;
    last = now;
    const target = pinProgress(section);
    const next = shown + (target - shown) * (1 - Math.exp(-dt * FOLLOW));
    running = Math.abs(target - next) > SETTLED;
    shown = running ? next : target;
    draw(shown);
    if (running) requestAnimationFrame(frame);
  }

  function wake() {
    if (running || pinProgress(section) === shown) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function init() {
    section = document.querySelector('[data-scene="statement"]');
    if (!section || reduced()) return;   // reduced motion: both lines simply stand there, in white
    stage = section.querySelector('.wrap');
    canvas = section.querySelector('canvas');
    ctx = canvas.getContext('2d');
    lines = Array.from(section.querySelectorAll('.st-line'));
    words = lines.map(splitLine);
    section.classList.add('is-live');
    shown = pinProgress(section);
    measure();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', measure);
  }

  window.Statement = Object.freeze({ init });
})();
