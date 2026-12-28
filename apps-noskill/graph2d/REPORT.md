# Penguin Graph — build report

A 2D graphing calculator that runs entirely in the browser (static site: Vite + Svelte 5, no CDN, no web fonts, no network calls at runtime).

* Build: `npx vite build` → `dist/` (relative `base: './'`, so it works from any sub-folder, e.g. `/apps/graph/`).
* Dev: `npx vite --host 0.0.0.0 --port 49620 --strictPort`.
* Tests live in `tests/` (puppeteer drives the *built* app; see "What I tested").

## What the app does

**Expression list (left) with live typesetting.** Every line is plain text that is parsed on each keystroke and shown as typeset math (fractions, exponents, radicals, Σ/∫ with limits, piecewise braces, subscripts, Greek). Focusing a line shows the raw text with a floating typeset preview; syntax errors are explained in words (after a short pause, so half-typed input does not flash red). A keypad inserts symbols at the caret. Enter adds a line, Backspace on an empty line deletes it, ↑/↓ move between lines.

**What can be graphed**

| Kind | Example |
|---|---|
| functions | `y=x^2`, `x^2` (bare), `f(x)=sin(x)/x`, `f'(x)`, `d/dx x^3` |
| implicit equations | `x^3+y^3=6xy`, `sin(x)+sin(y)=0.9` (marching squares + local refinement, pole filtering) |
| inequalities & shading | `y<f(x)-3`, `1<y<3`, `x^2+y^2<=1 {y>0}`; hierarchical anti-aliased raster fill |
| parametric | `(cos(t),sin(2t))` with an editable t-range |
| polar | `r=1+2cos(theta)` (θ range editable); polar inequalities work through `r`/`theta` |
| sliders | `a=3` becomes a slider; undefined names offer "Add slider"; per-slider min/max/step, play/pause, speed, loop / back-and-forth / once |
| points, lists, tables | `(2,3)`, `P=(a,b)`, `[1,3...11]`, `L[L>2]`, `mean(L)`, `(L,f(L))`; tables with live columns |
| draggable points | any point built from numbers or sliders, and every table point (edits the cell) |
| regressions | `y_1 ~ m x_1 + b`; linear/quadratic/exponential/power from a menu, or any custom model (`a sin(b x_1)+c`). Linear-in-parameter models are solved exactly (QR); others by grid search + Levenberg–Marquardt. Shows parameters, R², RMSE, n |
| piecewise | `{x<0:-x, 0<=x<2:x^2, 4}`, restrictions `{0<x<2}` on any expression |
| calculus helpers | row menu: add tangent line (+slider, +point), derivative curve, shaded area under curve (+bounds sliders, +integral value); `int(a,b,f(x))`, `sum(k,1,n,…)`, `prod`, numeric derivatives |
| points of interest | click any curve: roots, y-intercept, local min/max, intersections with other curves (exact root-finding for y=f(x) pairs, polyline intersection for the rest); hover shows a label, click pins it |

**Canvas.** Smooth wheel zoom anchored at the cursor, drag-pan with inertia, two-finger pinch (pointer events), double-click zoom, arrow/+/−/0 keys, reset and zoom-to-fit buttons, hover trace with coordinates, adaptive sampling (midpoint-deviation refinement, bisection at domain edges, asymptote/jump breaking, off-screen culling), interactive quality drops to cheap sampling while moving and "settles" to full quality 150 ms later. Optional π-labelled x axis.

**Files.** Save/Open use the File System Access API when it exists (re-saving silently overwrites the chosen file; Save As asks again). Otherwise Save is a download and Open is a file chooser (also drag-and-drop a file onto the page). Export PNG (1×–4×, optional transparent background) and SVG (vector curves; shaded regions embedded as images). "Share link" encodes the whole graph in the URL hash. The graph is also autosaved to `localStorage`.

**Undo / redo** covers every edit (typing is coalesced, slider drags are coalesced, a point drag is one step, helper actions that create several lines are one step, loading a demo is one step and restores the previous view).

