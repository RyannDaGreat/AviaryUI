<script>
  // Dev page for src/ui/sketch/SketchCanvas.svelte: the canvas full window over a stand-in for the dimmed 3D model, a sample
  // sketch (constrained plate, hole and slot), buttons for the tools and constraint commands, and a JSON readout of the
  // status. Served at ?dev=sketch by the dev server only; ?theme=dark|light and ?family= pick the theme, ?empty a blank sketch.
  import "../ui/theme.svelte.js";
  import SketchCanvas from "../ui/sketch/SketchCanvas.svelte";
  import {buildCircle, buildRect, idAllocator} from "../ui/sketch/tools.js";
  import {findRegions} from "../cad/sketch/regions.js";

  const TOOLS = ["select", "line", "rect", "rectCenter", "circle", "arc", "arcCenter", "spline", "point", "dimension"];
  const CONSTRAINTS = ["horizontal", "vertical", "coincident", "parallel", "perpendicular", "tangent", "equal", "symmetric", "midpoint", "fix", "pointOnLine", "pointOnCircle"];
  const SCOPE = {w: 60, t: 5};  // document parameters the sample's dimensions use
  const PLATE = {width: 60, height: 30};  // mm
  const HOLE = {x: 15, y: 15, r: 6};  // mm
  const SLOT = {x1: 36, x2: 48, y: 15, r: 5};  // mm: centres of the two end arcs, and their radius

  /**
   * Pure function. The sample sketch: a plate (rectangle at the origin, fully constrained, one dimension an expression),
   * a hole (fully constrained) and a slot of two arcs and two lines with tangent constraints (the right arc takes its radius from the tangent lines; the slot is free to move: drag it).
   *
   * @returns {{plane: Object, entities: Object[], constraints: Object[]}} solved coordinates
   *
   * @example makeSample().entities.some(e => e.type === "arc") // true
   */
  function makeSample() {
    const alloc = idAllocator({entities: [], constraints: []});
    const entities = [], constraints = [];
    const add = (...items) => { for (const item of items) item.id.startsWith("k") ? constraints.push(item) : entities.push(item); };
    const k = (type, fields) => ({id: alloc("constraint"), type, ...fields});
    const point = (x, y) => ({id: alloc("point"), type: "point", x, y});

    const plate = buildRect(alloc, {x: 0, y: 0}, {x: PLATE.width, y: PLATE.height});
    entities.push(...plate.entities);
    constraints.push(...plate.constraints.map(c => ({id: alloc("constraint"), ...c})));
    const [corner] = plate.corners, bottom = plate.entities[2].id, right = plate.entities[5].id;
    add(k("coincident", {a: corner, b: "O"}), k("length", {l: bottom, value: "w", label: [0, -9]}), k("length", {l: right, value: "w/2", label: [10, 0]}));

    const hole = buildCircle(alloc, {x: HOLE.x, y: HOLE.y}, {x: HOLE.x + HOLE.r, y: HOLE.y});
    entities.push(...hole.entities);
    const [holeCentre, holeCircle] = hole.entities.map(e => e.id);
    add(k("distanceX", {a: "O", b: holeCentre, value: HOLE.x, label: [0, -9.5]}), k("distanceY", {a: "O", b: holeCentre, value: HOLE.y, label: [-12, 0]}),
      k("diameter", {c: holeCircle, value: 2 * HOLE.r, label: [-8, 8]}));

    const {x1, x2, y, r} = SLOT;
    const [c1, c2, a1s, a1e, a2s, a2e, t1, t2, b1, b2] = [[x1, y], [x2, y], [x1, y + r], [x1, y - r], [x2, y - r], [x2, y + r], [x1, y + r], [x2, y + r], [x1, y - r], [x2, y - r]].map(([px, py]) => point(px, py));
    const arcLeft = {id: alloc("arc"), type: "arc", c: c1.id, s: a1s.id, e: a1e.id, r};  // counter-clockwise from the top round the left to the bottom
    const arcRight = {id: alloc("arc"), type: "arc", c: c2.id, s: a2s.id, e: a2e.id, r};  // from the bottom round the right to the top
    const top = {id: alloc("line"), type: "line", p1: t1.id, p2: t2.id};
    const low = {id: alloc("line"), type: "line", p1: b1.id, p2: b2.id};
    add(c1, c2, a1s, a1e, a2s, a2e, t1, t2, b1, b2, arcLeft, arcRight, top, low);
    add(k("coincident", {a: top.p1, b: arcLeft.s}), k("coincident", {a: top.p2, b: arcRight.e}), k("coincident", {a: low.p1, b: arcLeft.e}), k("coincident", {a: low.p2, b: arcRight.s}),
      k("tangent", {a: top.id, b: arcLeft.id}), k("tangent", {a: top.id, b: arcRight.id}), k("tangent", {a: low.id, b: arcLeft.id}), k("tangent", {a: low.id, b: arcRight.id}),
      k("horizontal", {l: top.id}), k("horizontal", {l: low.id}),
      k("radius", {c: arcLeft.id, value: "t", label: [-4, 9]}), k("distance", {a: c1.id, b: c2.id, value: "w/5", label: [0, 12]}));

    const guide = [point(30, -5), point(30, 35)];  // a construction line through the middle
    const guideLine = {id: alloc("line"), type: "line", p1: guide[0].id, p2: guide[1].id, construction: true};
    guide.forEach(p => { p.construction = true; });
    add(...guide, guideLine);
    return {plane: {kind: "std", name: "XY"}, entities, constraints};
  }

  const EMPTY = {plane: {kind: "std", name: "XY"}, entities: [], constraints: []};
  let sketch = $state.raw(new URLSearchParams(location.search).has("empty") ? EMPTY : makeSample());  // ?empty starts from a blank sketch
  let tool = $state("select");
  let status = $state.raw({});
  let selection = $state.raw([]);
  let view = $state.raw({});
  let commits = $state(0);
  let canvas = $state();
  let error = $state(null);

  const regions = $derived.by(() => {  // closed regions of the current sketch, tinted by the canvas
    const points = new Map(sketch.entities.filter(e => e.type === "point").map(e => [e.id, e]));
    return findRegions(sketch.entities, id => (id === "O" ? {x: 0, y: 0} : points.get(id)));
  });

  const readout = $derived(JSON.stringify({
    tool, commits, selection, status: status.status, dof: status.dof, free: [...(status.free ?? [])].length,
    conflicting: status.conflicting, hint: status.hint, message: status.message, error, zoom: view.zoom && Math.round(view.zoom * 100) / 100,
  }));

  $effect(() => { window.__dev = {sketch, status, selection, view, canvas, commits}; });  // the browser test scripts read this

  /**
   * Command. Runs a canvas command and shows its error text, if any.
   *
   * @param {() => string|null|void} run
   */
  function command(run) {
    error = run() ?? null;
  }
