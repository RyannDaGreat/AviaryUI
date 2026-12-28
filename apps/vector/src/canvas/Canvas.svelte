<!--
  Canvas: the infinite pan/zoom surface. PanZoom owns the viewport; this draws the artboards and the document (one SVG, one
  group per node), the overlay (handles, guides) and the minimap, and turns pointer events into tool calls.
-->
<script>
  import PanZoom from "../aviary/sveltelib/PanZoom.svelte";
  import MiniMap from "../aviary/sveltelib/MiniMap.svelte";
  import NodeView from "./NodeView.svelte";
  import Overlay from "./Overlay.svelte";
  import TextEdit from "./TextEdit.svelte";
  import {editor} from "../editor/store.svelte.js";
  import {TOOL_HANDLERS, editableSubpaths} from "./tools.js";
  import {selectableIds, allBoardsRect, finishTextEditing} from "../editor/actions.js";
  import {snapLines} from "../editor/snap.js";
  import {worldBox, parentMatrix} from "../editor/commands.js";
  import {isEmptyBox, apply, mul, nodeMatrix, invert} from "../doc/geom.js";
  import {nodeSvg} from "../doc/svgout.js";
  import {offsetAt} from "./textcaret.js";
  import {fontFor, layoutLine, anchorShift, letterSpacing} from "../doc/fonts.js";

  const MIN_ZOOM = Number.EPSILON;  // zoom must stay above 0: the view matrix is inverted to find world coordinates, and 0 has no inverse
  const MAX_ZOOM = Infinity;  // no upper bound
  const FIT_MARGIN = 0.9;  // fitting leaves a tenth of the view as air around the content, as PanZoom's own zoomToFit does
  const MINIMAP_SIZE = 168;  // longest side of the minimap, px
  const GRID_MIN_STEP_PX = 6;  // the grid is hidden when its cells would be smaller than this on screen: it would only be a haze
  const CHECK_CELL = 8;  // world units: one square of the transparency checkerboard shown on artboards with no background
  const SHADOW_DROP_PX = 4;  // screen px an artboard's shadow sits below it, whatever the zoom
  const MINIMAP_PREFIX = "mm-";  // gradient and clip ids in the minimap's copy of the artwork must not collide with the canvas's

  let stage = $state(), size = $state({w: 1, h: 1}), actions = null;
  let fitted = false, pendingFit = null;  // fitted: a fit has been applied with a real size; pendingFit: the rectangle asked for before there was one
  /** Query. True once the canvas has been laid out (it is 1 x 1 at mount). */
  const hasSize = () => size.w > 1 && size.h > 1;
  let panDrag = null, pointerActive = false;
  const doc = $derived(editor.doc);
  const vp = $derived(editor.view);
  const boards = $derived(allBoardsRect());
  const markupCache = new WeakMap();  // node → minimap markup (nodes are immutable, so identity is a safe key)

  /** Query. The minimap's markup for a node, cached per node object. */
  function miniMarkup(n) {
    if (!markupCache.has(n)) markupCache.set(n, nodeSvg(n, {prefix: MINIMAP_PREFIX}));
    return markupCache.get(n);
  }

  /** Query. A pointer event's position in world coordinates: [clientX, clientY] -> {x, y} (reads the stage's bounding box and the viewport). */
  const toWorld = e => { const r = stage.getBoundingClientRect(); return actions.screenToWorld(e.clientX - r.left, e.clientY - r.top); };
  /**
   * Query. The element under a pointer event (reads the DOM). While the stage holds pointer capture the event's target is the
   * stage itself (click and double-click are retargeted too), so the element is then found by position.
   */
  const targetOf = e => (e.target === stage ? document.elementFromPoint(e.clientX, e.clientY) : e.target);
  /** Query. The data-id of the node under a pointer event, or null. */
  const idFrom = e => targetOf(e).closest?.("[data-id]")?.getAttribute("data-id") ?? null;

  let linesCache = {key: null, ex: "", value: null}, anchorCache = {key: null, ex: "", value: null};

  /** Query (cached per gesture). Smart-guide lines: the boxes of the other objects in reach, and every artboard. */
  function snapLinesFor(exclude) {
    const key = editor.gestureBase ?? editor.doc, ex = exclude.join();
    if (linesCache.key !== key || linesCache.ex !== ex) {
      const skip = new Set(exclude);
      const boxes = selectableIds().filter(id => !skip.has(id)).map(id => worldBox(editor.index, id)).filter(b => !isEmptyBox(b));
      for (const a of editor.doc.artboards) boxes.push({x1: a.x, y1: a.y, x2: a.x + a.w, y2: a.y + a.h});
      linesCache = {key, ex, value: snapLines(boxes)};
    }
    return linesCache.value;
  }

  /** Query (cached per gesture). Anchor points that attract the pen and node dragging, in world coordinates. */
  function anchorsFor(exclude) {
    const key = editor.gestureBase ?? editor.doc, ex = exclude.join();
    if (anchorCache.key !== key || anchorCache.ex !== ex) {
      const skip = new Set(exclude), points = [];
      for (const id of selectableIds(true)) {
        if (skip.has(id)) continue;
        const n = editor.index.get(id).node, subs = editableSubpaths(n);
        if (!subs) continue;
        const W = mul(parentMatrix(editor.index, id), nodeMatrix(n));
        for (const sp of subs) for (const p of sp.pts) points.push(apply(W, p.x, p.y));
      }
      anchorCache = {key, ex, value: points};
    }
    return anchorCache.value;
  }

  /** Command. Zooms by `factor` about a world point, instantly. */
  function zoomAt(p, factor) {
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, editor.view.zoom * factor)), s = actions.worldToScreen(p.x, p.y);
    actions.setViewport({zoom, panX: s.x - p.x * zoom, panY: s.y - p.y * zoom});
  }

  const ctx = {
    world: toWorld,
    get zoom() { return editor.view.zoom; },
    hitId: idFrom,
    handle: e => targetOf(e).closest?.("[data-handle]")?.getAttribute("data-handle") ?? null,
    lines: snapLinesFor,
    anchorsFor,
    selectableIds,
    zoomAt,
    zoomToRect: m => actions.zoomToFit({x: m.x1, y: m.y1, w: m.x2 - m.x1, h: m.y2 - m.y1}),
  };

  /** Command. Remembers PanZoom's actions and adds an instant fit (animation makes screenshots and demo loads race). */
  function attach(node, given) {
    actions = given;
    editor.viewActions = {
      ...given,
      fitNow(rect) {
        if (!hasSize()) { pendingFit = rect; return; }  // the canvas has no size yet: the effect below fits the latest request once it has
        fitted = true;
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.min(size.w / rect.w, size.h / rect.h) * FIT_MARGIN));
        given.setViewport({zoom, panX: (size.w - rect.w * zoom) / 2 - rect.x * zoom, panY: (size.h - rect.h * zoom) / 2 - rect.y * zoom});
      },
      center(wx, wy) { given.setViewport({zoom: editor.view.zoom, panX: size.w / 2 - wx * editor.view.zoom, panY: size.h / 2 - wy * editor.view.zoom}); },
    };
    // The stage is a drawing surface, not a widget: its pointer handlers are attached here so the markup stays free of
    // handlers on a non-interactive element. Mouse-down and context menu are cancelled to keep text-edit focus and hide the browser menu.
    /** Command. Cancels the browser's default action for an event. */
    const noDefault = e => e.preventDefault();
    const listeners = {mousedown: noDefault, contextmenu: noDefault, pointerdown, pointermove, pointerup, pointercancel: pointerup, dblclick};
    for (const [type, handler] of Object.entries(listeners)) node.addEventListener(type, handler);
    return {destroy() { for (const [type, handler] of Object.entries(listeners)) node.removeEventListener(type, handler); }};
  }

  /** Command. Fits the artboards once, as soon as the canvas has a real size (it has none at mount). A fit asked for earlier (a demo opened, ?board=N) wins over the default. */
  $effect(() => {
    if (fitted || !hasSize() || !editor.viewActions) return;
    editor.viewActions.fitNow(pendingFit ?? allBoardsRect());
    pendingFit = null;
  });

  /** Command. Places the caret of the text being edited where the pointer clicked. */
  function placeCaret(e, id) {
    const n = editor.index.get(id).node;
    if (n.onPath) return;
    const p = toWorld(e), local = apply(invert(mul(parentMatrix(editor.index, id), nodeMatrix(n))), p.x, p.y);
    const font = fontFor(n), widthOf = s => layoutLine(font, s, n.size, letterSpacing(n)).width;
    const offset = offsetAt(n.text, local.x - n.x, local.y - n.y, n.size * n.leading, widthOf, w => anchorShift(n.align, w));
    editor.textArea?.setSelectionRange(offset, offset);
    editor.textArea?.focus();
    document.dispatchEvent(new Event("selectionchange"));
  }

  /** Command. Starts a gesture: finishes or retargets text editing, starts a pan (middle button or space), or calls the active tool's down handler. */
  function pointerdown(e) {
    if (e.button === 2) return;
    stage.focus({preventScroll: true});
    if (editor.editingText) {
      if (idFrom(e) === editor.editingText) { placeCaret(e, editor.editingText); e.preventDefault(); return; }
      finishTextEditing();
    }
    stage.setPointerCapture(e.pointerId);
    if (e.button === 1 || editor.ui.spacePan) {
      panDrag = {x: e.clientX, y: e.clientY, view: editor.view};
      editor.ui.cursor = "grabbing";
      e.preventDefault();
      return;
    }
    pointerActive = true;
    TOOL_HANDLERS[editor.tool].down(ctx, e);
  }

  /** Command. Tracks the pointer, pans if a pan drag is active, updates the hover highlight, and calls the active tool's move handler. */
  function pointermove(e) {
    editor.pointer = toWorld(e);
    if (panDrag) { actions.setViewport({zoom: panDrag.view.zoom, panX: panDrag.view.panX + e.clientX - panDrag.x, panY: panDrag.view.panY + e.clientY - panDrag.y}); return; }
    const tool = TOOL_HANDLERS[editor.tool];
    if (!pointerActive && (editor.tool === "select" || editor.tool === "direct")) {
      const hit = idFrom(e), over = ctx.handle(e);
      editor.ui.hover = !over && hit && editor.pickable(hit) ? (editor.tool === "select" ? editor.selectable(hit) : hit) : null;
    }
    tool.move?.(ctx, e);
  }

  /** Command. Ends a pan or a tool gesture and releases the pointer capture. */
  function pointerup(e) {
    if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
    if (panDrag) { panDrag = null; editor.ui.cursor = null; return; }
    if (!pointerActive) return;
    pointerActive = false;
    TOOL_HANDLERS[editor.tool].up?.(ctx, e);
  }

  /** Command. Passes a double click to the active tool, if it handles one. */
  function dblclick(e) { TOOL_HANDLERS[editor.tool].dblclick?.(ctx, e); }

  const cursor = $derived(editor.ui.cursor ?? (editor.ui.spacePan ? "grab" : TOOL_HANDLERS[editor.tool].cursor));
  const gridStep = $derived(editor.settings.gridSize * vp.zoom);
  const visible = $derived({x: -vp.panX / vp.zoom, y: -vp.panY / vp.zoom, w: size.w / vp.zoom, h: size.h / vp.zoom});
