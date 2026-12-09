/*
 * about.js — the About tab: example input/output pictures and the measured-time table.
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const G = window.Geometry;

  function colors() {
    const cs = getComputedStyle(document.documentElement);
    const v = (k) => cs.getPropertyValue('--' + k).trim();
    return { paper: v('paper'), site: v('site'), edge: v('edge'), line: v('line') };
  }

  // Example input and output, computed live with the real algorithm.
  function drawIO() {
    const W = 400, H = 300;
    const sites = G.prepareSites(G.randomPoints(25, W, H, 7, 0.08));
    const box = { xl: 0, xr: W, yt: 0, yb: H };
    const result = window.Fortune.build(sites, { box });
    const C = colors();
    for (const [id, withEdges] of [['ioIn', false], ['ioOut', true]]) {
      const cv = $(id);
      if (!cv) continue;
      const r = cv.getBoundingClientRect();
      if (!r.width) continue;
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.width * H / W * dpr);
      const ctx = cv.getContext('2d');
      const k = cv.width / W;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
      if (withEdges) {
        ctx.strokeStyle = C.edge; ctx.lineWidth = 1.6 / k * dpr;
        ctx.beginPath();
        for (const e of result.edges) { ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y); }
        ctx.stroke();
      }
      ctx.fillStyle = C.site;
      for (const s of sites) { ctx.beginPath(); ctx.arc(s.x, s.y, 3.2 / k * dpr, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  function fillTimes() {
    const D = window.BENCH_DATA;
    if (!D) return;
    const rows = (algo) => D.summary.filter((r) => r.dist === 'uniform' && r.algo === algo).sort((a, b) => a.n - b.n);
    const f = rows('fortune'), d = rows('dc');
    const ms = (v) => (v < 100 ? v.toFixed(1) : Math.round(v).toLocaleString()) + ' ms';
    $('aboutTimes').innerHTML =
      '<thead><tr><th class="num">n</th><th class="num">Sweep-line</th><th class="num">Divide-and-conquer</th><th class="num">D&amp;C ÷ sweep</th></tr></thead><tbody>' +
      f.map((r, i) => `<tr><td class="num">${r.n.toLocaleString()}</td><td class="num">${ms(r.median_ms)}</td><td class="num">${ms(d[i].median_ms)}</td><td class="num">${(d[i].median_ms / r.median_ms).toFixed(2)}×</td></tr>`).join('') +
      '</tbody>';
    const ex = D.exponents.uniform;
    $('aboutTimesNote').textContent =
      `Fitting time ∝ nᵏ for n ≥ 5,000 gives k = ${ex.fortune.toFixed(2)} for the sweep-line and ${ex.dc.toFixed(2)} for divide-and-conquer. ` +
      'Pure n log n over this range gives k = 1.10, so both grow close to n log n; the small extra comes from memory and garbage-collection costs at large n. ' +
      `Measured with Node.js ${D.machine.node.replace(/^v/, '')} on a ${D.machine.cores}-core machine.`;

    const big = f[f.length - 1], bigD = d[d.length - 1];
    $('aboutResult').innerHTML =
      `Both algorithms produced identical diagrams on every input. <b>The sweep-line is faster from about 5,000 points up</b>, by 1.1–1.5× across all input types ` +
      `(${(big.median_ms / 1000).toFixed(2)} s vs ${(bigD.median_ms / 1000).toFixed(2)} s at ${big.n.toLocaleString()} points); divide-and-conquer is slightly faster on small inputs. ` +
      'Timing each phase shows why: the core work takes about the same time in both, but divide-and-conquer must then convert its Delaunay triangulation into the Voronoi diagram, while the sweep-line finds the Voronoi vertices during the sweep.';
  }

  function init() {
    fillTimes();
    drawIO();
    const cv = $('ioIn');
    if (cv) new ResizeObserver(drawIO).observe(cv);
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', drawIO);
    new MutationObserver(drawIO).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