</script>

<div class="page">
  <div class="bar" role="toolbar" aria-label="Sketch commands">
    {#each TOOLS as name (name)}
      <button class="theme-control" type="button" aria-pressed={tool === name} class:active={tool === name} onclick={() => (tool = name)}>{name}</button>
    {/each}
    <span class="gap"></span>
    {#each CONSTRAINTS as type (type)}
      <button class="theme-control" type="button" onclick={() => command(() => canvas.applyConstraint(type))}>{type}</button>
    {/each}
    <span class="gap"></span>
    <button class="theme-control" type="button" onclick={() => command(() => canvas.applyDimension())}>dimension of selection</button>
    <button class="theme-control" type="button" onclick={() => command(() => canvas.deleteSelection())}>delete</button>
    <button class="theme-control" type="button" onclick={() => command(() => canvas.toggleConstruction())}>construction</button>
    <button class="theme-control" type="button" onclick={() => command(() => canvas.selectAll())}>select all</button>
    <button class="theme-control" type="button" onclick={() => command(() => canvas.fit())}>fit</button>
  </div>
  <div class="stage">
    <div class="model" aria-hidden="true"></div>
    <SketchCanvas bind:this={canvas} {sketch} scope={SCOPE} {tool} {regions} frameLabel="Top plane"
      onchange={(next, {commit}) => { sketch = next; if (commit) commits++; }}
      onselection={ids => { selection = ids; }}
      onstatus={next => { status = next; }}
      onview={next => { view = next; }}
      ontool={name => { tool = name; }} />
  </div>
  <pre class="readout">{readout}</pre>
</div>

<style>
  .page { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .bar { display: flex; flex-wrap: wrap; gap: var(--space-small); padding: var(--space-small); border-bottom: var(--line-width) solid var(--line); background: var(--panel); }
  .bar button { height: var(--toolbar-height); border: var(--line-width) solid var(--line); }
  .bar button:hover { border-color: var(--strong-line); }
  .gap { flex: 0 0 var(--space-large); }
  .stage { position: relative; flex: 1; min-height: var(--zero); overflow: hidden; }
  .model { position: absolute; inset: var(--zero); background: var(--canvas); }  /* stands in for the dimmed 3D viewport behind the sketch */
  .readout { margin: var(--zero); padding: var(--space-small) var(--space-medium); border-top: var(--line-width) solid var(--line); background: var(--panel); font-family: var(--font-code); font-size: var(--font-size-small); white-space: pre-wrap; word-break: break-all; }
</style>
