<!--
  MapEditor: the 128x64-cell map (1024x512 px) on a pan/zoom canvas with a minimap, a tile picker (the sprite sheet: click
  a tile, or drag a block, to make the brush), tools (stamp, rectangle, fill, eyedropper, eraser, select), and toggles
  (grid, screen guide, flag highlight). The map is drawn once into an offscreen canvas; an edit redraws only the cells
  that changed. Every gesture that changes cells is one undo step in the "map" domain. A lifted selection floats (its
  source cells are already empty in the cart) until it is placed: by Enter, another tool, focus leaving the editor
  (Save, Run, another tab) or a save / run shortcut, so the cart always holds what the canvas shows.
-->
<script>
  import {onMount, untrack} from "svelte";
  import SplitPane from "../../aviary/svelte/SplitPane.svelte";
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import PanZoom from "../../lib/PanZoom.svelte";
  import MiniMap from "../../lib/MiniMap.svelte";
  import SheetView from "../gfx/SheetView.svelte";
  import {app, getCart, touch} from "../../state.svelte.js";
  import {checkpoint} from "../../history.js";
  import {isTyping} from "../../runner.svelte.js";
  import {listen} from "../gfx/listen.js";
  import {MAP_W, MAP_H, TILE, SHEET_TILES_X, TILE_COUNT, SCREEN_W, SCREEN_H, PALETTE} from "../../machine/spec.js";
  import {mapPrefs as prefs} from "../gfx/prefs.svelte.js";
  import {sheetCanvas, tileOrigin, fitCanvas, strokeGrid, strokeBox, themeColours, onThemeChange} from "../gfx/render.js";
  import {linePoints, boxOf, inBox, constrainEnd, floodArea, readBlock, writeBlock, patternAt} from "../gfx/grid.js";

  const TOOLS = [
    {id: "pencil", label: "Stamp", key: "B", icon: "mdi:pencil"},
    {id: "rect", label: "Rectangle fill", key: "R", icon: "mdi:rectangle"},
    {id: "fill", label: "Fill", key: "F", icon: "mdi:format-color-fill"},
    {id: "pick", label: "Eyedropper", key: "I", icon: "mdi:eyedropper"},
    {id: "erase", label: "Eraser", key: "E", icon: "mdi:eraser"},
    {id: "select", label: "Select", key: "S", icon: "mdi:select"},
  ];
  const WORLD = {x: 0, y: 0, w: MAP_W * TILE, h: MAP_H * TILE};
  const SETTLE_KEYS = ["s", "r", "enter", "."];  // Ctrl+ these save or run the cart (the shell's shortcuts): a lifted block must be in the cart first
  const SCREEN_CELLS_X = SCREEN_W / TILE, SCREEN_CELLS_Y = SCREEN_H / TILE;  // one screen: 20 x 15 cells
  const GRID_MIN_CELL = 4;  // CSS px per cell below which the cell grid would cover the map: it hides
  const FLAG_FILL_ALPHA = 0.45;  // a highlighted cell: its tile still shows through the tint
  const PREVIEW_ALPHA = 0.6;  // the brush under the pointer: a ghost of what a click places
  const MARQUEE_DASH = [4, 4];  // CSS px: a selection's dashed outline
  const ZOOM_STEP = 2;  // + and - keys double or halve the zoom
  const MINIMAP_SQUARES = 6;  // the minimap is six squares wide (the 2:1 map then fits three squares tall)
  const FLAG_ITEMS = [{value: -1, label: "No flag"}, ...Array.from({length: 8}, (_, bit) => ({value: bit, label: `Flag ${bit}`}))];
  const EMPTY_FILL = `rgb(${PALETTE[0].rgb.join(",")})`;  // an empty cell shows colour 0, as cls() does

  let viewW = $state(0), viewH = $state(0);
  let canvas = $state(), miniCanvas = $state();
  let vp = $state(prefs.viewport ?? {zoom: 1, panX: 0, panY: 0});
  let actions = $state.raw(null);
  let placed = false;  // the first viewport is set once the view has a size
  let colours = $state(themeColours());
  let hoverCell = $state(null);  // {x, y}
  let gesture = $state(null);
  let selection = $state(null);  // {x, y, w, h} in cells
  let floating = $state(null);  // {x, y, w, h, data, pasted}
  let pickerHover = $state(null);
  let unit = $state(0);  // the square unit in CSS px (for the minimap's size)
  let ownRev = -1;

  // Offscreen state: the sheet, the drawn map, and what the drawn map shows (to redraw changed cells only).
  let sheet = null;
  const mapCanvas = Object.assign(document.createElement("canvas"), {width: WORLD.w, height: WORLD.h});
  const drawn = new Int16Array(MAP_W * MAP_H).fill(-1);  // tile drawn in each cell; -1 = not drawn yet
  let drawnGfxRev = -1, drawnCart = -1;
  let miniDrawn = null;  // the minimap canvas last painted

  const brushTile = $derived(prefs.brush.data[0]);
  const pickerSelection = $derived(prefs.brush.sheet ?? null);
  const step = $derived(unit - 1);
  const wholeMapVisible = $derived(vp.panX >= 0 && vp.panY >= 0 && vp.panX + WORLD.w * vp.zoom <= viewW && vp.panY + WORLD.h * vp.zoom <= viewH);  // then the minimap would only repeat the view

  onMount(() => {
    const probe = Object.assign(document.createElement("div"), {style: "position:absolute;visibility:hidden;width:var(--toolbar-height)"});
    document.body.append(probe);
    unit = probe.getBoundingClientRect().width;
    probe.remove();
    const stopTheme = onThemeChange(() => { colours = themeColours(); });
    return () => { stopTheme(); commit(); };  // leaving the tab places a lifted block: its source cells are already empty in the cart
  });

  $effect(() => {  // the brush follows a sprite chosen elsewhere (the sprite editor, [ and ])
    const sprite = app.selectedSprite;
    untrack(() => { if (prefs.brush.sprite !== sprite) setBrushTile(sprite); });
  });
  $effect(() => {  // someone else changed the map (undo, redo, a new cart): a lifted selection no longer matches it
    const rev = app.rev.map; void app.cartRev;
    untrack(() => { if (rev !== ownRev && floating && !floating.pasted) floating = null; });
  });
  $effect(() => { void app.cartRev; untrack(() => { selection = null; floating = null; if (placed) fit(); }); });  // a new cart starts unselected and whole

  $effect(() => {  // once the view has a size: the last viewport, or the whole map
    if (placed || !viewW || !viewH || !actions) return;
    placed = true;
    untrack(() => { if (prefs.viewport) actions.setViewport(prefs.viewport); else fit(); });
  });

  $effect(() => {  // redraw whatever shows
    void app.rev.map; void app.rev.gfx; void app.cartRev;
    render(vp, viewW, viewH, colours, hoverCell, gesture, selection, floating, prefs.grid, prefs.screens, prefs.flag, prefs.tool, prefs.brush);
  });

  /** Command. Marks the map changed by this editor. */
  function changed() { touch("map"); ownRev = app.rev.map; }

  /** Command. Brings the offscreen map up to date: everything after a sheet change, else only cells whose tile changed. */
  function syncMap() {
    const cart = getCart(), full = drawnGfxRev !== app.rev.gfx || drawnCart !== app.cartRev;
    if (full) { sheet = sheetCanvas(cart.gfx, sheet ?? undefined); drawn.fill(-1); drawnGfxRev = app.rev.gfx; drawnCart = app.cartRev; }
    const context = mapCanvas.getContext("2d");
    let any = false;
    for (let i = 0; i < cart.map.length; i++) {
      const tile = cart.map[i];
      if (drawn[i] === tile) continue;
      const x = (i % MAP_W) * TILE, y = Math.floor(i / MAP_W) * TILE;
      context.clearRect(x, y, TILE, TILE);
      if (tile) { const [sx, sy] = tileOrigin(tile); context.drawImage(sheet, sx, sy, TILE, TILE, x, y, TILE, TILE); }
      drawn[i] = tile;
      any = true;
    }
    if (miniCanvas && (any || miniCanvas !== miniDrawn)) {  // the minimap mirrors the map, scaled down smoothly (again when it is shown anew)
      miniDrawn = miniCanvas;
      const mini = miniCanvas.getContext("2d");
      mini.imageSmoothingEnabled = true;
      mini.fillStyle = EMPTY_FILL;
      mini.fillRect(0, 0, miniCanvas.width, miniCanvas.height);
      mini.drawImage(mapCanvas, 0, 0, miniCanvas.width, miniCanvas.height);
    }
  }

  /** Pure function. The cells of a box as screen rect, for a viewport. @example cellRect({x: 1, y: 0, w: 2, h: 1}, {zoom: 1, panX: 0, panY: 0}) // {x: 8, y: 0, w: 16, h: 8} */
  function cellRect(box, view) {
    const size = TILE * view.zoom;
    return {x: view.panX + box.x * size, y: view.panY + box.y * size, w: box.w * size, h: box.h * size};
  }

  /** Command. Draws the visible map, then the grid, screen guide, flag highlight, selection and brush preview. */
  function render(view, width, height, theme, hover, act, sel, float, grid, screens, flag, tool, brush) {
    if (!canvas || !width || !height) return;
    syncMap();
    const {context, ratio} = fitCanvas(canvas, width, height);
    const size = TILE * view.zoom, world = cellRect({x: 0, y: 0, w: MAP_W, h: MAP_H}, view);
    context.fillStyle = theme.canvas;
    context.fillRect(0, 0, width, height);
    context.fillStyle = EMPTY_FILL;
    context.fillRect(world.x, world.y, world.w, world.h);
    context.imageSmoothingEnabled = view.zoom < 1;  // below 1:1 a smooth reduction reads better than dropped pixels
    context.drawImage(mapCanvas, world.x, world.y, world.w, world.h);
    context.imageSmoothingEnabled = false;
    const cart = getCart();
    const first = {x: Math.max(0, Math.floor(-view.panX / size)), y: Math.max(0, Math.floor(-view.panY / size))};
    const last = {x: Math.min(MAP_W, Math.ceil((width - view.panX) / size)), y: Math.min(MAP_H, Math.ceil((height - view.panY) / size))};
    if (act?.kind === "rect") drawCells(context, view, rectPreview(act), PREVIEW_ALPHA);
    if (float) drawCells(context, view, float, 1);
    if (flag >= 0) {
      context.globalAlpha = FLAG_FILL_ALPHA;
      context.fillStyle = theme.accent;
      for (let y = first.y; y < last.y; y++) for (let x = first.x; x < last.x; x++) {
        const tile = cart.map[y * MAP_W + x];
        if (tile && cart.flags[tile] & (1 << flag)) context.fillRect(view.panX + x * size, view.panY + y * size, size, size);
      }
      context.globalAlpha = 1;
    }
    const span = {x0: Math.max(0, world.x), y0: Math.max(0, world.y), x1: Math.min(width, world.x + world.w), y1: Math.min(height, world.y + world.h)};
    const range = (from, to, every, origin) => Array.from({length: Math.max(0, to - from + 1)}, (_, i) => from + i).filter(i => i % every === 0).map(i => origin + i * size);
    if (grid && size >= GRID_MIN_CELL) {
      strokeGrid(context, ratio, range(first.x, last.x, 1, view.panX), range(first.y, last.y, 1, view.panY), span, theme.artGridStrong);
    }
    strokeBox(context, ratio, {x: world.x - 1, y: world.y - 1, w: world.w + 2, h: world.h + 2}, theme.strong);  // the map's edge, just outside its cells
    if (screens) strokeGrid(context, ratio, range(first.x, last.x, SCREEN_CELLS_X, view.panX), range(first.y, last.y, SCREEN_CELLS_Y, view.panY), span, theme.accent);
    const marked = float ?? sel;
    if (marked) { strokeBox(context, ratio, cellRect(marked, view), theme.background); strokeBox(context, ratio, cellRect(marked, view), theme.accent, MARQUEE_DASH); }
    if (act?.kind === "pick" || act?.kind === "marquee") strokeBox(context, ratio, cellRect(boxOf(act.x0, act.y0, act.x1, act.y1), view), theme.text, MARQUEE_DASH);
    if (hover && !act && tool !== "select" && tool !== "pick") {
      const box = tool === "pencil" ? {...hover, w: brush.w, h: brush.h} : {...hover, w: 1, h: 1};
      if (tool === "pencil") drawCells(context, view, {...box, data: brush.data}, PREVIEW_ALPHA);
      strokeBox(context, ratio, cellRect(box, view), theme.text);
    } else if (hover && !act) strokeBox(context, ratio, cellRect({...hover, w: 1, h: 1}, view), theme.text);
  }

  /** Command. Draws a block of tiles over the map at a cell position (tile 0 shows colour 0). */
  function drawCells(context, view, block, alpha) {
    const size = TILE * view.zoom;
    context.globalAlpha = alpha;
    for (let j = 0; j < block.h; j++) for (let i = 0; i < block.w; i++) {
      const tile = block.data[j * block.w + i], x = view.panX + (block.x + i) * size, y = view.panY + (block.y + j) * size;
      context.fillStyle = EMPTY_FILL;
      context.fillRect(x, y, size, size);
      if (tile) { const [sx, sy] = tileOrigin(tile); context.drawImage(sheet, sx, sy, TILE, TILE, x, y, size, size); }
    }
    context.globalAlpha = 1;
  }

  /** Query. The rectangle a rect-fill gesture places: the brush repeated over the box. */
  function rectPreview(act) {
    const [ex, ey] = act.constrain ? constrainEnd(act.x0, act.y0, act.x1, act.y1, "box") : [act.x1, act.y1];
    const box = boxOf(act.x0, act.y0, ex, ey), data = new Uint8Array(box.w * box.h);
    for (let j = 0; j < box.h; j++) for (let i = 0; i < box.w; i++) data[j * box.w + i] = act.erase ? 0 : patternAt(prefs.brush, box.x + i, box.y + j, act.x0, act.y0);
    return {...box, data};
  }

  /** Query. The map cell under a pointer event (may lie outside the map). */
  function cellAt(event) {
    const rect = canvas.getBoundingClientRect(), size = TILE * vp.zoom;
    return {x: Math.floor((event.clientX - rect.left - vp.panX) / size), y: Math.floor((event.clientY - rect.top - vp.panY) / size)};
  }

  /** Pure function. Is a cell on the map? @example onMap({x: 127, y: 63}) // true */
  const onMap = cell => cell.x >= 0 && cell.y >= 0 && cell.x < MAP_W && cell.y < MAP_H;

  /** Command. Stamps a block (tile 0 included) with its corner at a cell. */
  function stamp(block, x, y) {
    writeBlock(getCart().map, MAP_W, MAP_H, {x, y, w: block.w, h: block.h}, block.data);
  }

  /**
   * Command. Stamps the brush (or tile 0, erasing) along a stroke from its last cell to `cell`, on the brush's own grid from
   * the stroke's start. The stroke's undo step is made just before its first stamp that touches the map, so a click or drag
   * outside the map (the empty bands around it) changes nothing and leaves no undo step.
   */
  function strokeTo(cell) {
    const {x0, y0, last, erase} = gesture, block = erase ? {w: 1, h: 1, data: Uint8Array.of(0)} : prefs.brush;
    const seen = new Set(), stamps = [];
    for (const [x, y] of linePoints(last.x, last.y, cell.x, cell.y)) {
      const sx = x0 + Math.floor((x - x0) / block.w) * block.w, sy = y0 + Math.floor((y - y0) / block.h) * block.h;
      if (seen.has(`${sx},${sy}`)) continue;
      seen.add(`${sx},${sy}`);
      stamps.push([sx, sy]);
    }
    const onMapStamps = stamps.filter(([x, y]) => clipToMap({x, y, w: block.w, h: block.h}));
    if (onMapStamps.length && !gesture.began) checkpoint("map", erase ? "erase" : "stamp");
    for (const [x, y] of onMapStamps) stamp(block, x, y);
    if (onMapStamps.length) changed();
    gesture = {...gesture, last: cell, began: gesture.began || onMapStamps.length > 0};
  }

  /** Command. Places the floating block where it is and keeps it selected. */
  function commit() {
    if (!floating) return;
    if (floating.pasted) checkpoint("map", "paste");
    stamp(floating, floating.x, floating.y);
    changed();
    selection = clipToMap(floating);
    floating = null;
  }

  /** Pure function. A box cut to the map, or null. @example clipToMap({x: -1, y: 0, w: 3, h: 1}) // {x: 0, y: 0, w: 2, h: 1} */
  function clipToMap(box) {
    const x = Math.max(0, box.x), y = Math.max(0, box.y), right = Math.min(MAP_W, box.x + box.w), bottom = Math.min(MAP_H, box.y + box.h);
    return right > x && bottom > y ? {x, y, w: right - x, h: bottom - y} : null;
  }

  /** Command. Lifts the selected cells into a floating block (one undo step), leaving empty cells. */
  function lift() {
    if (floating || !selection) return;
    checkpoint("map", "move cells");
    const map = getCart().map;
    floating = {...selection, data: readBlock(map, MAP_W, MAP_H, selection), pasted: false};
    writeBlock(map, MAP_W, MAP_H, selection, new Uint8Array(selection.w * selection.h));
    changed();
  }

  /** Command. Empties the selected cells (or drops a floating block). */
  function clearSelection() {
    if (floating) { const wasLifted = !floating.pasted; floating = null; if (wasLifted) selection = null; return; }
    if (!selection) return;
    checkpoint("map", "clear");
    writeBlock(getCart().map, MAP_W, MAP_H, selection, new Uint8Array(selection.w * selection.h));
    changed();
  }

  /** Command. Copies the floating block or the selection. */
  function copy() {
    const box = floating ?? selection;
    if (!box) return;
    prefs.clipboard = {w: box.w, h: box.h, data: floating ? floating.data.slice() : readBlock(getCart().map, MAP_W, MAP_H, box)};
  }

  /** Command. Pastes the clipboard as a floating block at the hovered cell (or the selection's corner, or the view's centre). */
  function paste() {
    if (!prefs.clipboard) return;
    commit();
    const centre = {x: Math.floor((viewW / 2 - vp.panX) / (TILE * vp.zoom)), y: Math.floor((viewH / 2 - vp.panY) / (TILE * vp.zoom))};
    const at = hoverCell ?? selection ?? centre;
    floating = {x: at.x, y: at.y, ...prefs.clipboard, data: prefs.clipboard.data.slice(), pasted: true};
    prefs.tool = "select";
  }

  /** Command. Sets the brush to one tile. */
  function setBrushTile(tile) {
    prefs.brush = {w: 1, h: 1, data: Uint8Array.of(tile), sheet: {x: tile % SHEET_TILES_X, y: Math.floor(tile / SHEET_TILES_X), w: 1, h: 1}, sprite: tile};
  }

  /** Command. Sets the brush to a block of sheet tiles (the picker). */
  function pickFromSheet(box) {
    const data = new Uint8Array(box.w * box.h);
    for (let j = 0; j < box.h; j++) for (let i = 0; i < box.w; i++) data[j * box.w + i] = (box.y + j) * SHEET_TILES_X + box.x + i;
    prefs.brush = {w: box.w, h: box.h, data, sheet: box, sprite: data[0]};
    app.selectedSprite = data[0];
    if (prefs.tool !== "rect" && prefs.tool !== "fill") prefs.tool = "pencil";
  }

  /** Command. Sets the brush to a block of map cells (eyedropper drag). */
  function pickFromMap(box) {
    const clipped = clipToMap(box);
    if (!clipped) return;
    const data = readBlock(getCart().map, MAP_W, MAP_H, clipped);
    if (data.length === 1) { setBrushTile(data[0]); app.selectedSprite = data[0]; return; }
    prefs.brush = {w: clipped.w, h: clipped.h, data, sheet: null, sprite: app.selectedSprite};
  }

  /** Command. Starts a gesture with the current tool; the right button erases with the stamp, rectangle and fill tools. */
  function pointerDown(event) {
    if (event.button !== 0 && event.button !== 2) return;
    canvas.focus();
    canvas.setPointerCapture(event.pointerId);
    const cell = cellAt(event), tool = prefs.tool, erase = tool === "erase" || event.button === 2;
    if (tool !== "select") { commit(); selection = null; }
    if (tool === "pencil" || tool === "erase") {
      gesture = {kind: "stroke", x0: cell.x, y0: cell.y, last: cell, erase, began: false};
      strokeTo(cell);
    } else if (tool === "rect") gesture = {kind: "rect", x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y, erase, constrain: event.shiftKey};
    else if (tool === "fill") {
      if (!onMap(cell)) return;
      checkpoint("map", "fill");
      const map = getCart().map, mask = floodArea(map, MAP_W, MAP_H, cell.x, cell.y);
      for (let i = 0; i < mask.length; i++) if (mask[i]) map[i] = erase ? 0 : patternAt(prefs.brush, i % MAP_W, Math.floor(i / MAP_W), cell.x, cell.y);
      changed();
    } else if (tool === "pick") gesture = {kind: "pick", x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y};
    else if (tool === "select") {
      if (inBox(floating, cell.x, cell.y) || (!floating && inBox(selection, cell.x, cell.y))) {
        lift();
        gesture = {kind: "move", dx: cell.x - floating.x, dy: cell.y - floating.y};
      } else {
        commit();
        selection = null;
        gesture = {kind: "marquee", x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y};
      }
    }
  }

  /** Command. Updates the hovered cell and the gesture in progress. */
  function pointerMove(event) {
    const cell = cellAt(event);
    hoverCell = onMap(cell) ? cell : null;
    if (!gesture) return;
    if (gesture.kind === "stroke") { if (cell.x !== gesture.last.x || cell.y !== gesture.last.y) strokeTo(cell); }
    else if (gesture.kind === "rect") gesture = {...gesture, x1: cell.x, y1: cell.y, constrain: event.shiftKey};
    else if (gesture.kind === "pick" || gesture.kind === "marquee") gesture = {...gesture, x1: cell.x, y1: cell.y};
    else if (gesture.kind === "move") floating = {...floating, x: cell.x - gesture.dx, y: cell.y - gesture.dy};
  }

  /** Command. Ends the gesture: places a rectangle, picks a brush block, or sets the selection. */
  function pointerUp() {
    if (!gesture) return;
    const done = gesture;
    gesture = null;
    if (done.kind === "rect") {
      const block = rectPreview(done);
      if (!clipToMap(block)) return;  // wholly outside the map: nothing to place, no undo step
      checkpoint("map", "rectangle");
      stamp(block, block.x, block.y);
      changed();
    } else if (done.kind === "pick") pickFromMap(boxOf(done.x0, done.y0, done.x1, done.y1));
    else if (done.kind === "marquee") {
      const clicked = done.x0 === done.x1 && done.y0 === done.y1;  // a click without a drag clears the selection
      selection = clicked ? null : clipToMap(boxOf(done.x0, done.y0, done.x1, done.y1));
    }
  }

  /** Command. Zooms the map to fit its view. */
  function fit() { actions?.zoomToFit(WORLD); }

  /** Command. Zooms by a factor about the view's centre. */
  function zoomBy(factor) { actions?.zoomTo(vp.zoom * factor); }

  /** Command. Steps the brush to the previous or next sprite. */
  function stepBrush(delta) {
    const tile = (((brushTile + delta) % TILE_COUNT) + TILE_COUNT) % TILE_COUNT;
    setBrushTile(tile);
    app.selectedSprite = tile;
  }

  /** Command. The editor's keys (focus in the editor, not in a text field). Handled keys stop here, so a running game does not see them. */
  function keydown(event) {
    if (isTyping(event.target) || event.altKey) return;
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    const run = action => { event.preventDefault(); event.stopPropagation(); action(); };
    if (mod) {
      if (SETTLE_KEYS.includes(key)) commit();  // not stopped: the shell's shortcut goes on
      else if (key === "c") run(copy);
      else if (key === "x") run(() => { copy(); clearSelection(); });
      else if (key === "v") run(paste);
      return;
    }
    const tool = TOOLS.find(entry => entry.key.toLowerCase() === key && !event.shiftKey);
    if (tool) run(() => { if (tool.id !== "select") { commit(); selection = null; } prefs.tool = tool.id; });
    else if (key === "g" && event.shiftKey) run(() => { prefs.screens = !prefs.screens; });
    else if (key === "g") run(() => { prefs.grid = !prefs.grid; });
    else if (key === "z") run(fit);
    else if (key === "+" || key === "=") run(() => zoomBy(ZOOM_STEP));
    else if (key === "-" || key === "_") run(() => zoomBy(1 / ZOOM_STEP));
    else if (key === "[" || key === "]") run(() => stepBrush(key === "]" ? 1 : -1));
    else if (key === "delete" || key === "backspace") run(clearSelection);
    else if (key === "enter" || key === "escape") run(() => { commit(); selection = null; });
  }

  /** Command. Focus leaving the editor (the Save or Run button, another tab) places a lifted block: the cart must hold what the canvas shows. */
  function focusout(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) commit();
  }

  /** Pure function. Three-digit tile number. @example pad3(7) // "007" */
  const pad3 = value => String(value).padStart(3, "0");
  const hoverTile = $derived(hoverCell ? (void app.rev.map, getCart().map[hoverCell.y * MAP_W + hoverCell.x]) : null);
