<!--
  SpriteEditor: a pixel-art editor for the sprite sheet. Tools bar (drawing tools, grid), sprite bar (sprite number, edit
  size, flips, rotate, clear), a zoomed editing canvas for 1x1, 2x2 or 4x4 tiles, a side column (palette, flags, 1x/2x
  preview), and the whole sheet below (click or drag to select, drag the selection to swap tiles, Ctrl+drag to copy).
  Left button paints colour A, right button colour B. Every gesture is one undo step in the "gfx" domain.
-->
<script>
  import {onMount, untrack} from "svelte";
  import SplitPane from "../../aviary/svelte/SplitPane.svelte";
  import SheetView from "../gfx/SheetView.svelte";
  import Palette from "../gfx/Palette.svelte";
  import {app, getCart, touch} from "../../state.svelte.js";
  import {checkpoint} from "../../history.js";
  import {isTyping} from "../../runner.svelte.js";
  import {listen} from "../gfx/listen.js";
  import {SHEET_W, SHEET_H, TILE, SHEET_TILES_X, TILE_COUNT, paletteHex} from "../../machine/spec.js";
  import {spritePrefs as prefs} from "../gfx/prefs.svelte.js";
  import {paintIndexed, fitCanvas, strokeGrid, strokeBox, themeColours, onThemeChange, colourLabel, FLAG_COLOURS, tileOrigin} from "../gfx/render.js";
  import {linePoints, rectPoints, ellipsePoints, constrainEnd, floodFill, readBlock, writeBlock, flipX, flipY, rotateCW, shiftWrap, boxOf, inBox, boxesOverlap} from "../gfx/grid.js";

  const TOOLS = [
    {id: "pencil", label: "Pencil", key: "B", icon: "mdi:pencil"},
    {id: "line", label: "Line", key: "L", icon: "mdi:vector-line"},
    {id: "rect", label: "Rectangle", key: "R", icon: "mdi:rectangle-outline"},
    {id: "rectf", label: "Filled rectangle", key: "Shift+R", icon: "mdi:rectangle"},
    {id: "ellipse", label: "Ellipse", key: "O", icon: "mdi:ellipse-outline"},
    {id: "ellipsef", label: "Filled ellipse", key: "Shift+O", icon: "mdi:ellipse"},
    {id: "fill", label: "Fill", key: "F", icon: "mdi:format-color-fill"},
    {id: "pick", label: "Eyedropper", key: "I", icon: "mdi:eyedropper"},
    {id: "select", label: "Select", key: "S", icon: "mdi:select"},
  ];
  const SIZES = [{tiles: 1, key: "1"}, {tiles: 2, key: "2"}, {tiles: 4, key: "3"}];
  const SHAPES = {line: true, rect: true, rectf: true, ellipse: true, ellipsef: true};
  const PIXEL_GRID_MIN_ZOOM = 4;  // below 4 screen px per pixel the pixel grid would cover the art
  const MARQUEE_DASH = [3, 3];  // CSS px: the selection's dashed outline
  const HEX = paletteHex();
  const SHEET_TILES_Y = SHEET_H / TILE;

  let editArea = $state(), canvas = $state(), preview = $state();
  let areaW = $state(0), areaH = $state(0), previewW = $state(0), previewH = $state(0);
  let colours = $state(themeColours());
  let selection = $state(null);  // {x, y, w, h} in edit-region pixels
  let floating = $state(null);  // {data, w, h, x, y, pasted}: pixels lifted off the sheet or pasted, not yet placed
  let gesture = $state(null);  // the pointer gesture in progress
  let hoverPx = $state(null);  // {x, y} in edit-region pixels
  let status = $state(null);  // {tile, x, y, colour}: the readout
  let ownRev = -1;  // app.rev.gfx after this editor's last own change; any other change drops a floating selection
  const small = document.createElement("canvas");  // the region at 1:1, scaled up onto the editing canvas

  const regionTiles = $derived(prefs.size);
  const region = $derived.by(() => {  // the edited block of the sheet, in sheet pixels; kept inside the sheet
    const [x, y] = tileOrigin(app.selectedSprite);
    const size = regionTiles * TILE;
    return {x: Math.min(x, SHEET_W - size), y: Math.min(y, SHEET_H - size), w: size, h: size};
  });
  const zoom = $derived(Math.max(1, Math.floor(Math.min(areaW, areaH) / region.w)));
  const sheetSelection = $derived({x: region.x / TILE, y: region.y / TILE, w: regionTiles, h: regionTiles});
  const spriteFlags = $derived((void app.rev.gfx, void app.cartRev, getCart().flags[app.selectedSprite]));

  onMount(() => onThemeChange(() => { colours = themeColours(); }));

  $effect(() => {  // someone else changed the sheet (undo, redo, a new cart): a floating selection no longer matches it
    const rev = app.rev.gfx; void app.cartRev;
    untrack(() => { if (rev !== ownRev && floating && !floating.pasted) floating = null; });
  });
  $effect(() => { void app.selectedSprite; void prefs.size; untrack(drop); });  // a new region starts with nothing selected

  $effect(() => {  // redraw on any change that shows
    void app.rev.gfx; void app.cartRev;
    drawEditor(region, zoom, view(), selection, floating, hoverPx, prefs.grid, colours);
    drawPreview(view(), region);
  });

  /** Command. Marks the sheet changed by this editor. */
  function changed() { touch("gfx"); ownRev = app.rev.gfx; }

  /** Query. The edit region's pixels as they show: the sheet, plus the shape being dragged and the floating selection. */
  function view() {
    const data = readBlock(getCart().gfx, SHEET_W, SHEET_H, region);
    if (gesture?.kind === "shape") plotInto(data, region.w, region.h, shapePoints(gesture), gesture.colour);
    if (floating) writeBlock(data, region.w, region.h, floating, floating.data);
    return data;
  }

  /**
   * Command. Writes `colour` at each point that lies inside a w x h grid.
   *
   * @param {Uint8Array} data - mutated
   * @param {number} w
   * @param {number} h
   * @param {number[][]} points
   * @param {number} colour
   */
  function plotInto(data, w, h, points, colour) {
    for (const [x, y] of points) if (x >= 0 && y >= 0 && x < w && y < h) data[y * w + x] = colour;
  }

  /** Pure function. The points of a shape gesture {tool, x0, y0, x1, y1, constrain}. @example shapePoints({tool: "line", x0: 0, y0: 0, x1: 2, y1: 0}).length // 3 */
  function shapePoints({tool, x0, y0, x1, y1, constrain}) {
    const [ex, ey] = constrain ? constrainEnd(x0, y0, x1, y1, tool === "line" ? "line" : "box") : [x1, y1];
    if (tool === "line") return linePoints(x0, y0, ex, ey);
    if (tool === "rect" || tool === "rectf") return rectPoints(x0, y0, ex, ey, tool === "rectf");
    return ellipsePoints(x0, y0, ex, ey, tool === "ellipsef");
  }

  /** Command. Paints the editing canvas: pixels, grids, selection, hovered pixel. */
  function drawEditor(box, z, data, sel, float, hover, grid, theme) {
    if (!canvas) return;
    Object.assign(small, {width: box.w, height: box.h});
    small.getContext("2d").putImageData(paintIndexed(data, new ImageData(box.w, box.h)), 0, 0);
    const width = box.w * z, height = box.h * z;
    const {context, ratio} = fitCanvas(canvas, width, height);
    context.drawImage(small, 0, 0, width, height);
    const span = {x0: 0, y0: 0, x1: width, y1: height}, at = count => step => Array.from({length: count - 1}, (_, i) => (i + 1) * step);
    if (grid && z >= PIXEL_GRID_MIN_ZOOM) strokeGrid(context, ratio, at(box.w)(z).filter((_, i) => (i + 1) % TILE), at(box.h)(z).filter((_, i) => (i + 1) % TILE), span, theme.artGrid);
    if (grid) strokeGrid(context, ratio, at(box.w / TILE)(TILE * z), at(box.h / TILE)(TILE * z), span, theme.artGridStrong);
    const scaled = r => ({x: r.x * z, y: r.y * z, w: r.w * z, h: r.h * z});
    if (hover && !gesture) strokeBox(context, ratio, scaled({...hover, w: 1, h: 1}), theme.text);
    const marked = float ?? sel;
    if (marked) { strokeBox(context, ratio, scaled(marked), theme.background); strokeBox(context, ratio, scaled(marked), theme.accent, MARQUEE_DASH); }
  }

  /** Command. Paints the 1x and 2x preview. */
  function drawPreview(data, box) {
    if (!preview) return;
    const gap = box.w;  // one sprite width between the two copies
    const width = box.w * 3 + gap, height = box.h * 2;
    const {context} = fitCanvas(preview, width, height);
    context.clearRect(0, 0, width, height);
    context.drawImage(small, 0, box.h / 2);
    context.drawImage(small, box.w + gap, 0, box.w * 2, box.h * 2);
  }

  /** Query. The edit-region pixel under a pointer event (may lie outside the region). */
  function pixelAt(event) {
    const rect = canvas.getBoundingClientRect();
    return {x: Math.floor((event.clientX - rect.left) / zoom), y: Math.floor((event.clientY - rect.top) / zoom)};
  }

  /** Command. Updates the readout for a region pixel (or clears it). */
  function readout(px) {
    const inside = px && px.x >= 0 && px.y >= 0 && px.x < region.w && px.y < region.h;
    hoverPx = inside ? px : null;
    if (!inside) { status = null; return; }
    const sx = region.x + px.x, sy = region.y + px.y;
    status = {tile: Math.floor(sy / TILE) * SHEET_TILES_X + Math.floor(sx / TILE), x: sx, y: sy, colour: view()[px.y * region.w + px.x]};
  }

  /** Command. Paints points straight into the sheet (pencil). */
  function paintSheet(points, colour) {
    const gfx = getCart().gfx;
    for (const [x, y] of points) if (x >= 0 && y >= 0 && x < region.w && y < region.h) gfx[(region.y + y) * SHEET_W + region.x + x] = colour;
    changed();
  }

  /** Command. Replaces the whole pixels of an edit region (by default the current one). */
  function writeRegion(data, box = region) {
    writeBlock(getCart().gfx, SHEET_W, SHEET_H, box, data);
    changed();
  }

  /** Command. Places the floating selection into the region it came from and keeps it selected. */
  function commit() {
    if (!floating) return;
    if (floating.pasted) checkpoint("gfx", "paste");
    const home = floating.region, data = readBlock(getCart().gfx, SHEET_W, SHEET_H, home);
    writeRegion(writeBlock(data, home.w, home.h, floating, floating.data), home);
    selection = clipBox(floating);
    floating = null;
  }

  /** Command. Places any floating selection and clears the selection. */
  function drop() {
    commit();
    selection = null;
  }

  /** Pure function. A box cut to the edit region, or null when nothing is left. @example // clipBox({x: -2, y: 0, w: 4, h: 4}) in an 8x8 region → {x: 0, y: 0, w: 2, h: 4} */
  function clipBox(box) {
    const x = Math.max(0, box.x), y = Math.max(0, box.y), right = Math.min(region.w, box.x + box.w), bottom = Math.min(region.h, box.y + box.h);
    return right > x && bottom > y ? {x, y, w: right - x, h: bottom - y} : null;
  }

  /** Command. Lifts the selected pixels off the sheet into a floating selection (one undo step), leaving colour 0. */
  function lift() {
    if (floating || !selection) return;
    checkpoint("gfx", "move pixels");
    const data = readBlock(getCart().gfx, SHEET_W, SHEET_H, region);
    floating = {...selection, data: readBlock(data, region.w, region.h, selection), pasted: false, region};
    writeRegion(writeBlock(data, region.w, region.h, selection, new Uint8Array(selection.w * selection.h)));
  }

  /**
   * Command. Transforms the selection (lifted first) or, with none, the whole edit region.
   *
   * @param {(data: Uint8Array, w: number, h: number) => Uint8Array} transform - pure; may swap w and h when `turns`
   * @param {boolean} [turns] - the transform rotates (a w x h block becomes h x w)
   */
  function transform(fn, turns = false) {
    if (selection && !floating) lift();
    if (floating) {
      floating = {...floating, data: fn(floating.data, floating.w, floating.h), w: turns ? floating.h : floating.w, h: turns ? floating.w : floating.h};
      return;
    }
    checkpoint("gfx", "transform");
    writeRegion(fn(readBlock(getCart().gfx, SHEET_W, SHEET_H, region), region.w, region.h));
  }

  /** Command. Clears the selection (or a floating selection, or with neither the whole edit region) to colour 0. */
  function clearArea() {
    if (floating) { if (floating.pasted) floating = null; else { floating = null; selection = null; } return; }  // a lifted selection already left colour 0 behind
    checkpoint("gfx", "clear");
    const box = selection ?? {x: 0, y: 0, w: region.w, h: region.h};
    writeRegion(writeBlock(readBlock(getCart().gfx, SHEET_W, SHEET_H, region), region.w, region.h, box, new Uint8Array(box.w * box.h)));
  }

  /** Command. Copies the floating selection, the selection, or the whole region to the editor clipboard. */
  function copy() {
    const data = view(), box = floating ?? selection ?? {x: 0, y: 0, w: region.w, h: region.h};
    prefs.clipboard = {data: floating ? floating.data.slice() : readBlock(data, region.w, region.h, box), w: box.w, h: box.h};
  }

  /** Command. Pastes the clipboard as a floating selection at the selection's corner (or the region's). */
  function paste() {
    if (!prefs.clipboard) return;
    const at = floating ?? selection ?? {x: 0, y: 0};
    commit();
    floating = {x: at.x, y: at.y, w: prefs.clipboard.w, h: prefs.clipboard.h, data: prefs.clipboard.data.slice(), pasted: true, region};
    prefs.tool = "select";
  }

  /** Command. Starts a gesture with the current tool: left button paints colour A, right button colour B. */
  function pointerDown(event) {
    if (event.button !== 0 && event.button !== 2) return;
    canvas.focus();
    canvas.setPointerCapture(event.pointerId);
    const p = pixelAt(event), colour = event.button === 2 ? prefs.colourB : prefs.colourA, tool = prefs.tool;
    if (tool !== "select") drop();
    if (tool === "pencil") { checkpoint("gfx", "pencil"); paintSheet([[p.x, p.y]], colour); gesture = {kind: "pencil", last: p, colour}; }
    else if (SHAPES[tool]) gesture = {kind: "shape", tool, x0: p.x, y0: p.y, x1: p.x, y1: p.y, colour, constrain: event.shiftKey};
    else if (tool === "fill") {
      if (!clipBox({...p, w: 1, h: 1})) return;
      checkpoint("gfx", "fill");
      writeRegion(floodFill(readBlock(getCart().gfx, SHEET_W, SHEET_H, region), region.w, region.h, p.x, p.y, colour));
    } else if (tool === "pick") { pickColour(p, event.button === 2 ? "b" : "a"); gesture = {kind: "pick", which: event.button === 2 ? "b" : "a"}; }
    else if (tool === "select") {
      if (inBox(floating, p.x, p.y) || (!floating && inBox(selection, p.x, p.y))) {
        lift();
        gesture = {kind: "move", dx: p.x - floating.x, dy: p.y - floating.y};
      } else {
        commit();
        selection = null;
        gesture = {kind: "marquee", x0: p.x, y0: p.y};
      }
    }
  }

  /** Command. Updates the readout and the gesture in progress (stroke, shape, eyedropper, move, marquee). */
  function pointerMove(event) {
    const p = pixelAt(event);
    readout(p);
    if (!gesture) return;
    if (gesture.kind === "pencil") { paintSheet(linePoints(gesture.last.x, gesture.last.y, p.x, p.y), gesture.colour); gesture = {...gesture, last: p}; }
    else if (gesture.kind === "shape") gesture = {...gesture, x1: p.x, y1: p.y, constrain: event.shiftKey};
    else if (gesture.kind === "pick") pickColour(p, gesture.which);
    else if (gesture.kind === "move") floating = {...floating, x: p.x - gesture.dx, y: p.y - gesture.dy};
    else if (gesture.kind === "marquee") {
      const [ex, ey] = event.shiftKey ? constrainEnd(gesture.x0, gesture.y0, p.x, p.y, "box") : [p.x, p.y];
      selection = clipBox(boxOf(gesture.x0, gesture.y0, ex, ey));
    }
  }

  /** Command. Ends the gesture; a shape is drawn into the sheet now (one undo step). */
  function pointerUp() {
    if (!gesture) return;
    const done = gesture;
    gesture = null;
    if (done.kind === "shape") {
      checkpoint("gfx", done.tool);
      const data = readBlock(getCart().gfx, SHEET_W, SHEET_H, region);
      plotInto(data, region.w, region.h, shapePoints(done), done.colour);
      writeRegion(data);
    }
  }

  /** Command. Sets colour A or B from the pixel under the eyedropper. */
  function pickColour(p, which) {
    if (!clipBox({...p, w: 1, h: 1})) return;
    const colour = view()[p.y * region.w + p.x];
    if (which === "a") prefs.colourA = colour; else prefs.colourB = colour;
  }

  /** Command. Selects a sprite (wraps round the sheet). */
  function selectSprite(index) {
    app.selectedSprite = ((index % TILE_COUNT) + TILE_COUNT) % TILE_COUNT;
  }

  /** Command. Toggles one flag bit of the selected sprite (one undo step). */
  function toggleFlag(bit) {
    checkpoint("gfx", "flag");
    getCart().flags[app.selectedSprite] ^= 1 << bit;
    changed();
  }

  /** Command. The sheet's tile selection: its top-left tile becomes the sprite; a larger drag picks the size that holds it. */
  function sheetPick(box, done) {
    app.selectedSprite = box.y * SHEET_TILES_X + box.x;
    const extent = Math.max(box.w, box.h);
    if (done && extent > 1) prefs.size = SIZES.find(size => size.tiles >= extent)?.tiles ?? SIZES.at(-1).tiles;
  }

  /** Command. Swaps (or with copy, copies) a block of tiles and their flags to another place on the sheet. */
  function sheetMove(from, to, copyOnly) {
    const target = {...from, x: Math.max(0, Math.min(SHEET_TILES_X - from.w, to.x)), y: Math.max(0, Math.min(SHEET_TILES_Y - from.h, to.y))};
    if (target.x === from.x && target.y === from.y) return;
    drop();
    checkpoint("gfx", copyOnly ? "copy tiles" : "swap tiles");
    const cart = getCart(), px = box => ({x: box.x * TILE, y: box.y * TILE, w: box.w * TILE, h: box.h * TILE});
    const source = readBlock(cart.gfx, SHEET_W, SHEET_H, px(from)), dest = readBlock(cart.gfx, SHEET_W, SHEET_H, px(target));
    const flagGrid = [SHEET_TILES_X, SHEET_TILES_Y];
    const sourceFlags = readBlock(cart.flags, ...flagGrid, from), destFlags = readBlock(cart.flags, ...flagGrid, target);
    const swap = !copyOnly && !boxesOverlap(from, target);  // overlapping blocks have no clean swap: they move as a copy
    if (swap) { writeBlock(cart.gfx, SHEET_W, SHEET_H, px(from), dest); writeBlock(cart.flags, ...flagGrid, from, destFlags); }
    writeBlock(cart.gfx, SHEET_W, SHEET_H, px(target), source);
    writeBlock(cart.flags, ...flagGrid, target, sourceFlags);
    changed();
    app.selectedSprite = target.y * SHEET_TILES_X + target.x;
  }

  /** Command. The editor's keys (when focus is in the editor and not in a text field). Handled keys stop here, so a running game does not see them. */
  function keydown(event) {
    if (isTyping(event.target) || event.altKey) return;
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    const run = action => { event.preventDefault(); event.stopPropagation(); action(); };
    if (mod) {
      if (key === "c") run(copy);
      else if (key === "x") run(() => { copy(); clearArea(); });
      else if (key === "v") run(paste);
      else if (key === "a") run(() => { commit(); prefs.tool = "select"; selection = {x: 0, y: 0, w: region.w, h: region.h}; });
      return;
    }
    const tool = TOOLS.find(entry => entry.key.toLowerCase() === (event.shiftKey ? `shift+${key}` : key));
    const arrows = {arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1]};
    if (tool) run(() => { if (tool.id !== "select") drop(); prefs.tool = tool.id; });
    else if (key === "g") run(() => { prefs.grid = !prefs.grid; });
    else if (key === "x") run(swapColours);
    else if (key === "[" || key === "]") run(() => selectSprite(app.selectedSprite + (key === "]" ? 1 : -1)));
    else if (SIZES.some(size => size.key === key)) run(() => { prefs.size = SIZES.find(size => size.key === key).tiles; });
    else if (key === "h") run(() => transform(flipX));
    else if (key === "v") run(() => transform(flipY));
    else if (key === "t") run(() => transform(rotateCW, true));
    else if (key in arrows) run(() => transform((data, w, h) => shiftWrap(data, w, h, ...arrows[key])));
    else if (key === "delete" || key === "backspace") run(clearArea);
    else if (key === "enter" || key === "escape") run(drop);
  }

  /** Command. Swaps colours A and B. */
  function swapColours() { [prefs.colourA, prefs.colourB] = [prefs.colourB, prefs.colourA]; }

  /** Pure function. Whole-pixel offset that centres `size` in `room` (never negative), so lines stay crisp. @example centred(100, 31) // 34 */
  const centred = (room, size) => Math.max(0, Math.floor((room - size) / 2));

  /** Pure function. Three-digit sprite number. @example pad3(7) // "007" */
  const pad3 = value => String(value).padStart(3, "0");
