<!--
  SelectionOverlay — everything the canvas draws over the slide in screen pixels, so it stays crisp and the same size at
  any zoom: the grid, the hover outline, selection outlines with eight resize handles and a round rotation handle,
  connector end handles, an entered group's dashed frame, smart guides, the marquee, connection sites and the angle
  readout while rotating. Handles carry data-handle; the canvas reads it on pointerdown (the rest ignores the pointer).
-->
<script>
  import {viewport, guides} from "./view.svelte.js";
  import {HANDLES, pointAt, cornersOf, unionBounds, visualBounds} from "../lib/model/geometry.js";
  import {connectorPath} from "../lib/model/connectors.js";

  let {selected = [], hover = null, group = null, handles = true, editing = false, guideLines = [], marquee = null, sites = null,
    readout = null, slide} = $props();

  const HANDLE = 8;  // px: a resize handle's side, big enough to grab, small enough not to hide a small shape
  const ROTATE_GAP = 22;  // px from the top edge to the rotation handle: clear of the top handle
  const ROTATE_R = 5;  // px radius of the rotation handle
  const END_R = 5;  // px radius of a connector end handle
  const SITE_R = 4;  // px radius of a connection site dot
  const CROWDED = 3 * HANDLE;  // px: a side shorter than this hides its middle handle so corners stay grabbable
  const TICK = 4;  // px: half-length of the end ticks on an equal-spacing guide
  const CURSORS = ["ns-resize", "nesw-resize", "ew-resize", "nwse-resize"];  // by handle direction in 45° steps from north
  const HANDLE_ANGLE = {n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315};

  /**
   * Query (reads the viewport). A slide point in screen pixels of the canvas, on a pixel centre so one-pixel lines stay crisp.
   * @example // toScreen({x: 0, y: 0}) with pan (10.2, 20) and zoom 1 -> {x: 10.5, y: 20.5}
   */
  function toScreen(p) {
    return {x: Math.round(p.x * viewport.zoom + viewport.panX) + 0.5, y: Math.round(p.y * viewport.zoom + viewport.panY) + 0.5};
  }

  /** Query (reads the viewport). An element's outline as an SVG points list in screen pixels. */
  function outline(el) {
    return cornersOf(el).map(toScreen).map(p => `${p.x},${p.y}`).join(" ");
  }

  /** Query (reads the viewport). A connector's path in screen pixels (the same route shape, mapped). */
  function connectorScreenPath(el) {
    return connectorPath({...el, start: toScreen(el.start), end: toScreen(el.end)});
  }

  /** Pure function. The resize cursor for a handle of an element turned by `rot` degrees. @example // cursorFor("e", 90) === "ns-resize" */
  function cursorFor(name, rot) {
    return CURSORS[Math.round(((HANDLE_ANGLE[name] + rot) % 360 + 360) % 360 / 45) % 4];
  }

  /** The frame the handles sit on: the element itself (rotated) when one box element is selected, else the selection's bounds. */
  const frame = $derived.by(() => {
    const boxes = selected.filter(el => el.type !== "connector");
    if (!selected.length || !boxes.length) return null;
    if (selected.length === 1) return selected[0];
    return {...unionBounds(selected.map(visualBounds)), rot: 0};
  });

  /** Handle positions in screen pixels, with the middle handles of crowded sides dropped. */
  const handlePoints = $derived.by(() => {
    if (!frame) return [];
    const w = frame.w * viewport.zoom, h = frame.h * viewport.zoom;
    return Object.entries(HANDLES)
      .filter(([name]) => !((name === "n" || name === "s") && w < CROWDED) && !((name === "e" || name === "w") && h < CROWDED))
      .map(([name, [fx, fy]]) => ({name, ...toScreen(pointAt(frame, fx, fy))}));
  });

  /** The rotation handle and the top-centre point its stem starts from, in screen pixels. */
  const rotateHandle = $derived.by(() => {
    if (!frame) return null;
    const top = toScreen(pointAt(frame, 0.5, 0)), a = (frame.rot ?? 0) * Math.PI / 180;
    return {top, x: top.x + Math.sin(a) * ROTATE_GAP, y: top.y - Math.cos(a) * ROTATE_GAP};
  });

  const single = $derived(selected.length === 1 ? selected[0] : null);
  const slideScreen = $derived({...toScreen({x: 0, y: 0}), w: slide.w * viewport.zoom, h: slide.h * viewport.zoom});
  const gridPx = $derived(guides.gridSize * viewport.zoom);
</script>

