<!--
  EditorCanvas: the level drawn under SvelteLib's PanZoom (wheel/trackpad pan, ctrl-wheel and pinch zoom about the
  pointer), with the MiniMap in the corner. Pointer strokes go to the Editor; middle-drag or Space-drag pans.
-->
<script module>
  const FIT_MARGIN = 0.9;  // a fitted level leaves 10% of the view free, like PanZoom's zoomToFit
  const START_MAX_ZOOM = 3;  // a level opens no closer than this, so its shape still reads

  /**
   * Pure function. The viewport that shows a level. "whole": all of it, centred. "start": as big as the level's height
   * allows (at most START_MAX_ZOOM, never smaller than "whole"), from the left edge, centred vertically.
   *
   * @param {"whole"|"start"} mode
   * @returns {{zoom: number, panX: number, panY: number}} - pan in view px
   *
   * @example fitView("whole", 1000, 500, 500, 250) // {zoom: 1.8, panX: 50, panY: 25}
   * @example fitView("start", 1000, 500, 4000, 250) // {zoom: 1.8, panX: 50, panY: 25}
   */
  export function fitView(mode, viewW, viewH, levelW, levelH) {
    const whole = Math.min(viewW / levelW, viewH / levelH) * FIT_MARGIN;
    const zoom = mode === "whole" ? whole : Math.max(whole, Math.min(START_MAX_ZOOM, (viewH / levelH) * FIT_MARGIN));
    const panX = mode === "whole" || levelW * zoom <= viewW ? (viewW - levelW * zoom) / 2 : viewW * (1 - FIT_MARGIN) / 2;
    return {zoom, panX, panY: (viewH - levelH * zoom) / 2};
  }
</script>

