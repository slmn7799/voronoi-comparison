# Voronoi Diagram Construction: Sweep-Line vs. Divide-and-Conquer

An interactive comparison of two classical Voronoi diagram algorithms, Fortune's sweep-line and
divide-and-conquer, with step-by-step visualization of each. Runs entirely in the browser; no build
step and no dependencies.

**Live demo:** https://slmn7799.github.io/voronoi-comparison/

**Video presentation:** https://drive.google.com/file/d/1G9sJgnFxO4gHjvGCpVCL6fXSsgL3RzLd/view

## The algorithms

### Fortune's sweep-line (`js/fortune.js`)
A horizontal sweep line moves down the plane. The *beach line* — the lower envelope of parabolas
whose foci are the sites already passed — is kept in a **red-black tree** of arcs (threaded with
prev/next links). Events are processed in order of y:

- **Site event:** the new site's arc splits the arc above it; two breakpoints begin tracing a new edge.
- **Circle event:** an arc shrinks to a point; its breakpoints meet at a Voronoi vertex.

Circle events live in a binary min-heap with lazy deletion (false alarms are flagged, not removed).
Edges still on the beach line at the end are extended to the bounding box.
O(n log n) time, O(n) space.

### Divide-and-conquer (`js/dc.js`)
Sites are sorted by x and split at the median; each half is solved recursively and the two
diagrams are merged along the **dividing chain**. Implemented after Guibas & Stolfi (1985), which
stores the dual (Delaunay triangulation) in a quad-edge structure: each cross edge added during a
merge is dual to one segment of the Voronoi dividing chain, so the diagram — and the chain at
every merge — is read directly off the result. O(n log n) time.

## Correctness testing

`node tests/run_tests.js` (or the *Correctness tests* tab on the page) checks every case for:

1. **Agreement** — both algorithms report the same set of neighbouring sites.
2. **Brute force** — for n ≤ 40, an independent O(n³) test: sites i, j are neighbours iff some circle
   through both has every other site strictly outside it. This is exact even for degenerate input.
3. **Vertices** — every Voronoi vertex is equidistant from its three nearest sites.
4. **Edges** — every edge's midpoint is equidistant from its two sites with no site closer.

Cases include random sets (n = 5…2000), collinear points (horizontal, vertical, diagonal), points
sharing the top y-coordinate, duplicates, a co-circular square, integer lattices with many
co-circular quadruples, and every input type used in the benchmark: **52/52 pass**.

`node tests/stress.js` runs 1,390 more cases (1,000 random sets checked against brute force,
300 integer lattices, 90 benchmark-style inputs up to 3,000 sites): **1,390/1,390 pass**.

## Benchmark

`node --expose-gc bench/benchmark.js` times both algorithms on the same point sets for three input
types (uniform, 20 Gaussian clusters, and a jittered grid where nearly every four neighbours are
co-circular), at n = 1,000 to 200,000, five seeds per size. Each measurement collects the heap,
does one untimed run, then takes the median of up to 15 timed runs. Results go to `results/`
(per-run CSV, summary CSV, and the data behind the website's **Benchmark** tab).

Results (Node 22, 2-core Xeon VM; full tables in `results/benchmark_summary.csv`):

| n | Sweep-line | Divide & conquer | D&C ÷ sweep |
|---|---|---|---|
| 1,000 | 3.2 ms | 2.3 ms | 0.72× |
| 10,000 | 38.6 ms | 53.6 ms | 1.39× |
| 100,000 | 635 ms | 735 ms | 1.16× |
| 200,000 | 1,399 ms | 2,064 ms | 1.48× |

(uniform input; clustered and near-grid inputs give D&C ÷ sweep between 1.1× and 1.4× at n ≥ 5,000)

- **Both grow like n log n.** Time per n·log₂n rises only slowly with n (memory effects), and both
  algorithms produced identical diagrams in every run.
- **The sweep-line wins from about 5,000 sites up; D&C is slightly faster at 1,000–2,000.**
- **The gap is in the output stage, not the core algorithm.** Building the Delaunay triangulation
  takes D&C about as long as the whole sweep (1,041 ms vs 1,052 ms at 200K), but D&C must then
  compute every Voronoi vertex (one circumcenter per triangle), which the sweep-line gets for free
  from its circle events.
- **D&C does more raw work:** it creates 9.9 Delaunay edges per site and deletes 6.9 of them during
  merges, with 31 in-circle tests per site. The sweep-line handles 1 site event, 2 circle events and
  1.6 discarded false alarms per site, and its beach line stays tiny (876 arcs at 200K, about 2√n).
- **Implementation matters.** The first version of D&C read the diagram off the triangulation using
  hash sets and maps, and both algorithms also built a test-only set of neighbour pairs inside the
  timed run. D&C was then 1.6–2.4× slower than the sweep-line at n ≥ 5,000. Replacing the hash
  structures with flat arrays, and leaving the test-only set out of timed runs for both algorithms,
  cut D&C's time at 200K from 4.1 s to 2.1 s and its gap from 2.1× to 1.5× (`results/initial/`
  keeps the first run for comparison).

## Visualization

- **Sweep-line tab:** drag or play the sweep line continuously; shows the beach line, breakpoints
  tracing edges, pending circle events (dashed), the latest event, and vertices found so far.
- **Divide & conquer tab:** steps through every base case and merge; before each merge the left and
  right sub-diagrams are shown in different colours, after it the dividing chain is highlighted.
  Optional Delaunay-dual overlay.
- **Side by side:** final diagrams from both algorithms, with edge/vertex counts and an agreement check.
- **Benchmark:** the measured results with charts and tables, plus a live run in your own browser.
- Click any canvas to add points; seedable random point sets.

## Running locally

Open `index.html` in a browser (no server needed). Node 16+:

```
node tests/run_tests.js                    # 52 correctness cases
node tests/stress.js                       # 1,390 stress cases
node --expose-gc bench/benchmark.js        # full benchmark (about 6 minutes)
node --expose-gc bench/benchmark.js --quick
```

## References

- de Berg, M., Cheong, O., van Kreveld, M., & Overmars, M. (2008). *Computational Geometry: Algorithms and Applications* (3rd ed.). Springer.
- Fortune, S. (1987). A sweepline algorithm for Voronoi diagrams. *Algorithmica*, 2(1), 153–174.
- Guibas, L., & Stolfi, J. (1985). Primitives for the manipulation of general subdivisions and the computation of Voronoi diagrams. *ACM Transactions on Graphics*, 4(2), 74–123.
- Preparata, F. P., & Shamos, M. I. (1985). *Computational Geometry: An Introduction*. Springer.
- Shamos, M. I., & Hoey, D. (1975). Closest-point problems. *Proc. 16th IEEE Symposium on Foundations of Computer Science*, 151–162.
