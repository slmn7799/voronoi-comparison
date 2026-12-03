/*
 * distributions.js — input point sets for the benchmark (seeded, reproducible).
 *
 *   uniform    points spread evenly over a square
 *   clustered  points in 20 Gaussian clusters, so local density varies a lot
 *   grid       a square grid with tiny random jitter: almost every group of four
 *              neighbours is nearly co-circular, the hard case for both algorithms
 */
(function (root) {
  'use strict';

  const G = root.Geometry || (typeof require !== 'undefined' ? require('../js/geometry.js') : null);

  function uniform(n, size, r) {
    const pts = [];
    for (let i = 0; i < n; i++) pts.push({ x: r() * size, y: r() * size });
    return pts;
  }

  function clustered(n, size, r) {
    const k = 20;
    const centers = [];
    for (let i = 0; i < k; i++) {
      centers.push({ x: size * (0.1 + 0.8 * r()), y: size * (0.1 + 0.8 * r()), s: size * (0.01 + 0.05 * r()) });
    }
    const pts = [];
    for (let i = 0; i < n; i++) {
      const c = centers[i % k];
      // Box–Muller transform for a normal sample.
      const u = Math.max(r(), 1e-12), v = r();
      const m = Math.sqrt(-2 * Math.log(u));
      pts.push({ x: c.x + c.s * m * Math.cos(2 * Math.PI * v), y: c.y + c.s * m * Math.sin(2 * Math.PI * v) });
    }
    return pts;
  }

  function grid(n, size, r) {
    const side = Math.ceil(Math.sqrt(n));
    const step = size / side;
    const jitter = step * 1e-3;
    const pts = [];
    for (let i = 0; i < side && pts.length < n; i++) {
      for (let j = 0; j < side && pts.length < n; j++) {
        pts.push({ x: (i + 0.5) * step + (r() - 0.5) * jitter, y: (j + 0.5) * step + (r() - 0.5) * jitter });
      }
    }
    return pts;
  }

  const KINDS = { uniform, clustered, grid };

  function generate(kind, n, size, seed) {
    const r = G.rng(seed * 7919 + n);
    return KINDS[kind](n, size, r);
  }

  const api = { generate, kinds: Object.keys(KINDS) };
  root.Distributions = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