</script>

<section class="editor map-editor" {@attach listen({keydown, focusout})} aria-label="Map editor">
  <div class="theme-toolbar" aria-label="Map tools">
    {#each TOOLS as tool}
      <button class={["icon-button theme-control", {active: prefs.tool === tool.id}]} type="button" aria-pressed={prefs.tool === tool.id} aria-label="{tool.label} ({tool.key})"
        onclick={() => { if (tool.id !== "select") { commit(); selection = null; } prefs.tool = tool.id; }}><iconify-icon icon={tool.icon}></iconify-icon></button>
    {/each}
    <div class="bar-fill"></div>
    <button class={["icon-button theme-control", {active: prefs.grid}]} type="button" aria-pressed={prefs.grid} aria-label="Grid (G)" onclick={() => { prefs.grid = !prefs.grid; }}><iconify-icon icon="mdi:grid"></iconify-icon></button>
    <button class={["icon-button theme-control", {active: prefs.screens}]} type="button" aria-pressed={prefs.screens} aria-label="Screen guide (Shift+G)" onclick={() => { prefs.screens = !prefs.screens; }}><iconify-icon icon="mdi:monitor"></iconify-icon></button>
    <div class="bar-slot sq-3" title="Flag highlight"><Dropdown items={FLAG_ITEMS} bind:value={prefs.flag} ariaLabel="Highlight flag" /></div>
    <button class="icon-button theme-control" type="button" aria-label="Zoom to fit (Z)" onclick={fit}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
  </div>
  <div class="body">
    <SplitPane orientation="horizontal" splits={[0.68]}>
      {#snippet children(pane)}
        {#if pane === 0}
          <div class="pane map-pane" bind:clientWidth={viewW} bind:clientHeight={viewH}>
            <!-- zoom has no bounds but above 0 (zoom 0 has no inverse); PanZoom's own defaults (0.01 .. 1e6) are not used -->
            <PanZoom minZoom={Number.EPSILON} maxZoom={Infinity} onviewport={view => { vp = view; prefs.viewport = view; }} onactions={given => { actions = given; }}>
              {#snippet children()}
                <canvas bind:this={canvas} class={["map", {"select-tool": prefs.tool === "select"}]} tabindex="-1" aria-label="Map cells"
                  onpointerdown={pointerDown} onpointermove={pointerMove} onpointerup={pointerUp} onpointercancel={pointerUp}
                  onpointerleave={() => { hoverCell = null; }} oncontextmenu={event => event.preventDefault()}></canvas>
                {#if unit && !wholeMapVisible}
                  <div class="minimap-frame">
                    <MiniMap viewport={vp} containerWidth={viewW} containerHeight={viewH} worldBounds={WORLD} maxSize={MINIMAP_SQUARES * step + 1} ariaLabel="Map overview" worldOutline={false}
                      onnavigate={(x, y) => actions?.centerOn(x, y)}>
                      {#snippet children()}
                        <foreignObject x={WORLD.x} y={WORLD.y} width={WORLD.w} height={WORLD.h}>
                          <canvas bind:this={miniCanvas} class="mini" width={MAP_W * 2} height={MAP_H * 2}></canvas>
                        </foreignObject>
                      {/snippet}
                    </MiniMap>
                  </div>
                {/if}
              {/snippet}
            </PanZoom>
          </div>
        {:else}
          <div class="pane picker-pane">
            <div class="theme-toolbar" aria-label="Tiles bar">
              <span class="bar-label">Tiles</span>
              <span class="bar-text readout" role="status">{#if pickerHover}tile {pad3(pickerHover.tile)}{:else if prefs.brush.w * prefs.brush.h > 1}brush {prefs.brush.w}×{prefs.brush.h}{:else}brush {pad3(brushTile)}{/if}</span>
            </div>
            <div class="picker">
              <SheetView selection={pickerSelection} grid={true} label="Tile picker (click a tile or drag a block)"
                onpick={(box, done) => { if (done) pickFromSheet(box); else prefs.brush = {...prefs.brush, sheet: box}; }} onhover={info => { pickerHover = info; }} />
            </div>
          </div>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
  <div class="theme-toolbar status" aria-label="Map status">
    <span class="bar-text readout" role="status">{#if hoverCell}cell {hoverCell.x}, {hoverCell.y} · tile {pad3(hoverTile)} · screen {Math.floor(hoverCell.x / SCREEN_CELLS_X)}, {Math.floor(hoverCell.y / SCREEN_CELLS_Y)}{:else}{MAP_W}×{MAP_H} cells{/if}{selection || floating ? ` · selection ${(floating ?? selection).w}×${(floating ?? selection).h}` : ""}</span>
    <span class="bar-readout joined-control sq-2" title="Zoom">{Math.round(vp.zoom * 100)}%</span>
  </div>
</section>

<style>
  .editor { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); outline: none; }
  .body { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }  /* shares the bar's bottom line */
  .status { margin-top: calc(-1 * var(--line-width)); }  /* shares the body's bottom line */
  .pane { position: absolute; inset: var(--zero); overflow: hidden; }
  .picker-pane { display: flex; flex-direction: column; }
  .picker { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }
  .map { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; cursor: crosshair; touch-action: none; outline: none; }
  .map.select-tool { cursor: default; }
  /* The minimap sits in the view's bottom-right corner; the view's right and bottom edges (the split and the status bar) are its own. */
  .minimap-frame { position: absolute; right: var(--zero); bottom: var(--zero); border-left: var(--line-width) solid var(--line); border-top: var(--line-width) solid var(--line); background: var(--canvas); }
  .mini { display: block; width: var(--full); height: var(--full); }
  .readout { flex: 1; font-family: var(--font-code); }
</style>