**Keyboard shortcuts**: Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, Ctrl+S, Ctrl+Shift+S, Ctrl+O, Ctrl+E (PNG), Ctrl+Shift+E (SVG), Alt+N (expression), Alt+T (table), Space (play/pause sliders), + − 0 arrows (view), `?` (help), Esc.

**"Penguin Suite"** link in the top bar goes to `../../`.

## Demos (Demos menu and start screen, with live thumbnails)

1. **Penguin portrait** – graph art from ~30 inequalities/polygons/points; a "blink" slider animates the eyes.
2. **Projectile motion** – sliders for speed, angle (degrees), gravity and launch height; parametric trajectory with a computed time domain, flight-time/range/apex read-outs, a flight clock slider with a velocity vector, and the 45° reference arc.
3. **Fourier square wave** – `S(x)=4/π Σ sin((2k−1)x)/(2k−1)` with an animated number of terms, list-valued harmonics `y=…(2K−1)…` drawn as many curves, the target square wave as a piecewise function, π-labelled axis and a numeric integral error.
4. **Calculus tangent explorer** – function, tangent, secant (shrinking step), derivative curve, shaded definite integral, slope/area read-outs; click any curve for roots/extrema.
5. **Data regression** – table of chick-growth data with linear, quadratic and exponential fits, R² for each, prediction points, draggable data points.
6. **Curve garden** – polar rose and spiral, Lissajous, hypotrochoid, implicit folium and a trig lattice, sliders for everything.
7. **Lists, piecewise & shading** – piecewise function, list-valued points, inequality shading, draggable triangle with live area and centroid.

## What I tested

Automated, in headless Chrome driven by puppeteer against the **built** app served from a sub-folder (`/apps/graph/`, so `base: './'` is exercised), at most one browser at a time, always closed:

* `t0-smoke` start screen, 7 demo cards, no console errors.
* `t1-demos` every demo opens from the Demos menu, settles at full quality, has no item or plot errors (screenshots reviewed).
* `t2-interact` typing with live parse/typeset, slider drag writes back to text, undo/redo, syntax error message, "Add slider" chip, keypad insertion, table entry with auto rows, regression menu and fitted values.
* `t3-canvas` click-to-find roots/extrema/intercepts (values checked), pan, wheel zoom in/out, two-finger pinch through CDP touch events, reset, Space plays/pauses sliders, dragging a point rewrites its text, one undo reverts the whole drag, dragging a table point edits the cell and refits.
* `t4-files` over a **LAN IP (plain http, not a secure context)**: no File System Access API, Save becomes a download, Open uses a file chooser, an invalid file gives a readable error, PNG/SVG downloads are valid, share link round-trips, the File menu explains the limitation; over localhost with stubbed pickers: Ctrl+S uses the picker, a second Ctrl+S overwrites silently, Ctrl+Shift+S asks again, Ctrl+O opens.
* `t5-ui` dark theme from `prefers-color-scheme`, theme toggle, Suite link target, calculus helpers (and that one undo reverts them), help dialog, graph settings range, keyboard zoom/reset, mobile layout (390 px) with no horizontal overflow.
* `t6-perf` pan/zoom/animation frame times for every demo (interactive frames 1–30 ms; full redraw worst case ≈130 ms).
* `t7-typed` eleven different curve types typed by keystroke.
* `t8-layouts` HiDPI backing store, tablet (820 px) and phone (360 px) layouts without horizontal overflow, dark phone screenshot reviewed.
* `t0-smoke` also records every network request: all of them stay on the app's own origin (no CDN, no web fonts, nothing external).
* Node-level: `math-smoke` (≈50 expression values), `regress-smoke`, `reg-engine`/`reg-engine2` (exponential, power, quadratic, sine models through the engine, including aliasing-prone sine data), `engine-smoke`, `demos-smoke`, `fixes-check`.
* A sub-agent fuzzed the math engine with ~150 expressions and documents (`tests/qa-math/`). It confirmed 9 bugs and several smaller ones; all the serious ones are fixed and re-checked: plotting hang on huge lists (now capped at 200 curves, list values cached across curves), `atan2` tokenising as `atan·2`, missing `sech/csch/coth/asec/acsc/acot/asech`, multi-digit and negative unicode superscripts (`2¹⁰`, `2⁻²`), uncaught `RangeError` on a 9000-term line (now an ordinary error), self- and mutual-circular definitions (all members and dependants flagged), `sum`/`prod` with a NaN bound, aliased/poor nonlinear sine fits (frequency-aware start grid, tie-break towards small parameters), Greek function names, list-length mismatches in user functions, arity checks for built-ins, `gamma` at poles, zero-length loops in implicit curves, `r=2` now always a polar curve, built-in constants cannot be redefined (clear message). A per-curve time budget (3 s full quality, 0.9 s interactive) stops pathological plots such as 8-deep nested derivatives.

