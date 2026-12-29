/* Renders the static content blocks and boots every module in order. */
(function () {
  'use strict';
  const { esc, reduced } = window.FX;
  const D = window.DISTMO;
  const $ = (id) => document.getElementById(id);
  const CSV_COLS = ['text', 'label', 'created_at', 'label_source', 'client_id', 'llm_label'];
  const TOUR_STEP_MS = 1000;             // how long each CSV column stays lit
  const TOUR_DELAY_MS = 1200;            // let the first lines type in before the tour starts

  function renderTiles() {
    const el = $('tiles');
    if (!el) return;
    el.innerHTML = D.tiles.map((t, i) => `
      <article class="tile" data-spot data-reveal style="--d:${(i * 0.08).toFixed(2)}s">
        <svg viewBox="0 0 56 56" aria-hidden="true">${t.svg}</svg>
        <h3>${esc(t.title)}</h3>
        <p>${esc(t.body)}</p>
      </article>`).join('');
  }

  function renderColumns() {
    const body = $('colsBody');
    if (!body) return;
    body.innerHTML = D.columns.map((c) => `
      <tr data-col="${esc(c.name)}">
        <td data-l="Column">${esc(c.name)}</td>
        <td data-l="Needed"><span class="need ${c.need ? 'req' : ''}">${c.need ? 'yes' : 'optional'}</span></td>
        <td data-l="What it holds">${esc(c.desc)}</td>
      </tr>`).join('');
  }

  function renderCsv() {
    const body = $('csvBody');
    if (!body) return;
    const cell = (v, i) => `<span data-col="${CSV_COLS[i]}">${esc(v)}</span>`;
    const line = (cells, i, cls) => `<span class="csv-line ${cls}" style="--i:${i}">${cells.map(cell).join(',')}</span>`;
    body.innerHTML = line(CSV_COLS, 0, 'hd') +
      D.csvRows.map((r, i) => line(r, i + 1, '')).join('') +
      `<span class="csv-line" style="--i:${D.csvRows.length + 1}"><i class="caret"></i></span>`;

    const table = $('colsBody');
    const tour = table ? columnTour(body, table) : null;
    if (!('IntersectionObserver' in window)) { body.classList.add('in'); return; }
    new IntersectionObserver((entries) => {
      const visible = entries[entries.length - 1].isIntersecting;
      if (visible) body.classList.add('in');
      if (tour) tour.setVisible(visible);
    }, { threshold: 0.4 }).observe(body);
  }

  /* Lights up one CSV column and its table row after another while the file is on screen.
     Pointing at a row takes over; leaving the table hands back. With reduced motion only pointing works. */
  function columnTour(body, table) {
    let current = -1, timer = 0, visible = false, pointing = false, touched = false;

    const light = (name) => {
      body.querySelectorAll('[data-col]').forEach((s) => s.classList.toggle('hi', s.dataset.col === name));
      table.querySelectorAll('tr').forEach((tr) => tr.classList.toggle('lit', tr.dataset.col === name));
    };
    /* On phones the file is wider than the screen: slide it so the lit column is in view. */
    const reveal = (name) => {
      if (touched || body.scrollWidth <= body.clientWidth) return;
      const head = body.querySelector(`[data-col="${name}"]`).getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(body).paddingLeft);
      body.scrollTo({ left: body.scrollLeft + head.left - body.getBoundingClientRect().left - pad, behavior: 'smooth' });
    };
    const next = () => {
      current = (current + 1) % CSV_COLS.length;
      light(CSV_COLS[current]);
      reveal(CSV_COLS[current]);
      timer = setTimeout(next, TOUR_STEP_MS);
    };
    const update = (delay) => {
      clearTimeout(timer);
      if (visible && !pointing && !reduced()) timer = setTimeout(next, delay);
    };

    table.addEventListener('pointerover', (e) => {
      const tr = e.target.closest('tr[data-col]');
      if (!tr) return;
      pointing = true;
      current = CSV_COLS.indexOf(tr.dataset.col);   // carry on from here afterwards
      light(tr.dataset.col);
      update(0);
    });
    table.addEventListener('pointerleave', () => {
      pointing = false;
      if (reduced()) light(null);
      update(TOUR_STEP_MS);
    });
    body.addEventListener('pointerdown', () => { touched = true; }, { passive: true });

    return { setVisible: (on) => { visible = on; update(current < 0 ? TOUR_DELAY_MS : TOUR_STEP_MS); } };
  }

  function renderMega() {
    const el = document.querySelector('[data-mega]');
    if (!el) return;
    const once = D.industries.map((name, i) =>
      `<span class="${i % 2 ? 'o' : ''}">${esc(name)}</span><span class="dot">●</span>`).join('');
    el.innerHTML = once + once;
  }

  function initCopyMail() {
    const btn = $('copyMail');
    const text = $('mailText');
    if (!btn || !text) return;
    const address = text.textContent.trim();
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(address);
        text.textContent = 'copied';
      } catch (err) {
        text.textContent = address; // clipboard refused: the address stays visible to copy by hand
        btn.setAttribute('title', 'Copy blocked here. Select the address to copy it.');
      }
      setTimeout(() => { text.textContent = address; }, 1600);
    });
  }

  function boot() {
    renderTiles();
    renderColumns();
    renderCsv();
    renderMega();
    initCopyMail();

    window.FX.initChrome();
    window.FX.initMagnetic();
    window.FX.initSpotlight();
    window.FX.initMarquees();

    const canvas = $('heroCanvas');
    if (canvas) window.Hero.init(canvas);
    window.Demo.init();
    window.Scenes.init();
    if (window.Statement) window.Statement.init();   // only on the main page
    if (window.Tickets) window.Tickets.init();   // only on the main page

    window.FX.initReveal();
    document.documentElement.classList.add('booted');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
