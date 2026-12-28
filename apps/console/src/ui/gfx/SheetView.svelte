<!--
  SheetView: the whole 128x128 sprite sheet, zoomed by the largest whole factor that fits its pane, with the tile grid,
  the selected tiles, the hovered tile, and drag gestures. Used by the sprite editor (select tiles; drag the selection to
  move or swap tiles) and the map editor's tile picker (pick one tile or a block as the brush).
-->
<script>
  import {onMount} from "svelte";
  import {app, getCart} from "../../state.svelte.js";
  import {SHEET_W, SHEET_H, TILE, SHEET_TILES_X} from "../../machine/spec.js";
  import {sheetCanvas, fitCanvas, strokeGrid, strokeBox, themeColours, onThemeChange} from "./render.js";
  import {boxOf, inBox} from "./grid.js";

  const SHEET_TILES_Y = SHEET_H / TILE;
  const MOVE_DASH = [4, 3];  // CSS px dash of a move's drop outline: reads as "not placed yet"

  let {
    selection = null,  // {x, y, w, h} in tiles, or null
    grid = true,
    label = "Sprite sheet",
    onpick = undefined,  // (box in tiles, done: boolean) while dragging out a selection
    onmove = undefined,  // (from box, to {x, y} in tiles, copy: boolean): a drag that started inside the selection; null = not movable
    onhover = undefined,  // ({tile, x, y, colour} | null) as the pointer moves
  } = $props();

  let area = $state(), canvas = $state();
  let areaW = $state(0), areaH = $state(0);
  let hover = $state(null);  // {tx, ty}
  let drag = $state(null);  // {kind: "pick"|"move", x0, y0, x1, y1, copy}
  let colours = $state(themeColours());
  let sheet = null;

  const zoom = $derived(Math.max(1, Math.floor(Math.min(areaW / SHEET_W, areaH / SHEET_H))));

  onMount(() => onThemeChange(() => { colours = themeColours(); }));

  $effect(() => {  // redraw on any sheet edit, resize, hover, drag, selection or theme change
    void app.rev.gfx; void app.cartRev;
    sheet = sheetCanvas(getCart().gfx, sheet ?? undefined);
    draw(zoom, selection, hover, drag, grid, colours);
  });

  /** Command. Paints the sheet, its grid and the selection marks. */
  function draw(z, sel, hov, dragging, showGrid, theme) {
    if (!canvas) return;
    const width = SHEET_W * z, height = SHEET_H * z;
    const {context, ratio} = fitCanvas(canvas, width, height);
    context.clearRect(0, 0, width, height);
    context.drawImage(sheet, 0, 0, width, height);
    const step = TILE * z, lines = count => Array.from({length: count - 1}, (_, i) => (i + 1) * step);
    if (showGrid) strokeGrid(context, ratio, lines(SHEET_TILES_X), lines(SHEET_TILES_Y), {x0: 0, y0: 0, x1: width, y1: height}, theme.artGrid);
    const box = tiles => ({x: tiles.x * step, y: tiles.y * step, w: tiles.w * step, h: tiles.h * step});
    if (hov) strokeBox(context, ratio, box({x: hov.tx, y: hov.ty, w: 1, h: 1}), theme.text);
    if (sel) {
      strokeBox(context, ratio, box(sel), theme.accent);
      strokeBox(context, ratio, {...box(sel), x: box(sel).x + 1 / ratio, y: box(sel).y + 1 / ratio, w: box(sel).w - 2 / ratio, h: box(sel).h - 2 / ratio}, theme.background);  // a dark-light pair reads on any art
    }
    if (dragging?.kind === "move" && sel) strokeBox(context, ratio, box({...sel, x: sel.x + dragging.x1 - dragging.x0, y: sel.y + dragging.y1 - dragging.y0}), theme.accent, MOVE_DASH);
  }

  /** Query. The tile cell under a pointer event, clamped to the sheet. */
  function cellAt(event) {
    const rect = canvas.getBoundingClientRect(), step = TILE * zoom;
    const clampTo = (value, count) => Math.max(0, Math.min(count - 1, value));
    return {tx: clampTo(Math.floor((event.clientX - rect.left) / step), SHEET_TILES_X), ty: clampTo(Math.floor((event.clientY - rect.top) / step), SHEET_TILES_Y), px: Math.floor((event.clientX - rect.left) / zoom), py: Math.floor((event.clientY - rect.top) / zoom)};
  }

  /** Command. Reports the hovered tile and pixel. */
  function report(event) {
    const {tx, ty, px, py} = cellAt(event);
    const inside = px >= 0 && py >= 0 && px < SHEET_W && py < SHEET_H;
    hover = inside ? {tx, ty} : null;
    onhover?.(inside ? {tile: ty * SHEET_TILES_X + tx, x: px, y: py, colour: getCart().gfx[py * SHEET_W + px]} : null);
  }

  /** Command. Starts a pick (outside the selection) or a move (inside it, when movable). */
  function pointerDown(event) {
    if (event.button !== 0) return;
    canvas.focus();
    canvas.setPointerCapture(event.pointerId);
    const {tx, ty} = cellAt(event);
    const kind = onmove && inBox(selection, tx, ty) ? "move" : "pick";
    drag = {kind, x0: tx, y0: ty, x1: tx, y1: ty, copy: event.ctrlKey || event.metaKey};
    if (kind === "pick") onpick?.(boxOf(tx, ty, tx, ty), false);
  }

  /** Command. Reports the hover and extends the pick or move. */
  function pointerMove(event) {
    report(event);
    if (!drag) return;
    const {tx, ty} = cellAt(event);
    if (tx === drag.x1 && ty === drag.y1) return;
    drag = {...drag, x1: tx, y1: ty};
    if (drag.kind === "pick") onpick?.(boxOf(drag.x0, drag.y0, tx, ty), false);
  }

  /** Command. Ends the pick (reports the final box) or the move (reports where the block goes; Ctrl copies). */
  function pointerUp(event) {
    if (!drag) return;
    const done = drag;
    drag = null;
    if (done.kind === "pick") onpick?.(boxOf(done.x0, done.y0, done.x1, done.y1), true);
    else if (done.x1 !== done.x0 || done.y1 !== done.y0) onmove?.(selection, {x: selection.x + done.x1 - done.x0, y: selection.y + done.y1 - done.y0}, done.copy || event.ctrlKey || event.metaKey);
  }