</script>

<div class="canvas theme-canvas" class:outline={editor.settings.outline} bind:clientWidth={size.w} bind:clientHeight={size.h}>
  <PanZoom minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} onviewport={v => { editor.view = v; }}>
    {#snippet children(_viewport, given)}
      <div class="stage" bind:this={stage} use:attach={given} style:cursor tabindex="-1" role="application" aria-label="Canvas"
        >
        <svg class="world">
          <defs>
            <clipPath id="boards-clip">{#each doc.artboards as board (board.id)}<rect x={board.x} y={board.y} width={board.w} height={board.h} />{/each}</clipPath>
            <pattern id="checker" width={2 * CHECK_CELL} height={2 * CHECK_CELL} patternUnits="userSpaceOnUse"><rect class="check-light" width={2 * CHECK_CELL} height={2 * CHECK_CELL} /><rect class="check-dark" width={CHECK_CELL} height={CHECK_CELL} /><rect class="check-dark" x={CHECK_CELL} y={CHECK_CELL} width={CHECK_CELL} height={CHECK_CELL} /></pattern>
          </defs>
          <g transform="matrix({vp.zoom} 0 0 {vp.zoom} {vp.panX} {vp.panY})">
            {#each doc.artboards as board (board.id)}
              <rect class="board-shadow" x={board.x} y={board.y + SHADOW_DROP_PX / vp.zoom} width={board.w} height={board.h} />
              <rect class="board" data-board={board.id} x={board.x} y={board.y} width={board.w} height={board.h} fill={board.background ?? "url(#checker)"} />
            {/each}
            <g clip-path={editor.settings.clipArtboards ? "url(#boards-clip)" : undefined}>
              {#each doc.layers as layer (layer.id)}
                {#if layer.visible !== false}
                  <g data-layer={layer.id}>{#each layer.children as node (node.id)}<NodeView {node} />{/each}</g>
                {/if}
              {/each}
            </g>
            {#each doc.artboards as board (board.id)}
              <rect class="board-frame" x={board.x} y={board.y} width={board.w} height={board.h} />
            {/each}
            {#if editor.settings.grid && gridStep >= GRID_MIN_STEP_PX}
              <g class="grid" style="--cell: {editor.settings.gridSize}px">
                <defs><pattern id="grid-cells" width={editor.settings.gridSize} height={editor.settings.gridSize} patternUnits="userSpaceOnUse"><path d="M{editor.settings.gridSize} 0H0V{editor.settings.gridSize}" fill="none" vector-effect="non-scaling-stroke" /></pattern></defs>
                <rect x={visible.x} y={visible.y} width={visible.w} height={visible.h} fill="url(#grid-cells)" />
              </g>
            {/if}
          </g>
        </svg>
        <Overlay {vp} />
        <TextEdit {vp} />
      </div>
    {/snippet}
  </PanZoom>

  {#if editor.settings.minimap}
    <div class="minimap-wrap">
      <MiniMap viewport={vp} containerWidth={size.w} containerHeight={size.h} worldBounds={boards} maxSize={MINIMAP_SIZE} onnavigate={(x, y) => editor.viewActions.center(x, y)}>
        {#snippet children()}
          {#each doc.artboards as board (board.id)}<rect x={board.x} y={board.y} width={board.w} height={board.h} fill={board.background ?? "#fff"} />{/each}
          {#each doc.layers as layer (layer.id)}{#if layer.visible !== false}<g>{#each layer.children as node (node.id)}<g>{@html miniMarkup(node)}</g>{/each}</g>{/if}{/each}
        {/snippet}
      </MiniMap>
    </div>
  {/if}
</div>

<style>
  .canvas { position: relative; width: var(--full); height: var(--full); background: var(--canvas); overflow: hidden; }
  .stage { position: absolute; inset: var(--zero); outline: none; touch-action: none; user-select: none; }
  .world { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); }
  .board-shadow { fill: var(--artboard-shadow); }
  .check-light { fill: var(--checker-light); }
  .check-dark { fill: var(--checker-dark); }
  .board-frame { fill: none; stroke: var(--strong-line); stroke-width: var(--line-width); vector-effect: non-scaling-stroke; pointer-events: none; }
  .grid { pointer-events: none; }
  .grid :global(path) { stroke: var(--grid-line); stroke-width: var(--line-width); }
  .minimap-wrap { position: absolute; right: var(--space-large); bottom: var(--space-large); border: var(--line-width) solid var(--strong-line); line-height: 0; --minimap-bg: var(--panel); --minimap-world-fill: transparent; --minimap-world-stroke: var(--line); --minimap-viewport-fill: color-mix(in srgb, var(--accent) 14%, transparent); --minimap-viewport-stroke: var(--accent); }
  /* Outline mode: every object drawn as a thin line, to see structure. The markup comes from {@html}, so these must be global. */
  .outline :global(.stage [data-id]:is(path, text, tspan)) { fill: none !important; stroke: var(--text) !important; stroke-width: var(--line-width) !important; stroke-dasharray: none !important; vector-effect: non-scaling-stroke; filter: none !important; opacity: 1 !important; marker-start: none !important; marker-end: none !important; }
</style>
