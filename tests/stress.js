// Stress test: many random and degenerate point sets, every one checked by verify.runCase.
//   node tests/stress.js
require('../js/geometry.js');
require('../js/dc.js');
require('../js/fortune.js');
const D = require('../bench/distributions.js');
const V = require('../js/verify.js');
const G = globalThis.Geometry;

let total = 0, failed = 0;
const check = (name, pts) => {
  total++;
  const r = V.runCase(name, pts);
  if (!r.ok) { failed++; if (failed <= 10) console.log('FAIL', name, r.message); }
};
// 1,000 random sets of 3–40 points (brute-force checked), sizes cycling with the seed
for (let s = 100; s < 1100; s++) check('random seed ' + s, G.randomPoints(3 + (s % 38), 800, 600, s));
// 300 integer-lattice sets: many duplicates, collinear and co-circular points
for (let s = 0; s < 300; s++) {
  const R = G.rng(s), pts = [];
  for (let i = 0; i < 20; i++) pts.push({ x: Math.floor(R() * 8) * 10, y: Math.floor(R() * 8) * 10 });
  check('lattice seed ' + s, pts);
}
// 90 benchmark-style inputs (3 kinds × 3 sizes × 10 seeds), agreement + geometry checks
for (const kind of D.kinds) for (const n of [100, 1000, 3000]) for (let s = 1; s <= 10; s++) {
  check(kind + ' n=' + n + ' seed ' + s, D.generate(kind, n, 10000, s));
}
console.log(`${total - failed}/${total} stress cases passed`);
process.exit(failed ? 1 : 0);