</script>

<div class="sheet-area" bind:this={area} bind:clientWidth={areaW} bind:clientHeight={areaH}>
  <canvas bind:this={canvas} class={["sheet", {movable: Boolean(onmove)}]} tabindex="-1" aria-label={label}
    style:width="{SHEET_W * zoom}px" style:height="{SHEET_H * zoom}px" style:left="{Math.max(0, Math.floor((areaW - SHEET_W * zoom) / 2))}px" style:top="{Math.max(0, Math.floor((areaH - SHEET_H * zoom) / 2))}px"
    onpointerdown={pointerDown} onpointermove={pointerMove} onpointerup={pointerUp} onpointercancel={() => { drag = null; }}
    onpointerleave={() => { if (!drag) { hover = null; onhover?.(null); } }}></canvas>
</div>

<style>
  /* Grid lines drawn over game art. The art keeps the game's colours in every theme, so its grid does too: a half-grey
     that shows on dark and light pixels alike (the theme's line colour vanishes on dark art in dark mode and glares on
     it in light mode). The pixel and tile grids of the sprite editor and the map's cell grid use these. */
  :global(:root) { --art-grid: rgb(128 128 128 / 30%); --art-grid-strong: rgb(128 128 128 / 65%); }
  .sheet-area { position: absolute; inset: var(--zero); overflow: auto; background: var(--canvas); }
  .sheet { position: absolute; display: block; image-rendering: pixelated; cursor: crosshair; touch-action: none; outline: none; }
</style>
