<!--
  The drawing canvas: pixel-perfect pan and zoom (SvelteLib PanZoom, whole-pixel zoom steps), the sprite over a
  transparency checkerboard, onion skin, pixel and tile grids, selection ants, the brush preview, and the MiniMap.
  Pointer input goes to the tools (lib/tools.js); middle button, Space or the Hand tool pans.
-->
<script>
  import PanZoom from "../sveltelib/PanZoom.svelte";
  import MiniMap from "../sveltelib/MiniMap.svelte";
  import {beginStroke} from "../lib/tools.js";
  import {flattenDoc} from "../lib/render.js";
  import {maskEdges, brushOffsets, mirrorPoints} from "../lib/raster_ops.js";
  import {pixelToHex} from "../lib/color.js";
  import {ui} from "../lib/app.svelte.js";

  let {ed, onhover = () => {}} = $props();

  const GRID_MIN_ZOOM = 8;  // the pixel grid shows from 8 screen pixels per sprite pixel; below that it is noise
  const FIT_MARGIN = 0.9;  // a fitted sprite fills this share of the view, leaving room around it
  const ONION_ALPHA = 0.42;  // the nearest onion frame's opacity; farther frames fade by distance
  const ANT_DASH = 4;  // marching-ants dash length in screen pixels
  const ANT_SPEED_MS = 120;  // the ants step one pixel this often
  const MINIMAP_SIZE = 132;  // the overview's longer side in CSS pixels
  const MIN_ZOOM = Number.EPSILON, MAX_ZOOM = Infinity;  // no zoom bounds: zoom 0 has no inverse, so that is the one bound
  const ZOOM_STEPS = [1 / 8, 1 / 4, 1 / 2, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128];  // zoom-button stops

  let canvas = $state(), wrap = $state();
  let width = $state(0), height = $state(0);
  let vp = $state({zoom: 1, panX: 0, panY: 0});
  let panzoom = $state();
  const actions = {setViewport: vp => panzoom.api.setViewport(vp), animateTo: vp => panzoom.api.animateTo(vp)};
  let hover = $state(null);  // canvas pixel under the pointer {x, y}
  let stroke = null, panDrag = null;
  let spaceHeld = $state(false), altHeld = $state(false);
  let antPhase = $state(0);
  let thumb = $state("");
  const doc = $derived(ed.doc);
  $effect(() => { ui.zoom = vp.zoom; });

  /** Pure function. Whole-pixel zoom: integers from 1 up, whole fractions (1/2, 1/3...) below, so pixels stay square and even. */
  function snapZoom(z) {
    return z >= 1 ? Math.max(1, Math.round(z)) : 1 / Math.max(1, Math.round(1 / z));
  }

  /** Command. Fit the sprite in the view at the largest whole-pixel zoom. */
  export function fit(animate = true) {
    if (!width || !height) return;
    const zoom = snapZoom(Math.min((width * FIT_MARGIN) / doc.width, (height * FIT_MARGIN) / doc.height) - 0.49);  // round down: never larger than the fit
    const target = {zoom, panX: Math.round((width - doc.width * zoom) / 2), panY: Math.round((height - doc.height * zoom) / 2)};
    animate ? actions.animateTo(target) : actions.setViewport(target);
  }

  /** Command. Step the zoom in (dir 1) or out (-1), about the view centre. */
  export function zoomStep(dir) {
    const next = dir > 0 ? ZOOM_STEPS.find(z => z > vp.zoom + 1e-6) : ZOOM_STEPS.findLast(z => z < vp.zoom - 1e-6);
    if (next) zoomTo(next);
  }

  /** Command. Zoom to a level about the view centre. */
  export function zoomTo(zoom) {
    const cx = width / 2, cy = height / 2, wx = (cx - vp.panX) / vp.zoom, wy = (cy - vp.panY) / vp.zoom;
    actions.animateTo({zoom, panX: Math.round(cx - wx * zoom), panY: Math.round(cy - wy * zoom)});
  }

  /** Query. The screen position (client coordinates) of the centre of a sprite pixel; used by tests to aim the pointer. */
  export function pixelCenter(x, y) {
    const box = wrap.getBoundingClientRect();
    return {x: box.left + Math.round(vp.panX) + (x + 0.5) * vp.zoom, y: box.top + Math.round(vp.panY) + (y + 0.5) * vp.zoom};
  }

  /** Query. The current zoom. */
  export const zoom = () => vp.zoom;

  // Refit when a different document (or size) loads.
  let fittedFor = "";
  $effect(() => {
    const id = `${doc.width}x${doc.height}:${ed.loadCount}`;
    if (width && height && panzoom && id !== fittedFor) { fittedFor = id; fit(false); }
  });

  // -- Colours from the theme -------------------------------------------------

  let colors = $state({});
  /** Command. Read the canvas colours from the theme tokens (they change with family and mode). */
  function readColors() {
    const style = getComputedStyle(document.documentElement);
    const get = name => style.getPropertyValue(name).trim();
    colors = {checkA: get("--checker-a"), checkB: get("--checker-b"), grid: get("--pixel-grid"), tileGrid: get("--tile-grid"), back: get("--canvas"),
      accent: get("--accent"), ants: get("--text"), antsBack: get("--background"), onionBefore: get("--onion-before"), onionAfter: get("--onion-after"), mirror: get("--mirror-axis")};
  }
  $effect(() => {
    readColors();
    const observer = new MutationObserver(readColors);
    observer.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    return () => observer.disconnect();
  });

  // -- Rendering ----------------------------------------------------------------

  const sprite = document.createElement("canvas");  // the flattened frame at 1x
  const onionCanvas = document.createElement("canvas");
  const edgeCache = new WeakMap();

  /** Command. Paint pixels (width x height) into an offscreen canvas at 1x. */
  function toCanvas(target, pixels, w, h) {
    if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
    const image = new ImageData(new Uint8ClampedArray(pixels.buffer.slice(pixels.byteOffset, pixels.byteOffset + pixels.byteLength)), w, h);
    target.getContext("2d").putImageData(image, 0, 0);
  }

  /** Command. Draw the whole view. */
  function draw() {
    if (!canvas || !width || !height || !colors.back) return;
    const dpr = devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) { canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = colors.back;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Device-pixel geometry: whole device pixels for the sprite's origin and each sprite pixel.
    const z = vp.zoom * dpr, ox = Math.round(vp.panX * dpr), oy = Math.round(vp.panY * dpr);
    const W = doc.width, H = doc.height, sw = Math.round(W * z), sh = Math.round(H * z);
    // Checkerboard, in squares of 8 CSS pixels fixed to the sprite. Only the squares in view are drawn: at a high zoom
    // the whole sprite has billions of squares.
    const check = Math.max(1, Math.round(8 * dpr));
    const [col0, col1] = [Math.max(0, Math.floor(-ox / check)), Math.ceil(Math.min(sw, canvas.width - ox) / check)];
    const [row0, row1] = [Math.max(0, Math.floor(-oy / check)), Math.ceil(Math.min(sh, canvas.height - oy) / check)];
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, sw, sh); ctx.clip();
    ctx.fillStyle = colors.checkA; ctx.fillRect(ox, oy, sw, sh);
    ctx.fillStyle = colors.checkB;
    for (let row = row0; row < row1; row++) {
      for (let col = col0 + ((col0 + row + 1) % 2); col < col1; col += 2) ctx.fillRect(ox + col * check, oy + row * check, check, check);
    }
    ctx.restore();
    // Onion skin: neighbouring frames, tinted, behind the current frame.
    if (ed.onion.enabled && !ed.playing) {
      const list = [];
      for (let d = ed.onion.before; d >= 1; d--) list.push([ed.frame - d, d, colors.onionBefore]);
      for (let d = ed.onion.after; d >= 1; d--) list.push([ed.frame + d, d, colors.onionAfter]);
      for (const [f, d, tint] of list) {
        if (f < 0 || f >= doc.frames.length) continue;
        toCanvas(onionCanvas, flattenDoc(doc, doc.frames[f].id), W, H);
        const octx = onionCanvas.getContext("2d");
        octx.globalCompositeOperation = "source-atop";
        octx.globalAlpha = 0.5;
        octx.fillStyle = tint;
        octx.fillRect(0, 0, W, H);
        octx.globalCompositeOperation = "source-over"; octx.globalAlpha = 1;
        ctx.globalAlpha = ONION_ALPHA / d;
        ctx.drawImage(onionCanvas, ox, oy, sw, sh);
        ctx.globalAlpha = 1;
      }
    }
    toCanvas(sprite, ed.flatten(), W, H);
    ctx.drawImage(sprite, ox, oy, sw, sh);
    // Pixel grid.
    if (ed.grid && vp.zoom >= GRID_MIN_ZOOM) {
      ctx.fillStyle = colors.grid;
      for (let x = 1; x < W; x++) ctx.fillRect(ox + Math.round(x * z), oy, 1, sh);
      for (let y = 1; y < H; y++) ctx.fillRect(ox, oy + Math.round(y * z), sw, 1);
    }
    // Tile grid on a tilemap layer.
    if (doc.tileset && (ed.layer.kind === "tiles" || ed.tileGrid && ed.tool === "select")) {
      const {tileWidth: tw, tileHeight: th} = doc.tileset;
      ctx.fillStyle = colors.tileGrid;
      for (let x = tw; x < W; x += tw) ctx.fillRect(ox + Math.round(x * z), oy, 1, sh);
      for (let y = th; y < H; y += th) ctx.fillRect(ox, oy + Math.round(y * z), sw, 1);
    }
    // Mirror axes.
    if (ed.options.mirrorX || ed.options.mirrorY) {
      ctx.fillStyle = colors.mirror;
      if (ed.options.mirrorX) ctx.fillRect(ox + Math.round((W / 2) * z), oy, 1, sh);
      if (ed.options.mirrorY) ctx.fillRect(ox, oy + Math.round((H / 2) * z), sw, 1);
    }
    drawHoverPreview(ctx, z, ox, oy);
    drawSelection(ctx, z, ox, oy);
  }

  /** Command. The brush footprint (or the tile to place) under the pointer. */
  function drawHoverPreview(ctx, z, ox, oy) {
    const tool = effectiveTool();
    if (!hover || stroke || !["pencil", "eraser", "dither", "shade", "line", "rect", "ellipse", "fill"].includes(tool)) return;
    if (ed.mapMode) {
      const {tileWidth: tw, tileHeight: th} = doc.tileset, col = Math.floor(hover.x / tw), row = Math.floor(hover.y / th);
      if (col < 0 || row < 0 || col >= doc.grid.cols || row >= doc.grid.rows) return;
      const tile = doc.tileset.tiles[ed.primaryTile - 1];
      const x = ox + Math.round(col * tw * z), y = oy + Math.round(row * th * z), w = Math.round(tw * z), h = Math.round(th * z);
      if (tile && tool !== "eraser") {
        toCanvas(onionCanvas, tile, tw, th);
        ctx.globalAlpha = 0.7;
        ctx.drawImage(onionCanvas, x, y, w, h);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = colors.accent; ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      return;
    }
    const size = ["fill"].includes(tool) ? 1 : ed.options.size;
    const color = tool === "eraser" ? null : pixelToHex(ed.primary);
    for (const [mx, my] of mirrorPoints(hover.x, hover.y, doc.width, doc.height, {x: ed.options.mirrorX, y: ed.options.mirrorY})) {
      for (const [dx, dy] of brushOffsets(size)) {
        const px = mx + dx, py = my + dy;
        if (px < 0 || py < 0 || px >= doc.width || py >= doc.height) continue;
        const x = ox + Math.round(px * z), y = oy + Math.round(py * z), w = Math.round((px + 1) * z) - Math.round(px * z);
        if (color && ed.primary >>> 24 && tool !== "shade") { ctx.globalAlpha = 0.6; ctx.fillStyle = color; ctx.fillRect(x, y, w, w); ctx.globalAlpha = 1; }
        if (w >= 4) { ctx.strokeStyle = colors.ants; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, w - 1); }
      }
    }
  }

  /** Command. Marching ants around the selection. */
  function drawSelection(ctx, z, ox, oy) {
    const sel = ed.selection;
    if (!sel) return;
    let edges = edgeCache.get(sel.mask);
    if (!edges) edgeCache.set(sel.mask, edges = maskEdges(sel.mask, doc.width, doc.height));
    ctx.beginPath();
    for (const [x0, y0, x1, y1] of edges) {
      ctx.moveTo(ox + Math.round(x0 * z) + 0.5, oy + Math.round(y0 * z) + 0.5);
      ctx.lineTo(ox + Math.round(x1 * z) + 0.5, oy + Math.round(y1 * z) + 0.5);
    }
    ctx.lineWidth = 1;
    ctx.setLineDash([]); ctx.strokeStyle = colors.antsBack; ctx.stroke();
    ctx.setLineDash([ANT_DASH, ANT_DASH]); ctx.lineDashOffset = -antPhase; ctx.strokeStyle = colors.ants; ctx.stroke();
    ctx.setLineDash([]);
  }

  let frameRequest = 0;
  /** Command. Draw on the next animation frame (coalesces many changes into one draw). */
  function schedule() {
    if (!frameRequest) frameRequest = requestAnimationFrame(() => { frameRequest = 0; draw(); });
  }
  $effect(() => {
    // Everything the picture depends on: reading it here subscribes the redraw.
    void [doc.rev, ed.frame, doc.layers.map(l => [l.visible, l.opacity]), doc.frames.length, vp.zoom, vp.panX, vp.panY, width, height, colors, ed.selection, ed.floating,
      ed.onion.enabled, ed.onion.before, ed.onion.after, ed.grid, hover, ed.tool, ed.primary, ed.primaryTile, ed.options.size, ed.options.mirrorX, ed.options.mirrorY, ed.tileMode, ed.layerId, ed.playing, antPhase, spaceHeld];
    schedule();
  });
  $effect(() => {
    if (!ed.selection) return;
    const timer = setInterval(() => { antPhase = (antPhase + 1) % (2 * ANT_DASH); }, ANT_SPEED_MS);
    return () => clearInterval(timer);
  });

  // MiniMap thumbnail, refreshed after edits settle a little.
  const THUMB_DELAY_MS = 120;  // coalesce a stroke's many changes into one thumbnail
  $effect(() => {
    void [doc.rev, ed.frame, doc.layers.map(l => l.visible)];
    const timer = setTimeout(() => { toCanvas(sprite, ed.flatten(), doc.width, doc.height); thumb = sprite.toDataURL(); }, THUMB_DELAY_MS);
    return () => clearTimeout(timer);
  });

  // -- Input ------------------------------------------------------------------------

  /** Query. The tool in effect: Alt picks colours, Space pans. */
  function effectiveTool() {
    if (spaceHeld) return "pan";
    if (altHeld && !["select", "wand", "move"].includes(ed.tool)) return "picker";
    return ed.tool;
  }

  /** Query. The canvas pixel under a pointer event. */
  function pixelAt(event) {
    const box = wrap.getBoundingClientRect();
    return {x: Math.floor((event.clientX - box.left - Math.round(vp.panX)) / vp.zoom), y: Math.floor((event.clientY - box.top - Math.round(vp.panY)) / vp.zoom)};
  }

  const mods = event => ({shift: event.shiftKey, alt: event.altKey, ctrl: event.ctrlKey || event.metaKey});

  /** Command. Press: start a pan or a tool gesture. */
  function down(event) {
    if (stroke || panDrag) return;
    wrap.focus({preventScroll: true});
    event.currentTarget.setPointerCapture(event.pointerId);
    const tool = effectiveTool();
    if (event.button === 1 || tool === "pan") {
      panDrag = {x: event.clientX, y: event.clientY, panX: vp.panX, panY: vp.panY};
      return;
    }
    if (event.button !== 0 && event.button !== 2) return;
    const p = pixelAt(event), saved = ed.tool;
    ed.tool = tool;  // Alt's eyedropper acts for this gesture only
    stroke = beginStroke(ed, p.x, p.y, event.button, mods(event));
    ed.tool = saved;
  }

  /** Command. Pointer motion: hover readout, pan drag or tool gesture. */
  function moveEvent(event) {
    const p = pixelAt(event);
    if (!hover || hover.x !== p.x || hover.y !== p.y) {
      hover = p;
      const inside = p.x >= 0 && p.y >= 0 && p.x < doc.width && p.y < doc.height;
      onhover(inside ? {x: p.x, y: p.y, color: ed.flatten()[p.y * doc.width + p.x]} : null);
    }
    if (panDrag) {
      actions.setViewport({zoom: vp.zoom, panX: panDrag.panX + event.clientX - panDrag.x, panY: panDrag.panY + event.clientY - panDrag.y});
      return;
    }
    if (stroke) {
      for (const e of event.getCoalescedEvents?.() ?? [event]) { const q = pixelAt(e); stroke.move(q.x, q.y, mods(event)); }
    }
  }

  /** Command. Release: finish the gesture. */
  function up() {
    if (panDrag) {  // land on whole pixels after a pan
      actions.setViewport({zoom: vp.zoom, panX: Math.round(vp.panX), panY: Math.round(vp.panY)});
      panDrag = null;
    }
    stroke?.end();
    stroke = null;
  }

  /** Command. Pointer left the view: hide the brush preview. */
  function leave() {
    hover = null;
    onhover(null);
  }

  /** Query. Whether a key event comes from a text field (which then owns the keys). */
  const typing = event => event.target.closest?.("input, textarea, [contenteditable]");
  /** Query. Whether a key event comes from a button, link or menu row, which Space activates. */
  const control = event => event.target.closest?.("button, a, select, summary, [role=option], [role=slider]");

  $effect(() => {
    const keydown = event => {
      if (event.key === "Alt") { altHeld = true; event.preventDefault(); }
      if (event.code === "Space" && !typing(event) && (hover || !control(event))) { spaceHeld = true; event.preventDefault(); }  // over a focused button Space clicks the button, unless the pointer is on the canvas
    };
    const keyup = event => {
      if (event.key === "Alt") altHeld = false;
      if (event.code === "Space") spaceHeld = false;
    };
    const blur = () => { altHeld = false; spaceHeld = false; };
    addEventListener("keydown", keydown);
    addEventListener("keyup", keyup);
    addEventListener("blur", blur);
    return () => { removeEventListener("keydown", keydown); removeEventListener("keyup", keyup); removeEventListener("blur", blur); };
  });

  const CURSORS = {pan: "grab", move: "move", picker: "copy", select: "crosshair", wand: "pointer"};
  const cursor = $derived(panDrag ? "grabbing" : CURSORS[effectiveTool()] ?? "crosshair");