</script>

<section class="editor sprite-editor" {@attach listen({keydown})} aria-label="Sprite editor">
  <div class="theme-toolbar" aria-label="Sprite tools">
    {#each TOOLS as tool}
      <button class={["icon-button theme-control", {active: prefs.tool === tool.id}]} type="button" aria-pressed={prefs.tool === tool.id} aria-label="{tool.label} ({tool.key})"
        onclick={() => { if (tool.id !== "select") drop(); prefs.tool = tool.id; }}><iconify-icon icon={tool.icon}></iconify-icon></button>
    {/each}
    <div class="bar-fill"></div>
    <button class={["icon-button theme-control", {active: prefs.grid}]} type="button" aria-pressed={prefs.grid} aria-label="Grid (G)" onclick={() => { prefs.grid = !prefs.grid; }}><iconify-icon icon="mdi:grid"></iconify-icon></button>
  </div>
  <div class="theme-toolbar" aria-label="Sprite bar">
    <button class="icon-button theme-control" type="button" aria-label="Previous sprite ([)" onclick={() => selectSprite(app.selectedSprite - 1)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
    <span class="joined-control bar-readout sq-2" title="Sprite number">{pad3(app.selectedSprite)}</span>
    <button class="icon-button theme-control" type="button" aria-label="Next sprite (])" onclick={() => selectSprite(app.selectedSprite + 1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
    {#each SIZES as size}
      <button class={["icon-button theme-control size", {active: prefs.size === size.tiles}]} type="button" aria-pressed={prefs.size === size.tiles} title="{size.tiles}×{size.tiles} tiles ({size.key})"
        onclick={() => { prefs.size = size.tiles; }}>{size.tiles * TILE}</button>
    {/each}
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Flip horizontally (H)" onclick={() => transform(flipX)}><iconify-icon icon="mdi:flip-horizontal"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Flip vertically (V)" onclick={() => transform(flipY)}><iconify-icon icon="mdi:flip-vertical"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Rotate 90° (T)" onclick={() => transform(rotateCW, true)}><iconify-icon icon="mdi:rotate-right"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Clear (Delete)" onclick={clearArea}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
  </div>
  <div class="body">
    <SplitPane orientation="vertical" splits={[0.6]}>
      {#snippet children(pane)}
        {#if pane === 0}
          <div class="pane top">
            <div class="edit-area" bind:this={editArea} bind:clientWidth={areaW} bind:clientHeight={areaH}>
              <canvas bind:this={canvas} class={["edit", {"select-tool": prefs.tool === "select"}]} tabindex="-1" aria-label="Sprite pixels"
                style:width="{region.w * zoom}px" style:height="{region.h * zoom}px" style:left="{centred(areaW, region.w * zoom)}px" style:top="{centred(areaH, region.h * zoom)}px"
                onpointerdown={pointerDown} onpointermove={pointerMove} onpointerup={pointerUp} onpointercancel={pointerUp}
                onpointerleave={() => { if (!gesture) readout(null); }} oncontextmenu={event => event.preventDefault()}></canvas>
            </div>
            <div class="side">
              <div class="theme-toolbar side-bar" aria-label="Colours">
                <span class="bar-label">Colours</span>
                <div class="bar-fill"></div>
                <button class="icon-button theme-control" type="button" aria-label="Swap colours (X)" onclick={swapColours}><iconify-icon icon="mdi:swap-horizontal"></iconify-icon></button>
              </div>
              <div class="stacked"><Palette a={prefs.colourA} b={prefs.colourB} onpick={(index, which) => { if (which === "a") prefs.colourA = index; else prefs.colourB = index; }} /></div>
              <div class="theme-toolbar side-bar stacked" aria-label="Flags">
                <span class="bar-label">Flags</span>
              </div>
              <div class="flags stacked" role="group" aria-label="Sprite flags">
                {#each FLAG_COLOURS as colour, bit}
                  <button type="button" class={["flag", {on: spriteFlags & (1 << bit)}]} aria-pressed={Boolean(spriteFlags & (1 << bit))} title="Flag {bit}"
                    style:--flag-colour={HEX[colour]} onclick={() => toggleFlag(bit)}><span class="dot"></span>{bit}</button>
                {/each}
              </div>
              <div class="theme-toolbar side-bar stacked" aria-label="Preview">
                <span class="bar-label">Preview</span>
              </div>
              <div class="preview stacked" bind:clientWidth={previewW} bind:clientHeight={previewH}><canvas bind:this={preview} class="preview-canvas" aria-label="Sprite preview at 1x and 2x"
                style:width="{region.w * 4}px" style:height="{region.h * 2}px" style:left="{centred(previewW, region.w * 4)}px" style:top="{centred(previewH, region.h * 2)}px"></canvas></div>
            </div>
          </div>
        {:else}
          <div class="pane bottom">
            <div class="theme-toolbar" aria-label="Sheet bar">
              <span class="bar-label">Sheet</span>
              <span class="bar-text readout" role="status">{#if status}tile {pad3(status.tile)} · x {status.x} y {status.y} · {colourLabel(status.colour)}{:else}sprite {pad3(app.selectedSprite)} · {regionTiles}×{regionTiles} tiles · A {colourLabel(prefs.colourA)} · B {colourLabel(prefs.colourB)}{/if}</span>
            </div>
            <div class="sheet-pane">
              <SheetView selection={sheetSelection} grid={prefs.grid} label="Sprite sheet (drag the selection to swap, Ctrl to copy)"
                onpick={sheetPick} onmove={sheetMove} onhover={info => { status = info; }} />
            </div>
          </div>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
</section>

<style>
  :global(:root) {
    --side-width: calc(4 * var(--toolbar-step) + var(--line-width));  /* the side column: four squares (the palette's 4x4) */
    --flag-dot: calc(var(--toolbar-height) / 4);  /* a flag's colour dot */
  }
  .editor { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); outline: none; }
  .body { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }  /* shares the bar's bottom line */
  .pane { position: absolute; inset: var(--zero); display: flex; overflow: hidden; }
  .bottom { flex-direction: column; }
  .edit-area { position: relative; flex: 1; min-width: var(--zero); overflow: hidden; background: var(--canvas); }
  .edit { position: absolute; display: block; image-rendering: pixelated; cursor: crosshair; touch-action: none; outline: var(--line-width) solid var(--line); }
  .edit.select-tool { cursor: default; }
  /* The side column: its left line is the divider; every square inside starts on that line. */
  .side { position: relative; flex: none; width: var(--side-width); display: flex; flex-direction: column; margin-left: calc(-1 * var(--line-width)); background: var(--canvas); overflow: hidden auto; scrollbar-width: none; }  /* a short pane scrolls the column (wheel) instead of cutting off the preview */
  .stacked { margin-top: calc(-1 * var(--line-width)); }  /* shares the line above */
  :global(:root body) .side .side-bar { box-shadow: inset var(--zero) var(--line-width) var(--line), inset var(--zero) calc(-1 * var(--line-width)) var(--line), inset var(--line-width) var(--zero) var(--line); }  /* the column's left line runs through its bars */
  .flags { display: grid; grid-template-columns: repeat(4, var(--toolbar-step)); grid-auto-rows: var(--toolbar-step); height: calc(2 * var(--toolbar-step) + var(--line-width)); flex: none; }
  .flag { position: relative; width: var(--toolbar-height); height: var(--toolbar-height); padding: var(--zero); border: var(--line-width) solid var(--line); border-radius: var(--zero);
    display: flex; align-items: center; justify-content: center; gap: var(--space-small); background: var(--panel); color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); cursor: pointer; }
  .flag:hover, .flag:focus { z-index: var(--sticky-layer); border-color: var(--strong-line); background: var(--hover); outline: none; }
  .flag.on { color: var(--text); }
  .dot { width: var(--flag-dot); height: var(--flag-dot); border-radius: var(--full); border: var(--line-width) solid var(--flag-colour); }
  .flag.on .dot { background: var(--flag-colour); }
  .preview { position: relative; flex: 1; min-height: calc(2 * var(--toolbar-height));  /* holds the 2x preview of a 32 px sprite (64 px) */
    box-shadow: inset var(--zero) var(--line-width) var(--line), inset var(--line-width) var(--zero) var(--line); }
  .preview-canvas { position: absolute; image-rendering: pixelated; }
  .flags:has(.flag:is(:hover, :focus)) { position: relative; z-index: var(--raised-bar-layer); }  /* over the pane's split line, so a hovered flag on the edge shows all four sides */
  .sheet-pane { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }
  .readout { flex: 1; font-family: var(--font-code); }
  .size { font-family: var(--font-code); }
</style>
