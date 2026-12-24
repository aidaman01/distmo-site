/* Renders the static content blocks and boots every module in order. */
(function () {
  'use strict';
  const { esc } = window.FX;
  const D = window.DISTMO;
  const $ = (id) => document.getElementById(id);
  const CSV_COLS = ['text', 'label', 'label_source', 'client_id', 'llm_label'];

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
    if (!table) return;
    const highlight = (name, on) => body.querySelectorAll(`[data-col="${name}"]`).forEach((s) => s.classList.toggle('hi', on));
    table.addEventListener('pointerover', (e) => {
      const tr = e.target.closest('tr[data-col]');
      if (tr) highlight(tr.dataset.col, true);
    });
    table.addEventListener('pointerout', (e) => {
      const tr = e.target.closest('tr[data-col]');
      if (tr && !tr.contains(e.relatedTarget)) highlight(tr.dataset.col, false);
    });

    if (!('IntersectionObserver' in window)) { body.classList.add('in'); return; }
    const csvObserver = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      body.classList.add('in');
      csvObserver.disconnect();
    }, { threshold: 0.4 });
    csvObserver.observe(body);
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
    window.Tickets.init();

    window.FX.initReveal();
    document.documentElement.classList.add('booted');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
