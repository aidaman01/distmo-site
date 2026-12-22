/* Scroll-linked scenes: hero distillation, statement word lighting, review queue,
   pinned "how it works" steps and the footer wordmark. Exposed as window.Scenes. */
(function () {
  'use strict';
  const { clamp, esc, reduced, pinProgress } = window.FX;
  const QUEUE_SIZE = 500;
  const QUEUE_FIXED = 304;
  /* Where the card's top edge is, as a share of screen height, when the queue starts and ends. */
  const QUEUE_START = 0.95;
  const QUEUE_END = 0.42;
  const STEP_COUNT = 3;
  const $ = (id) => document.getElementById(id);

  /* Deterministic shuffle so the same 304 cells light up on every visit. */
  function seededPick(n, k, seed) {
    let s = seed;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const idx = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return new Set(idx.slice(0, k));
  }

  /* ---------- builders ---------- */
  function buildStatement() {
    const el = $('statement');
    if (!el) return [];
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map((w) => `<span class="sw-w" aria-hidden="true">${esc(w)}</span>`).join(' ');
    return Array.from(el.querySelectorAll('.sw-w'));
  }

  function buildQueue() {
    const grid = $('queueGrid');
    if (!grid) return null;
    grid.innerHTML = '<i></i>'.repeat(QUEUE_SIZE);
    // The HTML holds the final count for crawlers and no-JS readers; the scroll scene counts up from 0.
    const count = $('queueCount');
    if (count) count.textContent = '0';
    return { cells: Array.from(grid.children), fixed: seededPick(QUEUE_SIZE, QUEUE_FIXED, 77), shown: 0 };
  }

  function buildCoins() {
    const el = $('coins');
    if (!el) return;
    const llm = Array.from({ length: 23 }, (_, i) => `<i class="coin" style="--i:${i}"></i>`).join('');
    el.innerHTML = `<div class="coin-row"><em>LLM</em>${llm}</div>` +
      `<div class="coin-row"><em>distmo</em><i class="coin a" style="--i:24"></i></div>`;
  }

  function buildFlow() {
    const flow = $('flow');
    const stage = $('stage');
    if (!flow || !stage) return;
    const items = window.DISTMO.tickets.slice(0, 8);
    const place = () => {
      const w = stage.clientWidth, h = stage.clientHeight;
      flow.innerHTML = items.map((it, i) => {
        const y = Math.round(h * (0.12 + (i % 4) * 0.22));
        const text = it.text.length > 28 ? `${it.text.slice(0, 26)}…` : it.text;
        return `<span class="chip" style="--y:${y}px;--tx:${Math.round(w / 2 - 40)}px;--ty:${Math.round(h / 2 - y - 14)}px;--dl:${(i * 0.52).toFixed(2)}s">${esc(text)}</span>`;
      }).join('');
    };
    place();
    window.addEventListener('resize', place);
  }

  function buildLanes() {
    const llm = $('laneLlm'), model = $('laneModel');
    if (!llm || !model) return;
    const LANE_SECONDS = 6;
    const CHIP_SPACE_PX = 230; // room one chip needs so neighbours never overlap
    const all = window.DISTMO.tickets.filter((t) => !t.fallback);
    const build = () => {
      const width = llm.clientWidth;
      const count = Math.max(2, Math.min(4, Math.floor(width / CHIP_SPACE_PX)));
      const gap = LANE_SECONDS / count;
      const chips = (isModel) => all.slice(0, count).map((it, i) =>
        `<span class="chip" style="--dl:${(i * gap).toFixed(2)}s">${esc(it.tag)} ${isModel ? '<b>\u2713 same</b>' : '<b class="g">served</b>'}</span>`
      ).join('');
      llm.innerHTML = chips(false);
      model.innerHTML = chips(true);
      [llm, model].forEach((el) => el.style.setProperty('--lw', `${width + 20}px`));
    };
    build();
    window.addEventListener('resize', build);
  }

  /* ---------- per-frame updates ---------- */
  function updateStatement(words, section) {
    if (!words.length || !section) return;
    const p = clamp((pinProgress(section) - 0.05) / 0.75, 0, 1);
    const lit = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle('lit', i < lit));
  }

  function updateQueue(q, card) {
    if (!q || !card) return;
    const top = card.getBoundingClientRect().top / window.innerHeight;
    const p = clamp((QUEUE_START - top) / (QUEUE_START - QUEUE_END), 0, 1);
    const target = Math.round(p * QUEUE_SIZE);
    if (target === q.shown) return;
    const [from, to] = target > q.shown ? [q.shown, target] : [target, q.shown];
    for (let i = from; i < to; i++) {
      const on = target > q.shown;
      q.cells[i].classList.toggle('seen', on);
      q.cells[i].classList.toggle('fix', on && q.fixed.has(i));
    }
    q.shown = target;
    let fixedCount = 0;
    for (let i = 0; i < target; i++) if (q.fixed.has(i)) fixedCount++;
    $('queueCount').textContent = String(fixedCount);
  }

  function updateHow(section, stage, steps) {
    if (!section || !stage) return;
    const p = pinProgress(section);
    const raw = p * STEP_COUNT;
    const active = Math.min(STEP_COUNT - 1, Math.floor(raw));
    if (stage.dataset.active !== String(active)) stage.dataset.active = String(active);
    steps.forEach((li, i) => {
      li.classList.toggle('is-on', i === active);
      const sp = i < active ? 1 : i === active ? clamp(raw - i, 0, 1) : 0;
      li.style.setProperty('--sp', sp.toFixed(3));
    });
  }

  function init() {
    buildCoins();
    buildFlow();
    buildLanes();
    const words = buildStatement();
    const queue = buildQueue();

    const hero = $('hero');
    const statement = document.querySelector('[data-scene="statement"]');
    const queueCard = document.querySelector('[data-scene="queue"]');
    const how = $('how');
    const stage = $('stage');
    const steps = Array.from(document.querySelectorAll('#steps .step'));
    const footWord = document.querySelector('[data-scene="footword"]');

    if (reduced()) {
      words.forEach((w) => w.classList.add('lit'));
      if (queue) { queue.cells.forEach((c, i) => c.classList.add('seen', ...(queue.fixed.has(i) ? ['fix'] : []))); $('queueCount').textContent = String(QUEUE_FIXED); }
      if (stage) stage.dataset.active = '2';
      steps.forEach((li) => { li.classList.add('is-on'); li.style.setProperty('--sp', '1'); });
      if (footWord) footWord.style.setProperty('--fp', '1');
      return;
    }

    // One update per frame, and only after a scroll or resize.
    let queued = false;
    const update = () => {
      queued = false;
      if (hero) window.Hero.setProgress(pinProgress(hero));
      updateStatement(words, statement);
      updateQueue(queue, queueCard);
      updateHow(how, stage, steps);
      if (footWord) {
        const r = footWord.getBoundingClientRect();
        footWord.style.setProperty('--fp', clamp((window.innerHeight - r.top) / r.height, 0, 1).toFixed(3));
      }
    };
    const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
  }

  window.Scenes = Object.freeze({ init });
})();