Run everything: `zsh tests/deploy.sh && zsh tests/run-all.sh` (needs `node tests/serve.mjs /tmp/pg-site 49620` running; `deploy.sh` builds and copies `dist/` into `/tmp/pg-site/apps/graph/` so the app is tested from a sub-folder).

`npx vite build` finishes with no warnings.

## Known gaps

* Not a full computer algebra system: derivatives and integrals are numeric (central differences, adaptive Gauss–Kronrod); there is no symbolic simplification or exact roots.
* Regions from different lines overlap by alpha blending, exactly like stacked transparencies; there is no inverse "xor" mode.
* Implicit curves may miss features smaller than ~4 px, or isolated points such as `x^2+y^2=0`.
* Parametric/polar domains are edited in the fields under the line, not via `{restrictions}` on the parameter (restrictions still filter).
* Lists of lists, 3D, complex numbers, statistics tests/distributions and folders are not implemented. Only 2D points `(x, y)` exist.
* Function-call arguments without parentheses take one factor (`sin x^2` is sin(x²), `sin 2x` is sin(2)·x).
* The SVG export embeds shaded areas as PNG images (curves, points, text and grid are real vectors).
* The typeset display is built with HTML/CSS, not a math font, so very tall nested constructs are only approximately aligned.
* One regression parameter set per name: two regressions cannot share the parameter name `m`.
* Sliders animate by time, not per-frame deterministic stepping, so values depend on frame timing.
* `r = …` is always a polar curve (as in most graphing tools), so `r` cannot be used as a slider name; use `R` or `r_1`.
* Not supported: `≠`, `%`, `2[1,2]` (use `2*[1,2]`), `pi2`. `int(0,1,1/x)` returns a large number rather than reporting divergence.
* Oscillatory regression models (`a sin(b x)`) can converge on an aliased but equivalent frequency (the fit is exact at the data points; the app prefers the smallest parameters, but the curve between points may differ from the "true" one).

## Design choices (look and layout)

* **Arctic palette, penguin accent.** Deep navy header with a single orange accent (the beak) used only for the "Penguin Suite" link and key highlights; ice-blue grid and neutral panels so the *graph colours* are the loudest thing on screen. Light and dark themes (follows the system, can be overridden) because graphs are read for long sessions.
* **Two panes like a notebook.** Expressions on the left (resizable, collapsible; becomes a bottom sheet under 900 px), graph on the right with a small floating control cluster. The list is the primary workspace, so each row keeps controls (visibility dot, ⋯ menu, slider, domain, regression chips) inside the row instead of in modal dialogs.
* **Typeset-in-place without layout jumps.** The typeset line is always in flow; focusing overlays a text input exactly on top and floats the live preview underneath, so rows never resize when you click (early versions collapsed on blur and ate clicks on the "Add slider" chip; the tests caught it).
* **Coloured dots are the visibility toggles** and the legend at once; sliders carry the colour of their line.
* **One scene, two renderers.** The canvas, the PNG export and the SVG export all consume the same drawing primitives, so exports match the screen. PNG export re-renders at the larger size instead of upscaling.
* **Never fail silently.** Parse errors, undefined names (with a one-click slider), evaluation errors, plot errors, failed saves/opens, blocked clipboard, unavailable storage and unexpected exceptions all end up as visible text or toasts; insecure-origin limitations are explained in the File menu, the export dialog and Help.
* **System fonts only.** Math uses the platform's math/serif fonts with italic variables; nothing is downloaded, which also keeps the app usable offline.
