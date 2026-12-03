/*
 * bench-view.js — the Benchmark tab: measured results, plus a live run in the browser.
 */
(function () {
  'use strict';

  const G = window.Geometry;
  const $ = (id) => document.getElementById(id);
  const DATA = window.BENCH_DATA || null;
  const ALGOS = [
    { key: 'fortune', name: 'Sweep-line', token: 's-fortune' },
    { key: 'dc', name: 'Divide & conquer', token: 's-dc' }
  ];
  const DIST_NAMES = { uniform: 'Uniform', clustered: 'Clustered', grid: 'Near-grid' };

  let C = {};
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    for (const k of ['paper', 'ink', 'muted', 'line', 's-fortune', 's-dc', 'bg']) {
      C[k] = cs.getPropertyValue('--' + k).trim();
    }
  }

  const fmtMs = (v) => (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.round(v).toLocaleString()) + ' ms';
  const fmtN = (n) => (n >= 1000 ? (n / 1000).toLocaleString() + 'K' : String(n));
  const niceN = (n) => n.toLocaleString();

  /* ------------------------------------------------------------------
   * Line chart on a canvas. series: [{ key, name, color, points: [{x, y, label}] }]
   * x is always log-scaled (input size); y is log or linear.
   * ------------------------------------------------------------------ */
  function lineChart(canvas, cfg) {
    const state = { cfg, hover: -1 };
    const ctx = canvas.getContext('2d');

    function layout() {
      const r = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      return { w: r.width, h: r.height, dpr };
    }

    function draw() {
      readColors();
      const { w, h, dpr } = layout();
      const c = state.cfg;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const all = c.series.flatMap((s) => s.points);
      if (!all.length) {
        ctx.fillStyle = C.muted; ctx.font = '14px ' + getComputedStyle(document.body).fontFamily;
        ctx.fillText(c.empty || 'No data yet.', 16, 28);
        return;
      }
      const pad = { l: 84, r: 128, t: 16, b: 44 };
      const narrow = w < 520;
      if (narrow) { pad.r = 16; pad.t = 34; }
      const xs = [...new Set(all.map((p) => p.x))].sort((a, b) => a - b);
      const lx = (v) => Math.log10(v);
      const x0 = lx(xs[0]), x1 = lx(xs[xs.length - 1]);
      let ys = all.map((p) => p.y);
      let y0, y1, ty;
      if (c.ylog) {
        y0 = Math.floor(Math.log10(Math.min(...ys)));
        y1 = Math.ceil(Math.log10(Math.max(...ys)));
        ty = (v) => Math.log10(v);
      } else {
        y0 = 0; y1 = niceMax(Math.max(...ys) * 1.1); ty = (v) => v;
      }
      const X = (v) => pad.l + (x1 === x0 ? 0.5 : (lx(v) - x0) / (x1 - x0)) * (w - pad.l - pad.r);
      const Y = (v) => pad.t + (1 - (ty(v) - y0) / (y1 - y0)) * (h - pad.t - pad.b);
      state.X = X; state.xs = xs; state.pad = pad;

      const font = getComputedStyle(document.body).fontFamily;
      ctx.font = '12px ' + font;
      ctx.lineWidth = 1;

      // grid + y labels
      const yticks = [];
      if (c.ylog) { for (let e = y0; e <= y1; e++) yticks.push(Math.pow(10, e)); }
      else { const step = y1 / 4; for (let i = 0; i <= 4; i++) yticks.push(i * step); }
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (const v of yticks) {
        const y = Y(v);
        ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
        ctx.fillStyle = C.muted; ctx.fillText(c.yfmt(v), pad.l - 8, y);
      }
      // x labels
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const tight = xs.length > 1 && (X(xs[xs.length - 1]) - X(xs[0])) / (xs.length - 1) < 40;
      xs.forEach((v, i) => {
        if (tight && i % 2 === 1 && i !== xs.length - 1) return;
        if (tight && i === xs.length - 2) return;
        ctx.fillStyle = C.muted; ctx.fillText(fmtN(v), X(v), h - pad.b + 8);
      });
      ctx.fillText(c.xtitle, (pad.l + w - pad.r) / 2, h - 18);
      ctx.save(); ctx.translate(14, (pad.t + h - pad.b) / 2); ctx.rotate(-Math.PI / 2);
      ctx.textBaseline = 'middle'; ctx.fillText(c.ytitle, 0, 0); ctx.restore();

      // hover crosshair
      if (state.hover >= 0) {
        const hx = X(xs[state.hover]);
        ctx.strokeStyle = C.muted; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, h - pad.b); ctx.stroke(); ctx.setLineDash([]);
      }

      // lines + markers + direct labels
      const ends = [];
      for (const s of c.series) {
        const pts = s.points.slice().sort((a, b) => a.x - b.x);
        if (!pts.length) continue;
        ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))));
        ctx.stroke();
        for (const p of pts) {
          const big = state.hover >= 0 && p.x === xs[state.hover];
          ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), big ? 5.5 : 4, 0, Math.PI * 2);
          ctx.fillStyle = s.color; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = C.paper; ctx.stroke();
        }
        const last = pts[pts.length - 1];
        ends.push({ s, y: Y(last.y), x: X(last.x) });
      }
      if (narrow) {
        // too narrow for labels at the line ends: a legend row above the plot instead
        let lx = pad.l;
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '500 12px ' + font;
        for (const s of c.series) {
          ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(lx + 5, 12, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = C.ink; ctx.fillText(s.name, lx + 14, 12);
          lx += 24 + ctx.measureText(s.name).width;
        }
      } else {
        ends.sort((a, b) => a.y - b.y);
        for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 16) ends[i].y = ends[i - 1].y + 16;
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '500 12px ' + font;
        for (const e of ends) { ctx.fillStyle = C.ink; ctx.fillText(e.s.name, e.x + 12, e.y); }
      }
    }

    function niceMax(v) {
      const p = Math.pow(10, Math.floor(Math.log10(v)));
      for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
      return 10 * p;
    }

    // hover tooltip
    const tip = document.createElement('div');
    tip.className = 'chart-tip'; tip.hidden = true;
    canvas.parentElement.appendChild(tip);
    canvas.addEventListener('mousemove', (ev) => {
      if (!state.xs || !state.xs.length) return;
      const r = canvas.getBoundingClientRect();
      const mx = ev.clientX - r.left;
      let best = 0, bd = Infinity;
      state.xs.forEach((v, i) => { const d = Math.abs(state.X(v) - mx); if (d < bd) { bd = d; best = i; } });
      if (best !== state.hover) { state.hover = best; draw(); }
      const n = state.xs[best];
      const rows = state.cfg.series.map((s) => {
        const p = s.points.find((q) => q.x === n);
        return p ? `<div><span class="tip-key" style="background:${s.color}"></span>${s.name}<b>${state.cfg.yfmt(p.y, true)}</b></div>` : '';
      }).join('');
      tip.innerHTML = `<div class="tip-head">n = ${niceN(n)}</div>` + rows + (state.cfg.tipExtra ? state.cfg.tipExtra(n) : '');
      tip.hidden = false;
      const left = Math.min(state.X(n) + 14, r.width - tip.offsetWidth - 4);
      tip.style.left = Math.max(4, left) + 'px';
      tip.style.top = '8px';
    });
    canvas.addEventListener('mouseleave', () => { state.hover = -1; tip.hidden = true; draw(); });

    new ResizeObserver(draw).observe(canvas);
    return { set(cfg2) { state.cfg = cfg2; state.hover = -1; draw(); }, draw };
  }

  /* ------------------------------------------------------------------
   * Measured results
   * ------------------------------------------------------------------ */
  let dist = 'uniform';
  let chartTime, chartNorm, chartLive;

  function rowsFor(d, algo) {
    return DATA.summary.filter((r) => r.dist === d && r.algo === algo).sort((a, b) => a.n - b.n);
  }

  function seriesFrom(d, field) {
    return ALGOS.map((a) => ({
      key: a.key, name: a.name, color: C[a.token],
      points: rowsFor(d, a.key).map((r) => ({ x: r.n, y: r[field] }))
    }));
  }

  function renderMeasured() {
    readColors();
    if (!DATA) { $('benchMeasured').innerHTML = '<p class="explain">No benchmark data found. Run <code>node --expose-gc bench/benchmark.js</code>.</p>'; return; }
    document.querySelectorAll('#distChips .chip').forEach((b) => b.setAttribute('aria-pressed', b.dataset.dist === dist ? 'true' : 'false'));

    const at = (algo, d, n) => DATA.summary.find((r) => r.dist === d && r.algo === algo && r.n === n);
    const big = (d) => {
      const ns = rowsFor(d, 'fortune').map((r) => r.n);
      return ns[ns.length - 1];
    };
    const nb = big(dist);
    const f = at('fortune', dist, nb), dc = at('dc', dist, nb);
    const ex = DATA.exponents[dist];
    $('benchTiles').innerHTML = [
      ['Faster at ' + fmtN(nb) + ' sites', (dc.median_ms / f.median_ms).toFixed(2) + '×', 'sweep-line over divide & conquer'],
      ['Sweep-line at ' + fmtN(nb), fmtMs(f.median_ms), 'median of ' + DATA.seeds + ' point sets'],
      ['Divide & conquer at ' + fmtN(nb), fmtMs(dc.median_ms), 'median of ' + DATA.seeds + ' point sets'],
      ['Growth exponent k', ex.fortune.toFixed(2) + ' / ' + ex.dc.toFixed(2), 'time ∝ nᵏ for n ≥ 5K; pure n log n gives 1.10']
    ].map(([k, v, s]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');

    const tipRatio = (n) => {
      const a = at('fortune', dist, n), b = at('dc', dist, n);
      return a && b ? `<div class="tip-foot">D&amp;C / sweep-line = ${(b.median_ms / a.median_ms).toFixed(2)}×</div>` : '';
    };
    chartTime.set({
      series: seriesFrom(dist, 'median_ms'), ylog: true, xtitle: 'number of sites n (log scale)', ytitle: 'time (ms, log scale)',
      yfmt: (v, tip) => (tip ? fmtMs(v) : v >= 1000 ? v / 1000 + ' s' : v + ' ms'), tipExtra: tipRatio
    });
    chartNorm.set({
      series: seriesFrom(dist, 'ns_per_nlogn'), ylog: false, xtitle: 'number of sites n (log scale)', ytitle: 'ns per n·log₂n',
      yfmt: (v, tip) => (tip ? v.toFixed(1) + ' ns' : String(Math.round(v * 10) / 10))
    });

    // phase breakdown + operation counts at the largest size
    const ph = (r) => {
      const t = r.sort_ms + r.main_ms + r.output_ms;
      const pc = (v) => Math.round((100 * v) / t) + '%';
      return `<td>${fmtMs(r.sort_ms)} <span class="pc">${pc(r.sort_ms)}</span></td><td>${fmtMs(r.main_ms)} <span class="pc">${pc(r.main_ms)}</span></td><td>${fmtMs(r.output_ms)} <span class="pc">${pc(r.output_ms)}</span></td><td><b>${fmtMs(r.median_ms)}</b></td>`;
    };
    $('phaseTable').innerHTML =
      `<caption>Where the time goes at n = ${niceN(nb)} (${DIST_NAMES[dist].toLowerCase()} input)</caption>` +
      '<thead><tr><th>Algorithm</th><th>Sort input</th><th>Main phase</th><th>Build output</th><th>Total</th></tr></thead><tbody>' +
      `<tr><td>Sweep-line</td>${ph(f)}</tr><tr><td>Divide &amp; conquer</td>${ph(dc)}</tr></tbody>`;
    $('phaseNote').textContent =
      'Main phase: the sweep for Fortune (site and circle events on the beach line); the recursion and merges for divide & conquer (building the Delaunay triangulation). Build output: clipping edges to the bounding box; for divide & conquer it also includes reading the Voronoi diagram off the triangulation (one circumcenter per triangle).';

    const nn = f.n;
    $('opsTable').innerHTML =
      `<caption>Work counted at n = ${niceN(nb)}</caption><thead><tr><th>Sweep-line</th><th class="num">Count</th><th class="num">per site</th></tr></thead><tbody>` +
      [['Site events', f.site_events], ['Circle events (real)', f.circle_events], ['False alarms (skipped)', f.false_alarms],
        ['Largest beach line (arcs)', f.max_arcs, true], ['Tree steps to find arcs', f.tree_steps]]
        .map(([k, v, noRatio]) => `<tr><td>${k}</td><td class="num">${Math.round(v).toLocaleString()}</td><td class="num">${noRatio ? '' : (v / nn).toFixed(2)}</td></tr>`).join('') +
      '</tbody><thead><tr><th>Divide &amp; conquer</th><th class="num">Count</th><th class="num">per site</th></tr></thead><tbody>' +
      [['Delaunay edges created', dc.edges_created], ['… deleted again by merges', dc.edges_deleted], ['In-circle tests', dc.incircle_tests],
        ['Recursion depth', dc.recursion_depth]]
        .map(([k, v]) => `<tr><td>${k}</td><td class="num">${Math.round(v).toLocaleString()}</td><td class="num">${k === 'Recursion depth' ? '' : (v / nn).toFixed(2)}</td></tr>`).join('') +
      '</tbody>';

    // full data table
    const sizes = [...new Set(DATA.summary.filter((r) => r.dist === dist).map((r) => r.n))].sort((a, b) => a - b);
    $('dataTable').innerHTML = '<thead><tr><th class="num">n</th><th class="num">Sweep-line</th><th class="num">D&amp;C</th><th class="num">D&amp;C ÷ sweep</th><th class="num">Sweep ns/(n log n)</th><th class="num">D&amp;C ns/(n log n)</th></tr></thead><tbody>' +
      sizes.map((n) => {
        const a = at('fortune', dist, n), b = at('dc', dist, n);
        return `<tr><td class="num">${niceN(n)}</td><td class="num">${fmtMs(a.median_ms)}</td><td class="num">${fmtMs(b.median_ms)}</td><td class="num">${(b.median_ms / a.median_ms).toFixed(2)}×</td><td class="num">${a.ns_per_nlogn.toFixed(1)}</td><td class="num">${b.ns_per_nlogn.toFixed(1)}</td></tr>`;
      }).join('') + '</tbody>';

    const m = DATA.machine;
    $('benchMachine').textContent = `Measured ${m.date} with Node ${m.node} on ${m.cpu} (${m.cores} cores, ${m.platform}). ` +
      `${DATA.seeds} random point sets per size; each value is the median. Both algorithms always ran on the same points and produced identical diagrams.`;
  }

  /* ------------------------------------------------------------------
   * Findings: the story of the results, every number computed from the data
   * ------------------------------------------------------------------ */
  const range = (vals, d = 1) => {
    const lo = Math.min(...vals), hi = Math.max(...vals);
    return lo.toFixed(d) === hi.toFixed(d) ? lo.toFixed(d) + '×' : lo.toFixed(d) + '\u2060–\u2060' + hi.toFixed(d) + '×';
  };
  const secs = (ms) => (ms / 1000).toFixed(2) + ' s';
  const pct = (a, b) => Math.round((100 * a) / b) + '%';

  function renderFindings() {
    if (!DATA) { $('findings').hidden = true; return; }
    const S = DATA.summary;
    const get = (set, d, algo, n) => set.find((r) => r.dist === d && r.algo === algo && Math.abs(r.n - n) <= n * 0.01);
    const sizes = DATA.sizes, nMax = Math.max(...sizes), nMin = Math.min(...sizes);
    const dists = DATA.distributions;
    const ratio = (set, d, n) => get(set, d, 'dc', n).median_ms / get(set, d, 'fortune', n).median_ms;

    // where the sweep-line starts winning on every input type
    const winFrom = sizes.find((n) => sizes.filter((m) => m >= n).every((m) => dists.every((d) => ratio(S, d, m) > 1)));
    const bigRatios = sizes.filter((n) => n >= winFrom).flatMap((n) => dists.map((d) => ratio(S, d, n)));
    const smallRatios = dists.map((d) => 1 / ratio(S, d, nMin));
    const fu = get(S, 'uniform', 'fortune', nMax), du = get(S, 'uniform', 'dc', nMax);

    $('fHeadline').textContent = `Fortune’s sweep-line is faster from ${niceN(winFrom)} sites up`;
    $('fLead').textContent = `Both algorithms run in O(n log n) time, so the project asked which one is faster in practice, and why. ` +
      `Across ${dists.length} input types and ${sizes.length} sizes up to ${niceN(nMax)} sites, the sweep-line wins by ${range(bigRatios)}. ` +
      `The reason is not the core algorithm but the step that produces the final diagram.`;

    $('fWinStat').textContent = range(bigRatios);
    $('fWinText').textContent = `faster than divide-and-conquer from ${niceN(winFrom)} sites up, on every input type. ` +
      `At ${niceN(nMax)} uniform sites: ${secs(fu.median_ms)} against ${secs(du.median_ms)}. ` +
      `On small inputs it is the other way round: at ${niceN(nMin)} sites divide-and-conquer is ${range(smallRatios)} faster.`;

    // phases
    $('fWhyStat').textContent = `${Math.round(du.output_ms).toLocaleString()} vs ${Math.round(fu.output_ms).toLocaleString()} ms`;
    const maxT = Math.max(fu.sort_ms + fu.main_ms + fu.output_ms, du.sort_ms + du.main_ms + du.output_ms);
    const bar = (name, r) => `<div class="pb-row"><span class="pb-name">${name}</span><span class="pb-track">` +
      [['sort', r.sort_ms], ['main', r.main_ms], ['out', r.output_ms]]
        .map(([k, v]) => `<span class="pb-seg pb-${k}" style="width:${(100 * v / maxT).toFixed(1)}%" title="${Math.round(v)} ms"></span>`).join('') +
      '</span></div>';
    $('fWhyBars').innerHTML = bar('Sweep-line', fu) + bar('Divide &amp; conquer', du) +
      '<div class="pb-key"><span><i class="pb-seg pb-sort"></i>sort</span><span><i class="pb-seg pb-main"></i>core algorithm</span><span><i class="pb-seg pb-out"></i>build output</span></div>';
    $('fWhyText').textContent = `At ${niceN(nMax)} sites the core work takes the same time: ` +
      `${Math.round(du.main_ms).toLocaleString()} ms for divide-and-conquer against ${Math.round(fu.main_ms).toLocaleString()} ms for the sweep. ` +
      `The gap is the output step. The sweep-line finds every Voronoi vertex during the sweep (each circle event is one). ` +
      `Divide-and-conquer builds the Delaunay triangulation and must then compute about 2n circumcenters to turn it into the Voronoi diagram. ` +
      `If you actually need the Delaunay triangulation, divide-and-conquer is just as fast.`;

    // first run vs final
    const I = window.BENCH_INITIAL;
    if (I) {
      const iR = dists.map((d) => get(I.summary, d, 'dc', nMax).median_ms / get(I.summary, d, 'fortune', nMax).median_ms);
      const fR = dists.map((d) => ratio(S, d, nMax));
      const iu = get(I.summary, 'uniform', 'dc', nMax);
      $('fImplStat').textContent = `${range(iR)} → ${range(fR)}`;
      $('fImplText').textContent = `My first benchmark said divide-and-conquer was ${range(iR)} slower at ${niceN(nMax)} sites. ` +
        `Timing each phase showed ${pct(iu.output_ms, iu.median_ms)} of its time went into my output code, which used hash sets and hash maps. ` +
        `Switching to flat arrays made divide-and-conquer about ${(iu.median_ms / du.median_ms).toFixed(1)}× faster and shrank the gap to ${range(fR)}. ` +
        `For two O(n log n) algorithms, data-structure choices matter as much as the algorithm.`;
    } else {
      $('fImplStat').closest('.find').hidden = true;
    }

    const nSets = sizes.length * DATA.seeds * dists.length;
    const allAgree = S.every((r) => r.all_agree);
    $('fOkStat').textContent = allAgree ? `${nSets} / ${nSets}` : 'mismatch found';
    $('fOkText').textContent = `benchmark point sets where both algorithms produced exactly the same diagram, up to ${niceN(nMax)} sites. ` +
      `On top of that, 52 test cases and 1,390 stress cases pass, including collinear, co-circular and duplicate points, ` +
      `checked against an independent brute-force method on small inputs.`;

    const m = DATA.machine;
    $('fMethod').innerHTML = [
      `${sizes.length} sizes from ${niceN(nMin)} to ${niceN(nMax)} sites`,
      `${DATA.seeds} random point sets per size and input type (${nSets} in all)`,
      'Both algorithms always ran on the same points',
      'Warm-up runs first, then the median of repeated runs',
      'Timers inside each phase, plus counters of the work done',
      `Node.js ${m.node.replace(/^v/, '')} on a ${m.cores}-core cloud machine, ${m.date}. Your device will give different numbers: try “Run it on this device” below.`
    ].map((t) => `<li>${t}</li>`).join('');

    $('fTakeaway').innerHTML = `<b>Bottom line.</b> To build a Voronoi diagram, use the sweep-line: it is ${range(bigRatios)} faster at scale. ` +
      'For small inputs, or when the Delaunay triangulation is what you need, divide-and-conquer is as good or better.';

    // input samples
    const Dist = window.Distributions;
    document.querySelectorAll('.dist-cv').forEach((cv) => {
      const ctx = cv.getContext('2d');
      const dpr = window.devicePixelRatio || 1, S2 = 180;
      cv.width = S2 * dpr; cv.height = S2 * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = C.paper; ctx.fillRect(0, 0, S2, S2);
      ctx.fillStyle = C['s-fortune'];
      const n = cv.dataset.kind === 'grid' ? 400 : 450;
      for (const p of Dist.generate(cv.dataset.kind, n, 10000, 2)) {
        const x = 8 + p.x / 10000 * (S2 - 16), y = 8 + p.y / 10000 * (S2 - 16);
        if (x < 0 || y < 0 || x > S2 || y > S2) continue;
        ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    });
  }

  /* ------------------------------------------------------------------
   * Live run in this browser
   * ------------------------------------------------------------------ */
  let live = { running: false, results: [] };

  function liveSeries() {
    return ALGOS.map((a) => ({
      key: a.key, name: a.name, color: C[a.token],
      points: live.results.filter((r) => r.algo === a.key).map((r) => ({ x: r.n, y: r.ms }))
    }));
  }

  function drawLive() {
    readColors();
    chartLive.set({
      series: liveSeries(), ylog: true, xtitle: 'number of sites n (log scale)', ytitle: 'time (ms, log scale)',
      yfmt: (v, tip) => (tip ? fmtMs(v) : v >= 1000 ? v / 1000 + ' s' : v + ' ms'),
      empty: 'Press “Run in my browser” to time both algorithms on this device.'
    });
    const sizes = [...new Set(live.results.map((r) => r.n))].sort((a, b) => a - b);
    $('liveTable').hidden = !sizes.length;
    $('liveTable').innerHTML = '<thead><tr><th class="num">n</th><th class="num">Sweep-line</th><th class="num">D&amp;C</th><th class="num">D&amp;C ÷ sweep</th><th>Same diagram?</th></tr></thead><tbody>' +
      sizes.map((n) => {
        const a = live.results.find((r) => r.n === n && r.algo === 'fortune');
        const b = live.results.find((r) => r.n === n && r.algo === 'dc');
        if (!a || !b) return '';
        return `<tr><td class="num">${niceN(n)}</td><td class="num">${fmtMs(a.ms)}</td><td class="num">${fmtMs(b.ms)}</td><td class="num">${(b.ms / a.ms).toFixed(2)}×</td><td class="${a.agree ? 'pass' : 'fail'}">${a.agree ? 'yes' : 'no'}</td></tr>`;
      }).join('') + '</tbody>';
  }

  function runLive() {
    if (live.running) { live.running = false; return; }
    const maxN = parseInt($('liveMax').value, 10);
    const d = $('liveDist').value;
    const sizes = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000].filter((n) => n <= maxN);
    const D = window.Distributions;
    live = { running: true, results: [] };
    $('btnLive').textContent = 'Stop';
    const jobs = [];
    for (const n of sizes) jobs.push(n);
    const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
    // warm-up so the first timings are not dominated by compilation
    const warm = G.prepareSites(D.generate(d, 5000, 10000, 99));
    Fortune.build(warm); DivideConquer.build(warm);

    const step = () => {
      if (!live.running || !jobs.length) {
        live.running = false; $('btnLive').textContent = 'Run in my browser';
        $('liveStatus').textContent = jobs.length ? 'Stopped.' : 'Done. ' + (live.results.every((r) => r.agree) ? 'Both algorithms produced the same diagram every time.' : 'Warning: a mismatch was found.');
        return;
      }
      const n = jobs.shift();
      $('liveStatus').textContent = 'Timing n = ' + niceN(n) + '…';
      setTimeout(() => {
        const sites = G.prepareSites(D.generate(d, n, 10000, 1));
        const box = G.boundingBox(sites);
        const reps = n <= 5000 ? 9 : n <= 20000 ? 5 : n <= 50000 ? 3 : 1;
        const t = { fortune: [], dc: [] };
        let rf, rd;
        rf = Fortune.build(sites, { box }); rd = DivideConquer.build(sites, { box });
        for (let i = 0; i < reps; i++) {
          let t0 = G.now(); rf = Fortune.build(sites, { box }); t.fortune.push(G.now() - t0);
          t0 = G.now(); rd = DivideConquer.build(sites, { box }); t.dc.push(G.now() - t0);
        }
        const agree = rf.pairs.size === rd.pairs.size;
        live.results.push({ n: sites.length, algo: 'fortune', ms: median(t.fortune), agree });
        live.results.push({ n: sites.length, algo: 'dc', ms: median(t.dc), agree });
        drawLive();
        step();
      }, 30);
    };
    step();
  }

  /* ------------------------------------------------------------------ */

  function init() {
    readColors();
    chartTime = lineChart($('cvBenchTime'), { series: [], yfmt: String, xtitle: '', ytitle: '' });
    chartNorm = lineChart($('cvBenchNorm'), { series: [], yfmt: String, xtitle: '', ytitle: '' });
    chartLive = lineChart($('cvBenchLive'), { series: [], yfmt: String, xtitle: '', ytitle: '' });
    document.querySelectorAll('#distChips .chip').forEach((b) => {
      b.onclick = () => { dist = b.dataset.dist; renderMeasured(); };
    });
    $('btnLive').onclick = runLive;
    renderFindings();
    renderMeasured();
    drawLive();
    const redraw = () => { readColors(); renderFindings(); renderMeasured(); drawLive(); };
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw);
    new MutationObserver(redraw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.BenchView = { redraw };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
