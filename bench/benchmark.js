/*
 * benchmark.js — running-time experiment for both constructions.
 *
 *   node --expose-gc bench/benchmark.js            full run (several minutes)
 *   node --expose-gc bench/benchmark.js --quick    smaller sizes, fewer seeds
 *
 * For every distribution, input size and seed, both algorithms run on the same
 * point set. Before each measurement the heap is collected (when --expose-gc is
 * given) and one untimed run settles it; small inputs are then timed several times
 * and the median kept. The order of the two algorithms alternates between seeds, so
 * neither one always runs first. Warm-up runs at the start let the JIT compile the
 * hot code before anything is timed.
 *
 * Output:
 *   results/benchmark_runs.csv     one row per (distribution, n, seed, algorithm)
 *   results/benchmark_summary.csv  medians per (distribution, n, algorithm)
 *   results/benchmark.json         the same summary as JSON
 *   results/benchmark_data.js      the same summary as a script, loaded by the website
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

require('../js/geometry.js');
require('../js/dc.js');
require('../js/fortune.js');
const G = globalThis.Geometry;
const Fortune = globalThis.Fortune;
const DC = globalThis.DivideConquer;
const Dist = require('./distributions.js');

const quick = process.argv.includes('--quick');
const SIZES = quick ? [1000, 2000, 5000, 10000, 20000]
  : [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000];
const SEEDS = quick ? [1, 2, 3] : [1, 2, 3, 4, 5];
const DISTS = ['uniform', 'clustered', 'grid'];
const WORLD = 10000;

const gc = typeof global.gc === 'function' ? global.gc : () => {};
const median = (a) => { const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Repeats per measurement: small inputs finish in a few milliseconds, where timer
// resolution and GC pauses dominate a single run, so they are repeated and the median kept.
const repsFor = (n) => (n <= 5000 ? 15 : n <= 20000 ? 7 : n <= 50000 ? 3 : 1);

function timeOne(algo, sites) {
  const box = G.boundingBox(sites);
  const run = (pairs) => (algo === 'fortune' ? Fortune.build(sites, { box, pairs }) : DC.build(sites, { box, pairs }));
  gc();
  // Untimed run: settles the heap after the collection and builds the neighbour-pair
  // set used to check that both algorithms agree. Timed runs skip that test-only set.
  const check = run(true);
  const times = [];
  let r = null;
  for (let i = 0; i < repsFor(sites.length); i++) {
    const t0 = G.now();
    r = run(false);
    times.push(G.now() - t0);
  }
  return { ms: median(times), r, check };
}

// ---- warm-up ----
process.stdout.write('warming up');
for (let i = 0; i < 6; i++) {
  const s = G.prepareSites(Dist.generate('uniform', 20000, WORLD, 900 + i));
  Fortune.build(s); DC.build(s);
  process.stdout.write('.');
}
console.log(' done');

const runs = [];
for (const dist of DISTS) {
  for (const n of SIZES) {
    for (const [k, seed] of SEEDS.entries()) {
      const sites = G.prepareSites(Dist.generate(dist, n, WORLD, seed));
      const order = k % 2 === 0 ? ['fortune', 'dc'] : ['dc', 'fortune'];
      const res = {};
      for (const algo of order) res[algo] = timeOne(algo, sites);
      const pf = res.fortune.check.pairs, pd = res.dc.check.pairs;
      let agree = pf.size === pd.size;
      if (agree) for (const k of pf) if (!pd.has(k)) { agree = false; break; }
      res.fortune.check = res.dc.check = null;
      for (const algo of ['fortune', 'dc']) {
        const { ms, r } = res[algo];
        const st = r.stats;
        runs.push({
          dist, n: sites.length, seed, algo, ms,
          sort_ms: st.ms.sort, main_ms: st.ms.main, output_ms: st.ms.output,
          voronoi_edges: st.voronoiEdges, vertices: r.vertices.length, agree,
          site_events: st.siteEvents || '', circle_events: st.circleEvents || '',
          circle_scheduled: st.circleScheduled || '', false_alarms: st.falseAlarms || '',
          max_arcs: st.maxArcs || '', tree_steps: st.treeSteps || '',
          edges_created: st.edgesCreated, edges_deleted: st.edgesDeleted || '',
          incircle_tests: st.inCircleTests || '', recursion_depth: st.recursionDepth || ''
        });
      }
      process.stdout.write(`\r${dist.padEnd(9)} n=${String(n).padEnd(7)} seed ${seed}  ` +
        `fortune ${res.fortune.ms.toFixed(1).padStart(8)} ms   d&c ${res.dc.ms.toFixed(1).padStart(8)} ms   ` +
        (agree ? 'agree' : 'DISAGREE') + '   ');
    }
    console.log();
  }
}

// ---- summary: medians per (dist, n, algo) ----
const summary = [];
for (const dist of DISTS) {
  for (const n of SIZES) {
    for (const algo of ['fortune', 'dc']) {
      const rs = runs.filter((r) => r.dist === dist && r.algo === algo && Math.abs(r.n - n) <= n * 0.01);
      if (!rs.length) continue;
      const m = (k) => median(rs.map((r) => Number(r[k]) || 0));
      const nn = rs[0].n;
      const ms = m('ms');
      summary.push({
        dist, n: nn, algo, runs: rs.length,
        median_ms: ms, min_ms: Math.min(...rs.map((r) => r.ms)), max_ms: Math.max(...rs.map((r) => r.ms)),
        ns_per_nlogn: (ms * 1e6) / (nn * Math.log2(nn)),
        sort_ms: m('sort_ms'), main_ms: m('main_ms'), output_ms: m('output_ms'),
        voronoi_edges: m('voronoi_edges'), vertices: m('vertices'),
        site_events: m('site_events'), circle_events: m('circle_events'),
        circle_scheduled: m('circle_scheduled'), false_alarms: m('false_alarms'),
        max_arcs: m('max_arcs'), tree_steps: m('tree_steps'),
        edges_created: m('edges_created'), edges_deleted: m('edges_deleted'),
        incircle_tests: m('incircle_tests'), recursion_depth: m('recursion_depth'),
        all_agree: rs.every((r) => r.agree)
      });
    }
  }
}

// ---- growth exponent: least-squares fit of log T = k log n + c, for n >= 5000 ----
function fitExponent(rows) {
  const pts = rows.filter((r) => r.n >= 5000).map((r) => [Math.log(r.n), Math.log(r.median_ms)]);
  const k = pts.length;
  if (k < 2) return null;
  const mx = pts.reduce((a, p) => a + p[0], 0) / k, my = pts.reduce((a, p) => a + p[1], 0) / k;
  let sxy = 0, sxx = 0;
  for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) * (x - mx); }
  return sxy / sxx;
}
const exponents = {};
for (const dist of DISTS) {
  exponents[dist] = {};
  for (const algo of ['fortune', 'dc']) {
    exponents[dist][algo] = fitExponent(summary.filter((s) => s.dist === dist && s.algo === algo));
  }
}

// ---- write files ----
const outDir = path.join(__dirname, '..', 'results');
fs.mkdirSync(outDir, { recursive: true });
const toCSV = (rows) => {
  const cols = Object.keys(rows[0]);
  const fmt = (v) => (typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(4) : String(v));
  return cols.join(',') + '\n' + rows.map((r) => cols.map((c) => fmt(r[c])).join(',')).join('\n') + '\n';
};
fs.writeFileSync(path.join(outDir, quick ? 'benchmark_runs_quick.csv' : 'benchmark_runs.csv'), toCSV(runs));
fs.writeFileSync(path.join(outDir, quick ? 'benchmark_summary_quick.csv' : 'benchmark_summary.csv'), toCSV(summary));
const machine = {
  cpu: os.cpus()[0] ? os.cpus()[0].model : 'unknown', cores: os.cpus().length,
  platform: `${os.platform()} ${os.arch()}`, node: process.version,
  date: new Date().toISOString().slice(0, 10)
};
if (!quick) {
  fs.writeFileSync(path.join(outDir, 'benchmark.json'),
    JSON.stringify({ machine, sizes: SIZES, seeds: SEEDS.length, distributions: DISTS, exponents, summary }, null, 1));
  // Same data as a script, so the website can load it even when opened from disk.
  fs.writeFileSync(path.join(outDir, 'benchmark_data.js'),
    'window.BENCH_DATA = ' + JSON.stringify({ machine, sizes: SIZES, seeds: SEEDS.length, distributions: DISTS, exponents, summary }) + ';\n');
}

console.log('\nGrowth exponent k in T ~ n^k (n >= 5,000):');
for (const dist of DISTS) {
  console.log(`  ${dist.padEnd(9)} fortune ${exponents[dist].fortune.toFixed(3)}   d&c ${exponents[dist].dc.toFixed(3)}`);
}
console.log('Machine:', JSON.stringify(machine));
console.log('All runs agree:', runs.every((r) => r.agree));
