# Penguin Graph 3D

A 3D graphing calculator for the browser (Vite + Svelte 5 + three.js), part of the Penguin Suite. Built from the
`aviary-ui-style` kit (copied into `src/aviary/`).

Dev: `npx vite --host 0.0.0.0 --port 49180 --strictPort`. Build: `npx vite build` (writes `../../docs/graph3d`).
Tests: `node --test $(find src/lib -name '*.test.js')` (56 tests: parser, compiler, classifier, geometry, camera math, STL).
Icons: `node scripts/make-icons.mjs` after adding an `mdi:` icon (writes `src/icons.generated.js`, so the bundle holds the 32 icons used, not all 7000).
Svelte is pinned to 5.61.0: 5.62+ deprecates `class:` and `use:`, which the kit uses.

## Layout

| Path | What it is |
|---|---|
| `src/aviary/` | the kit copy (see "Kit changes" below) |
| `src/lib/math/` | expression language: tokenizer, parser, LaTeX, JS compiler, classifier (pure) |
| `src/lib/geometry/` | mesh builders: surfaces, tubes, marching cubes (+ worker), fields, ODEs, contours, colormaps (pure) |
| `src/lib/scene/` | the three.js view: camera, lights, axes, grid, clipping box, tracing, PNG/STL export |
| `src/lib/doc/` | the document model, undo history, demos, file save/load |
| `src/components/` | Svelte UI |
| `src/dev/Gallery.svelte` | kit gallery, mounted at `?gallery` (dev audit only) |

## Contracts between modules

These are the interfaces the modules agree on. Change one only together with every user of it.

### Expression language (`src/lib/math/`)

Desmos-like input, one expression per row. `analyzeAll(texts: string[]) -> Descriptor[]` (pure) analyses every row
together (rows define parameters and functions for each other). Syntax:

- numbers, `+ - * / ^`, implicit multiplication (`2x`, `xy`, `2sin(x)`, `(x+1)(x-1)`), unary minus, `|x|`, factorial is not supported.
- functions: `sin cos tan sec csc cot asin acos atan atan2 sinh cosh tanh asinh acosh atanh exp ln log log2 sqrt cbrt abs floor ceil round sign min max mod hypot`.
- constants `pi π tau τ e`; Greek names `theta θ phi φ rho ρ alpha α beta β gamma γ sigma σ omega ω lambda λ mu μ`; subscripts `a_1`, `x_0`.
- unknown multi-letter names that are not defined split into single letters (`xy` = `x*y`), as in Desmos.

Row kinds, detected from the text:

| Text | kind | Meaning |
|---|---|---|
| `a = 2.5` (constant right side, single-letter or subscripted name not x y z u v t r θ φ ρ) | `param` | slider |
| `k = 2a`, `f(x,y) = x^2 + y` | `define` | derived constant / user function (inlined into users) |
| `z = f(x,y)`, `x = f(y,z)`, `y = f(x,z)` | `surface` mode `explicit` | |
| `(X(u,v), Y(u,v), Z(u,v))` using `u` and/or `v` | `surface` mode `parametric` | |
| `r = f(θ, z)` | `surface` mode `cylindrical` (θ∈[0,2π], z∈bounds) | |
| `z = f(r, θ)` (uses r or θ) | `surface` mode `polar` (r∈[0, max(|x|,|y|) bound], θ∈[0,2π]) | |
| `ρ = f(θ, φ)` | `surface` mode `spherical` (θ∈[0,2π], φ∈[0,π]) | |
| any other equation in x,y,z (and r, θ, ρ, φ derived from them) | `implicit` | marching cubes of lhs − rhs = 0 |
| inequality is not supported (error message says so) | `error` | |
| `(X(t), Y(t), Z(t))` using `t` only | `curve` | |
| `(1, 2, 3)` constant tuple | `point` | |
| `[(0,0,0), (1,1,1), …]` | `points` | scatter, optionally connected as a polyline |
| `(P(x,y,z), Q(x,y,z), R(x,y,z))` using x,y,z | `field` | vector field |
| `(x, y, z)' = (P, Q, R)` | `ode` | trajectory from a start point (row settings) |

Descriptor fields: `{kind, latex, error, missing, ...}` where `missing` lists undefined free names (UI offers sliders). The per-kind fields
sit directly on the descriptor (`desc.ranges`, `desc.fn`, not `desc.surface.ranges`): `param {name, value}`; `define {name, args}`;
`surface {mode, axis, params: [p1, p2], ranges: [[lo, hi], [lo, hi]] as strings, fn(a, b, P, out), src}`;
`implicit {fn(x, y, z, P), src}`; `curve {param: 't', range: [lo, hi] strings, fn(t, P, out), src}`; `point {fn(P, out)}`; `points {fn(P) -> Float64Array flat xyz}`;
`field {fn(x, y, z, P, out)}`; `ode {fn(x, y, z, t, P, out)}`. Range strings may name the view bounds: `"xmin" "xmax" "ymin" …`.
`P` is a plain object `{name: number}` of slider values and derived constants (`evaluateParams(descriptors, values) -> P`).
Compiled code references parameters as `P["name"]` only; user functions are inlined, so `src` strings are self-contained
(the marching-cubes worker rebuilds `fn` from `src` with `new Function`).
`compileScalar(text, vars, descriptors) -> {fn, src, latex, error}` compiles a colour expression or a range bound.

### Geometry (`src/lib/geometry/`)

All pure, typed arrays out: `surfaceMesh`, `curvePoints`, `tubeMesh`, `odeTrajectory`, `fieldArrows`, `marchingCubes`
(also run in `implicit.worker.js` through `implicitClient.js`, latest job per row wins), `contourSegments`, `colormap`.
See each file's docstrings.

### Scene (`src/lib/scene/View.js`)

`createView(container, callbacks)` returns `{setBounds, setObjects, setOptions, setCamera, exportPNG, exportSTL, dispose}`;
render items are plain objects (see `View.js`).

## Kit changes

- `svelte/Popover.svelte` added: an anchored panel (the Bounds editor) built like the kit's Dropdown (same placement rules: flips, never shifts).
- Everything else in `src/aviary/` is the kit unchanged.

## Behaviour notes

- The 3D view re-frames the box on every resize until the user moves the camera (the container is 1 px wide at first paint).
- `GraphView.svelte` rebuilds only rows whose geometry key changed (text, shaping settings, used parameter values, bounds); colour, opacity and visibility restyle without a rebuild.
- The dev server also serves `?gallery` (the kit gallery) and exposes `window.__view` for the audit scripts; the built site has neither.
- URL params for audits: `?demo=<id>&theme=dark|light&family=nocturne|tide|graphite|whiteboard|sandstone&settings=1`.