<svg class="overlay" aria-hidden="true">
  {#if guides.grid && gridPx >= HANDLE}
    <defs>
      <pattern id="canvas-grid" width={gridPx} height={gridPx} x={slideScreen.x} y={slideScreen.y} patternUnits="userSpaceOnUse">
        <path class="grid-line" d="M{gridPx} 0V{gridPx}H0" />
      </pattern>
    </defs>
    <rect x={slideScreen.x} y={slideScreen.y} width={slideScreen.w} height={slideScreen.h} fill="url(#canvas-grid)" />
  {/if}

  {#if group}<polygon class="group-frame" points={outline(group)} />{/if}

  {#if hover && !selected.some(el => el.id === hover.id)}
    {#if hover.type === "connector"}<path class="hover" d={connectorScreenPath(hover)} />{:else}<polygon class="hover" points={outline(hover)} />{/if}
  {/if}

  {#each selected as el (el.id)}
    {#if el.type === "connector"}<path class="selected" d={connectorScreenPath(el)} />
    {:else}<polygon class="selected" class:editing points={outline(el)} />{/if}
  {/each}

  {#if handles && !editing}
    {#if selected.length > 1 && frame}<polygon class="bounds" points={outline(frame)} />{/if}
    {#if frame && !(single?.locked)}
      <line class="stem" x1={rotateHandle.top.x} y1={rotateHandle.top.y} x2={rotateHandle.x} y2={rotateHandle.y} />
      <circle class="handle rotate" data-handle="rotate" cx={rotateHandle.x} cy={rotateHandle.y} r={ROTATE_R} />
      {#each handlePoints as p (p.name)}
        <rect class="handle" data-handle={p.name} x={-HANDLE / 2} y={-HANDLE / 2} width={HANDLE} height={HANDLE}
          transform="translate({p.x} {p.y}) rotate({frame.rot ?? 0})" style:cursor={cursorFor(p.name, frame.rot ?? 0)} />
      {/each}
    {/if}
    {#if single?.type === "connector" && !single.locked}
      {#each ["start", "end"] as end}
        {@const p = toScreen(single[end])}
        <circle class="handle end" class:attached={single[end].elementId} data-handle="end-{end}" cx={p.x} cy={p.y} r={END_R} />
      {/each}
    {/if}
  {/if}

  {#if sites}
    {#each sites.points as site, i}
      {@const p = toScreen(site)}
      <circle class="site" class:active={i === sites.active} cx={p.x} cy={p.y} r={SITE_R} />
    {/each}
  {/if}

  {#each guideLines as g}
    {@const a = toScreen({x: g.x1, y: g.y1})}
    {@const b = toScreen({x: g.x2, y: g.y2})}
    <line class="guide" class:gap={g.kind === "gap"} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
    {#if g.kind === "gap"}
      {@const vertical = a.x === b.x}
      {#each [a, b] as end}
        <line class="guide" x1={vertical ? end.x - TICK : end.x} y1={vertical ? end.y : end.y - TICK} x2={vertical ? end.x + TICK : end.x} y2={vertical ? end.y : end.y + TICK} />
      {/each}
    {/if}
  {/each}

  {#if marquee}
    {@const a = toScreen(marquee)}
    <rect class="marquee" x={a.x} y={a.y} width={marquee.w * viewport.zoom} height={marquee.h * viewport.zoom} />
  {/if}
</svg>

{#if readout}<div class="readout" style:left="{readout.x}px" style:top="{readout.y}px">{readout.text}</div>{/if}

<style>
  .overlay { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); pointer-events: none; overflow: visible; }
  .overlay * { vector-effect: non-scaling-stroke; }
  .grid-line { fill: none; stroke: var(--canvas-grid); stroke-width: var(--line-width); }
  .hover { fill: none; stroke: var(--accent); stroke-width: var(--line-width); opacity: var(--hover-outline-ink); }
  .selected { fill: none; stroke: var(--accent); stroke-width: var(--line-width); }
  .selected.editing { stroke-dasharray: var(--dash-short); }
  .bounds { fill: none; stroke: var(--accent); stroke-width: var(--line-width); stroke-dasharray: var(--dash-short); }
  .group-frame { fill: none; stroke: var(--muted); stroke-width: var(--line-width); stroke-dasharray: var(--dash-long); }
  .stem { stroke: var(--accent); stroke-width: var(--line-width); }
  .handle { fill: var(--handle-fill); stroke: var(--accent); stroke-width: var(--line-width); pointer-events: all; }
  .handle.rotate { cursor: grab; }
  .handle.end { cursor: move; }
  .handle.end.attached { fill: var(--accent); }
  .site { fill: var(--handle-fill); stroke: var(--accent); stroke-width: var(--line-width); }
  .site.active { fill: var(--accent); }
  .guide { stroke: var(--guide); stroke-width: var(--line-width); }
  .marquee { fill: var(--marquee-fill); stroke: var(--accent); stroke-width: var(--line-width); }
  .readout { position: absolute; padding: var(--tooltip-padding); background: var(--raised); color: var(--text); border: var(--line-width) solid var(--line); font-family: var(--font-code); font-size: var(--tooltip-font-size); pointer-events: none; white-space: nowrap; }
</style>