<script>
  import {onMount} from "svelte";
  import PanZoom from "../lib/PanZoom.svelte";
  import MiniMap from "../lib/MiniMap.svelte";
  import {TILE} from "../game/constants.js";
  import {drawLayer, drawEditorEntities, drawPlatform, entitySprite, visibleTiles} from "../game/render.js";
  import {drawBackground} from "../game/backgrounds.js";
  import {entityRect, ENTITY_BY_TYPE, makeEntity} from "../game/entities.js";
  import {levelThumbnail} from "./minimap.js";

  /** editor: Editor state; art: createArt(); grid: show tile grid; panning: Space held (App tracks it); onready(actions): PanZoom actions; onplayfrom(tile): Alt + click */
  let {editor, art, grid = true, panning = false, onready, onviewport, onplayfrom} = $props();

  const INACTIVE_ALPHA = 0.35;  // layers other than the one being edited, while editing back or front
  const GHOST_ALPHA = 0.55;  // the brush preview under the pointer
  const MINIMAP_MAX = 280;  // px: the minimap's longest side (a long, low level is still a readable strip)
  const GRID_ALPHA = 0.12;  // the tile grid is a hint under the art, not a pattern over it
  const GRID_MIN_ZOOM = 0.75;  // below this zoom the grid lines would be denser than every 12 px: hidden
  /* No zoom limits of our own (PanZoom's defaults stop at 0.01 and 1e6, which a very wide level reaches). The one bound: a zoom of 0 has no inverse, so pointer
     positions could not be turned back into tiles; EPSILON is far below the zoom that fits the widest level a layer can hold (about 5e-7). */
  const MIN_ZOOM = Number.EPSILON, MAX_ZOOM = Infinity;
  const FPS_FRAME = 60;  // animation steps per second, like the game

  let canvas = $state();
  let host = $state();
  let width = $state(0), height = $state(0);
  let viewport = $state({zoom: 2, panX: 0, panY: 0});
  const pz = {actions: null};  // PanZoom actions, set once from the template (not reactive on purpose: written during render)
  let colors = {};
  let thumb = $state("");
  let pan = $state(null);  // {x, y} while dragging the view

  /** Query. The theme colours the canvas chrome uses, read from the CSS tokens. */
  function readColors() {
    const style = getComputedStyle(document.documentElement);
    const get = name => style.getPropertyValue(name).trim();
    colors = {canvas: get("--canvas"), line: get("--line"), strong: get("--strong-line"), accent: get("--accent"), text: get("--text")};
  }

  /** Query. The tile under a pointer event, unclamped. */
  function tileAt(event) {
    const r = canvas.getBoundingClientRect();
    const wx = (event.clientX - r.left - viewport.panX) / viewport.zoom, wy = (event.clientY - r.top - viewport.panY) / viewport.zoom;
    return {x: Math.floor(wx / TILE), y: Math.floor(wy / TILE)};
  }

  /** Command. Pointer down: a stroke, or a pan drag (middle button, Space held). */
  function down(event) {
    canvas.setPointerCapture(event.pointerId);
    autoFit = null;
    if (event.button === 1 || panning) { pan = {x: event.clientX, y: event.clientY}; event.preventDefault(); return; }
    if (event.button !== 0 && event.button !== 2) return;
    const t = tileAt(event);
    if (event.altKey && event.button === 0) { onplayfrom?.(t); return; }  // Alt + click: play from this tile
    if (editor.tool === "select" && !editorHit(t) && event.button === 0) { pan = {x: event.clientX, y: event.clientY}; editor.selectedId = null; return; }
    editor.strokeStart(t.x, t.y, event.button);
  }

  /** Query. Whether a tile has an entity (the select tool pans on empty space). */
  function editorHit(t) {
    return editor.level.entities.some(e => { const r = entityRect(e); return t.x >= r.x && t.x < r.x + r.w && t.y >= r.y && t.y < r.y + r.h; });
  }

  /** Command. Pointer move: hover, stroke, pan. */
  function move(event) {
    if (pan) {
      pz.actions.setViewport({zoom: viewport.zoom, panX: viewport.panX + event.clientX - pan.x, panY: viewport.panY + event.clientY - pan.y});
      pan = {x: event.clientX, y: event.clientY};
      return;
    }
    const t = tileAt(event);
    const inside = t.x >= 0 && t.y >= 0 && t.x < editor.level.width && t.y < editor.level.height;
    editor.hover = inside ? t : null;
    if (inside) editor.lastHover = t;
    if (editor.stroke) editor.strokeMove(Math.max(0, Math.min(editor.level.width - 1, t.x)), Math.max(0, Math.min(editor.level.height - 1, t.y)));
  }

  /** Command. Pointer up: finish the stroke or the pan. */
  function up(event) {
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    pan = null;
    editor.strokeEnd();
  }

  let autoFit = null;  // "whole" | "start" while the view is fitted and stays so as its size settles or changes, until the user pans or zooms

  /**
   * Command. Fits the whole level in the view (animated), or with animated = false in the given mode. Stays fitted as the
   * view's size changes until the user moves the view.
   *
   * @param {boolean} [animated] - glide to the whole-level fit
   * @param {"whole"|"start"} [mode] - "start": the level's height fills the view, from the left edge (where the Start is)
   */
  export function fit(animated = true, mode = "whole") {
    autoFit = mode;
    if (!pz.actions || !width || !height) return;  // applied by the size effect below once the view has a size
    const level = {w: editor.level.width * TILE, h: editor.level.height * TILE};
    if (animated) { pz.actions.zoomToFit({x: 0, y: 0, ...level}); return; }
    pz.actions.setViewport(fitView(mode, width, height, level.w, level.h));
  }
  $effect(() => { void width; void height; if (autoFit && pz.actions && width && height) fit(false, autoFit); });  // panes settle after layout: refit

  /** Command. Centres the view on a world point, keeping the zoom. */
  export function centerOn(wx, wy) {
    autoFit = null;
    pz.actions.setViewport({zoom: viewport.zoom, panX: width / 2 - wx * viewport.zoom, panY: height / 2 - wy * viewport.zoom});
  }

  /** Command. Zooms about the view's centre by a factor. */
  export function zoomBy(factor) { autoFit = null; pz.actions.zoomTo(viewport.zoom * factor); }

  /** Query. The level tile at the centre of the view (for Play from here without a pointer). */
  export function centerTile() {
    return {x: Math.floor((width / 2 - viewport.panX) / viewport.zoom / TILE), y: Math.floor((height / 2 - viewport.panY) / viewport.zoom / TILE)};
  }

  /** Command (draws). One editor frame. */
  function draw(time) {
    if (!canvas || !width) return;
    const dpr = devicePixelRatio;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) { canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); }
    const ctx = canvas.getContext("2d");
    const level = editor.level;
    const {zoom, panX, panY} = viewport;
    const frame = Math.floor((time / 1000) * FPS_FRAME);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = colors.canvas; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const lw = level.width * TILE * zoom, lh = level.height * TILE * zoom;
    ctx.save();
    ctx.beginPath(); ctx.rect(Math.round(panX * dpr), Math.round(panY * dpr), Math.round(lw * dpr), Math.round(lh * dpr)); ctx.clip();
    ctx.setTransform(zoom * dpr, 0, 0, zoom * dpr, 0, 0);
    drawBackground(ctx, level.theme, -panX / zoom, -panY / zoom, width / zoom, height / zoom, time / 1000);
    ctx.setTransform(zoom * dpr, 0, 0, zoom * dpr, panX * dpr, panY * dpr);
    const rect = visibleTiles({x: -panX / zoom, y: -panY / zoom, w: width / zoom, h: height / zoom}, level.width, level.height);
    const size = {w: level.width, h: level.height, theme: level.theme};
    const dimOthers = editor.layer !== "main";
    const pass = (layer, body) => { ctx.globalAlpha = dimOthers && editor.layer !== layer ? INACTIVE_ALPHA : 1; body(); ctx.globalAlpha = 1; };
    pass("back", () => drawLayer(ctx, art, level.layers.back, size, "back", rect, frame));
    pass("main", () => drawLayer(ctx, art, level.layers.main, size, "main", rect, frame));
    pass("main", () => drawEditorEntities(ctx, art, level, frame, {path: colors.accent, line: 1 / zoom}));
    pass("front", () => drawLayer(ctx, art, level.layers.front, size, "front", rect, frame));
    drawGhost(ctx, zoom);
    ctx.restore();
    drawChrome(ctx, dpr, rect);
  }

  /** Command (draws). The brush preview under the pointer and the rectangle preview, in world px. */
  function drawGhost(ctx, zoom) {
    const r = editor.rectPreview;
    if (r) {
      ctx.globalAlpha = GHOST_ALPHA;
      if (editor.brush.kind === "tile" && editor.tool !== "erase") {
        const size = {w: editor.level.width, h: editor.level.height, theme: editor.level.theme};
        const cells = new Array(editor.level.width * editor.level.height);
        for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) cells[y * editor.level.width + x] = editor.brush.id;
        drawLayer(ctx, art, cells, size, editor.layer, r, 0);
      }
      ctx.globalAlpha = 1;
      return;
    }
    const h = editor.hover;
    if (!h || editor.stroke || !["paint", "rect", "fill"].includes(editor.tool)) return;
    ctx.globalAlpha = GHOST_ALPHA;
    if (editor.brush.kind === "tile") art.drawTile(ctx, editor.brush.id, editor.level.theme, editor.layer, h.x * TILE, h.y * TILE, () => false, 0);
    else if (editor.brush.id === "platform") drawPlatform(ctx, art, h.x * TILE, h.y * TILE + TILE / 2, ENTITY_BY_TYPE.platform.props.find(p => p.key === "width").default * TILE);
    else {
      const probe = {...makeEntity(editor.brush.id, h.x, h.y, 0), dir: "right"};  // every prop at its default (a key or door needs its colour to name its sprite)
      const er = entityRect(probe);
      const {name} = entitySprite(probe);
      art.drawSprite(ctx, name, (er.x + er.w / 2) * TILE, (h.y + 1) * TILE, {index: 0});
    }
    ctx.globalAlpha = 1;
    void zoom;
  }

  /** Command (draws). Grid, level outline, hover cell, selection and rectangle frames, crisp in device px. */
  function drawChrome(ctx, dpr, rect) {
    const {zoom, panX, panY} = viewport;
    const level = editor.level;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sx = x => Math.round((panX + x * TILE * zoom) * dpr), sy = y => Math.round((panY + y * TILE * zoom) * dpr);
    const box = (x0, y0, x1, y1, color) => { ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.strokeRect(sx(x0) + 0.5, sy(y0) + 0.5, sx(x1) - sx(x0) - 1, sy(y1) - sy(y0) - 1); };
    if (grid && zoom >= GRID_MIN_ZOOM) {
      ctx.globalAlpha = GRID_ALPHA;
      ctx.fillStyle = colors.text;
      for (let x = rect.x0; x <= rect.x1 + 1; x++) ctx.fillRect(sx(x), sy(rect.y0), 1, sy(rect.y1 + 1) - sy(rect.y0));
      for (let y = rect.y0; y <= rect.y1 + 1; y++) ctx.fillRect(sx(rect.x0), sy(y), sx(rect.x1 + 1) - sx(rect.x0), 1);
      ctx.globalAlpha = 1;
    }
    box(0, 0, level.width, level.height, colors.strong);
    const sel = editor.selected;
    if (sel) { const r = entityRect(sel); box(r.x, r.y, r.x + r.w, r.y + r.h, colors.accent); box(r.x - 1 / (TILE * zoom) * 0, r.y, r.x + r.w, r.y + r.h, colors.accent); }
    const pr = editor.rectPreview;
    if (pr) box(pr.x0, pr.y0, pr.x1 + 1, pr.y1 + 1, colors.accent);
    else if (editor.hover) box(editor.hover.x, editor.hover.y, editor.hover.x + 1, editor.hover.y + 1, colors.accent);
  }

  /** Command. Moves the view so a minimap click lands in the centre. */
  function minimapPointer(event) {
    if (event.type === "pointermove" && !event.buttons) return;
    const svg = event.currentTarget.querySelector("svg");
    const [vx, vy, vw, vh] = svg.getAttribute("viewBox").split(/\s+/).map(Number);
    const r = svg.getBoundingClientRect();
    centerOn(vx + ((event.clientX - r.left) / r.width) * vw, vy + ((event.clientY - r.top) / r.height) * vh);
  }

  let thumbQueued = false;
  $effect(() => {  // the minimap picture follows edits, at most once a frame
    void editor.version;
    if (thumbQueued) return;
    thumbQueued = true;
    requestAnimationFrame(() => { thumbQueued = false; thumb = levelThumbnail(art, editor.level); });
  });

  onMount(() => {
    readColors();
    const observer = new MutationObserver(readColors);
    observer.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    let raf = requestAnimationFrame(function loop(time) { draw(time); raf = requestAnimationFrame(loop); });
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  });
</script>