</script>

<div class="view" bind:this={wrap} bind:clientWidth={width} bind:clientHeight={height} tabindex="-1" role="application" aria-label="Sprite canvas"
  style:cursor oncontextmenu={event => event.preventDefault()}>
  <PanZoom bind:this={panzoom} {snapZoom} minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} onviewport={next => (vp = next)}>
    {#snippet children()}
      <canvas bind:this={canvas} style:width="{width}px" style:height="{height}px" onpointerdown={down} onpointermove={moveEvent} onpointerup={up} onpointercancel={up} onpointerleave={leave}></canvas>
    {/snippet}
  </PanZoom>
  <div class="minimap">
    <MiniMap viewport={vp} containerWidth={width} containerHeight={height} worldBounds={{x: 0, y: 0, w: doc.width, h: doc.height}} maxSize={MINIMAP_SIZE}
      onnavigate={(x, y) => actions.setViewport({zoom: vp.zoom, panX: Math.round(width / 2 - x * vp.zoom), panY: Math.round(height / 2 - y * vp.zoom)})}>
      {#snippet children()}
        {#if thumb}<image href={thumb} x="0" y="0" width={doc.width} height={doc.height} style="image-rendering: pixelated" />{/if}
      {/snippet}
    </MiniMap>
  </div>
</div>

<style>
  .view { position: absolute; inset: var(--zero); overflow: hidden; background: var(--canvas); outline: none; }
  canvas { position: absolute; inset: var(--zero); display: block; touch-action: none; }
  /* The overview sits in the view's corner, framed by one line on its two inner sides; its outer sides lie on the view's edges. */
  .minimap { position: absolute; right: var(--zero); bottom: var(--zero); border-top: var(--line-width) solid var(--line); border-left: var(--line-width) solid var(--line);
    --minimap-bg: var(--panel); --minimap-world-fill: transparent; --minimap-world-stroke: var(--strong-line); --minimap-viewport-fill: transparent; --minimap-viewport-stroke: var(--accent);
    --minimap-cursor: crosshair; line-height: var(--zero); }
</style>
