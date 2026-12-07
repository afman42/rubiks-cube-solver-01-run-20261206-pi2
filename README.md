# Axis Budget — original Rubik’s Cube solver

A deterministic, dependency-free two-phase solver for Node.js 22. The implementation
and test programs were written for this entry. No baseline code, kit cube model,
practice answers, or generated tables are included in the solver.

## Run

Use a Node 22 release that supports direct `.ts` execution (tested: 22.20.0).

```sh
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
```

Defaults are `/input` and `/output`. Directory IDs are processed in sorted order.
Each `<id>/cube.txt` contains 54 facelets in `URFDLB` order; each output
`<id>/solution.txt` is one newline-terminated sequence of `U R F D L B` moves,
optionally suffixed with `2` or `'`. An already-solved input produces just a newline.
Each quarter, half, or inverse turn counts as one move. All 18 single-turn states
produce one-turn solutions.

The runtime imports only local source modules and Node standard-library modules.
It performs no network access, file-based table caching, random sampling, or
wall-clock-dependent search termination. `CUBE_PROFILE=1` prints startup time,
per-cube search time/work, and resident memory to stderr without changing answers.

## Method

- `model.mjs` constructs sticker positions and outward normals from face bases.
  Clockwise turns come from integer 3D rotations, then decode into independently
  defined corner and edge permutations/orientations. Parsing checks piece
  uniqueness, corner twist, edge flip, permutation parity, centers, and a full
  facelet round trip.
- `tables.mjs` derives all transitions at startup. Four breadth-first distance
  tables cover twist × slice membership, flip × slice membership, corner
  permutation × slice permutation, and non-slice edge permutation × slice
  permutation. Every expected coordinate must be reached. There are no shipped
  binary tables.
- `solver.mjs` uses deterministic iterative-deepening searches. Phase one fixes
  orientations and the middle slice (at most 12 moves); phase two solves the
  remaining permutations with U/D turns and side half-turns (at most 18).
  Admissible distances and canonical face ordering prune branches.
- `main.ts` obtains a solution for **every** cube before improving any answer.
  A shared **150,000,000 candidate-transition ceiling** includes both phases,
  rejected candidates, all axis/inverse attempts, and fallback searches. Initial
  searches try three axes with two-million-transition slices and a bounded
  twelve-million-transition fallback. Improvement work shares the remainder,
  capped at fifteen million per cube, over three axes and inverse states.
  Solved/single-turn inputs consume no search budget, so their allocation is
  available to later cubes.
- The best incumbent survives budget exhaustion during improvement. Solutions
  are mapped back to the input frame, adjacent same-face moves are combined,
  and the original cube is replayed before output. Failure to obtain an initial
  solution within the bounded attempts raises an explicit error. Exhaustive
  optimality or success for every possible legal cube is not claimed.

## Verification

The kit is an external test oracle only. Neither test program is imported by the
entry point. All generated inputs, outputs, and logs belong outside this repo.

```sh
KIT=/path/to/rubiks-cube-solver-01-run-20261206-kit
SCRATCH=/tmp/axis-budget-tests
node verify.mjs "$KIT"
node stress.mjs "$KIT" "$SCRATCH"
MAKEFUN_INPUT_DIR="$KIT/practice/input" MAKEFUN_OUTPUT_DIR="$SCRATCH/practice" \
  CUBE_PROFILE=1 taskset -c 0 node main.ts
node verify.mjs "$KIT" "$SCRATCH/practice"
MAKEFUN_OUTPUT_DIR="$SCRATCH/practice" MAKEFUN_REFERENCE_DIR="$KIT/practice/reference" \
  MAKEFUN_SCORES_DIR="$SCRATCH/scores" node "$KIT/program/scorer/score.ts"
```

`verify.mjs` checks all 18 geometric moves against the kit, four-turn identities,
inverses, 100 seeded sequences, encoding round trips, and rotation conjugacy.
With an output path it also checks all ten practice solutions and reports their
mean points.

`stress.mjs` creates and solves 163 cases: solved, all 18 single turns, 60 independent
16–18-turn scrambles, 20 long scrambles, 50 uniformly shuffled legal cubie states,
ten subgroup scrambles, superflip, and three structured patterns. All answers
are checked using the external checker. It also compares every coordinate
transition against full cubie replay on 100 seeded states, checks pruning-table
coverage, and rejects single-edge flips/single-corner twists.

It creates `batch0`, `batch1`, and `batch2` (ten short, long, and uniform cubes)
for full entry-point checks:

```sh
MAKEFUN_INPUT_DIR="$SCRATCH/batch2" MAKEFUN_OUTPUT_DIR="$SCRATCH/uniform-output" \
  taskset -c 0 node main.ts
node stress.mjs "$KIT" "$SCRATCH/batch2" "$SCRATCH/uniform-output"
```

## Recorded results

Node **22.20.0**, Linux, CPU affinity **0**, all tables generated fresh per process:

| Check | Result |
| --- | --- |
| Practice cubes solved by external checker | 10 / 10 |
| Practice mean points | **700.906 / 1000** |
| Official aggregate score | **700906 / 1000000** |
| Practice move counts, sorted input IDs | 19, 20, 20, 19, 19, 19, 20, 19, 20, 16 |
| Practice wall time, two runs | **5.045 s**, **5.439 s** |
| Table startup, first practice run | **0.794 s** |
| Peak RSS, practice repeat / verification driver | **95,992 KiB** (93.74 MiB) |
| Extra ten-cube short / long / uniform CLI batches | **4.882 / 5.157 / 6.866 s** |
| Additional model/solver stress cases checked | **163 / 163** |
| Repeated practice answer bytes | Identical |

The practice-output SHA-256, hashing each sorted relative `solution.txt` path,
then a zero byte, then its contents, is:

```text
b8db3d94064ae8338690256467b4de84fc066e159b8e7e6edc14d0a1477c2066
```

Timing varies with host contention; the work count and output do not. The final
budget retains the same practice score as the larger experimental budget while
leaving substantial margin below the requested 25-second ten-cube ceiling.