<div class="editor-canvas" bind:this={host} bind:clientWidth={width} bind:clientHeight={height} onwheel={() => { autoFit = null; }}>
  <PanZoom mouseWheelZooms minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} onviewport={vp => { viewport = vp; onviewport?.(vp); }}>
    {#snippet children(vp, panActions)}
      {(pz.actions = panActions, onready?.(panActions), "")}
      <canvas bind:this={canvas} class:panning={panning || pan} class:select={editor.tool === "select"}
        onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}
        onpointerleave={() => { if (!editor.stroke) editor.hover = null; }}
        oncontextmenu={event => event.preventDefault()} aria-label="Level canvas"></canvas>
    {/snippet}
  </PanZoom>
  <!-- svelte-ignore a11y_no_static_element_interactions (pointer-only navigation aid; the keyboard pans with the arrow keys) -->
  <div class="minimap" onpointerdown={minimapPointer} onpointermove={minimapPointer} aria-label="Minimap">
    <MiniMap viewport={viewport} containerWidth={width} containerHeight={height} worldBounds={{x: 0, y: 0, w: editor.level.width * TILE, h: editor.level.height * TILE}} maxSize={MINIMAP_MAX}>
      {#snippet children()}
        {#if thumb}<image href={thumb} x="0" y="0" width={editor.level.width * TILE} height={editor.level.height * TILE} preserveAspectRatio="none" style="image-rendering: pixelated" />{/if}
      {/snippet}
    </MiniMap>
  </div>
</div>

<style>
  .editor-canvas { position: relative; width: var(--full); height: var(--full); overflow: hidden; background: var(--canvas); }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; cursor: crosshair; touch-action: none; }
  canvas.select { cursor: default; }
  canvas.panning { cursor: grab; }
  /* The minimap sits in the corner, flush with the pane's edges: its left and top lines are its only frame. */
  .minimap { position: absolute; right: var(--zero); bottom: var(--zero); line-height: var(--zero); border-left: var(--line-width) solid var(--line); border-top: var(--line-width) solid var(--line); cursor: pointer;
    --minimap-bg: var(--canvas); --minimap-world-fill: transparent; --minimap-world-stroke: var(--strong-line); --minimap-viewport-fill: color-mix(in srgb, var(--accent) 12%, transparent); --minimap-viewport-stroke: var(--accent); }
</style>
