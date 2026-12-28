<!--
  Automation editor: the curve of the open automation clip under the playlist. Click adds a point, drag moves it (snapped to
  the playlist snap; Alt drags freely), right-click removes it. The vertical axis is the parameter's own range in its own
  units. Each drag is one undo step. Props: theme (from readPlaylistTheme).
-->
<script>
  import {app, edit, beginGesture, endGesture} from "../state/app.svelte.js";
  import {view} from "../state/views.svelte.js";
  import {targetSpec, targetLabel} from "../state/automation.js";
  import {fromNormal, formatValue} from "../model/specs.js";
  import {automationValueAt} from "../model/project.js";
  import {snapTick, formatPosition} from "../model/time.js";
  import {snapTicks, gridLines, rulerLabels} from "./playlistMath.js";
  import {snap} from "./playlistDraw.js";
  import {withAlpha} from "./themeProbe.js";

  let {theme} = $props();

  /** Width in px of the left gutter that holds the axis values. */
  const AXIS_WIDTH = 56;
  /** Padding in px around the plot: top and bottom keep the end points fully visible. */
  const PLOT_PAD = {top: 12, bottom: 12, right: 12};
  /** Point radius in px, and the pointer distance in px that grabs a point. */
  const POINT_RADIUS = 4, POINT_GRAB = 9;
  /** Horizontal lines of the value grid, as fractions of the range. */
  const VALUE_LINES = [0, 0.25, 0.5, 0.75, 1];
  /** Fill alpha under the curve. */
  const FILL_ALPHA = 0.16;
  /** Line width of the curve in px. */
  const CURVE_WIDTH = 1.5;

  const clip = $derived(app.project.clips.find(each => each.id === view.editorClipId && each.type === "automation"));
  const automation = $derived(clip && app.project.automations.find(each => each.id === clip.ref));
  const spec = $derived(automation && targetSpec(app.project, automation.target));
  const grid = $derived(snapTicks(view.snap, app.project.timeSig));

  let box = $state(), canvas = $state();
  let width = $state(0), height = $state(0);
  let drag = null, frame = 0;
  let hover = $state(null);  // {tick, value}: the point or the position under the pointer

  /** Pure function. Plot rectangle {x, y, w, h} inside the canvas. */
  const plot = () => ({x: AXIS_WIDTH, y: PLOT_PAD.top, w: width - AXIS_WIDTH - PLOT_PAD.right, h: height - PLOT_PAD.top - PLOT_PAD.bottom});
  /** Pure function. Pixel of a tick/value inside the plot. */
  const toPixel = (tick, value) => { const p = plot(); return {x: p.x + tick / clip.length * p.w, y: p.y + (1 - value) * p.h}; };
  /** Pure function. Tick and value under a pixel (value 0..1, tick snapped unless `free`, both kept inside the plot). */
  function fromPixel(x, y, free) {
    const p = plot(), raw = (x - p.x) / p.w * clip.length;
    return {tick: Math.min(clip.length, Math.max(0, free ? Math.round(raw) : snapTick(raw, grid))), value: Math.min(1, Math.max(0, 1 - (y - p.y) / p.h))};
  }
  /** Query. Text for a value 0..1 in the parameter's units. */
  const valueText = value => formatValue(spec, fromNormal(spec, value));

  /** Command. Draw the editor canvas. */
  function draw() {
    const dpr = window.devicePixelRatio || 1;
    if (!canvas || !width || !height || !clip || !automation || !spec) return;
    const pixelW = Math.round(width * dpr), pixelH = Math.round(height * dpr);
    if (canvas.width !== pixelW || canvas.height !== pixelH) { canvas.width = pixelW; canvas.height = pixelH; }
    const ctx = canvas.getContext("2d"), {color, font} = theme, p = plot(), line = 1 / dpr, points = automation.points;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = color.background;
    ctx.fillRect(0, 0, width, height);
    ctx.font = `${font.small}px ${font.family}`;
    ctx.textBaseline = "middle";
    const localZoom = p.w / clip.length;
    for (const {tick, kind} of gridLines(0, clip.length, localZoom, app.project.timeSig)) {
      ctx.fillStyle = {bar: color.gridBar, beat: color.gridBeat, step: color.gridStep}[kind];
      ctx.fillRect(snap(p.x + tick * localZoom, dpr), p.y, line, p.h);
    }
    ctx.fillStyle = color.muted;
    for (const {tick, text} of rulerLabels(0, clip.length, localZoom, app.project.timeSig)) ctx.fillText(text, p.x + tick * localZoom + 3, p.y - PLOT_PAD.top / 2 + 1);
    for (const level of VALUE_LINES) {
      const y = snap(p.y + (1 - level) * p.h, dpr);
      ctx.fillStyle = level === 0 || level === 1 ? color.strongLine : color.gridBeat;
      ctx.fillRect(p.x, y, p.w, line);
      if (level === 0 || level === 0.5 || level === 1) { ctx.fillStyle = color.muted; ctx.textAlign = "right"; ctx.fillText(valueText(level), AXIS_WIDTH - 6, y); ctx.textAlign = "left"; }
    }
    if (!points.length) return;
    const color2 = automation.color, first = toPixel(points[0].tick, points[0].value);
    ctx.beginPath();
    ctx.moveTo(p.x, first.y);
    for (const point of points) { const at = toPixel(point.tick, point.value); ctx.lineTo(at.x, at.y); }
    ctx.lineTo(p.x + p.w, toPixel(clip.length, automationValueAt(points, clip.length)).y);
    ctx.strokeStyle = color2; ctx.lineWidth = CURVE_WIDTH; ctx.stroke();
    ctx.lineTo(p.x + p.w, p.y + p.h); ctx.lineTo(p.x, p.y + p.h); ctx.closePath();
    ctx.fillStyle = withAlpha(color2, FILL_ALPHA); ctx.fill();
    for (const point of points) {
      const at = toPixel(point.tick, point.value), active = hover && hover.tick === point.tick && hover.value === point.value;
      ctx.beginPath(); ctx.arc(at.x, at.y, active ? POINT_RADIUS + 1 : POINT_RADIUS, 0, 2 * Math.PI);
      ctx.fillStyle = active ? color.text : color2; ctx.fill();
      ctx.strokeStyle = color.background; ctx.lineWidth = 1; ctx.stroke();
    }
  }
  function requestDraw() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); }

  $effect(() => {
    if (!clip || !automation) return;
    clip.length; automation.color; automation.name; spec; hover; width; height; theme; grid;
    for (const point of automation.points) { point.tick; point.value; }
    requestDraw();
  });
  $effect(() => {
    if (!box) return;
    const watch = new ResizeObserver(([entry]) => { width = entry.contentRect.width; height = entry.contentRect.height; });
    watch.observe(box);
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  });
  $effect(() => { if (view.editorClipId && !clip) view.editorClipId = null; });  // the clip was deleted or undone away

  /** Query. The point nearest the pointer within the grab distance, or undefined. */
  function pointAt(x, y) {
    const near = automation.points.map(point => ({point, at: toPixel(point.tick, point.value)})).filter(({at}) => Math.hypot(at.x - x, at.y - y) <= POINT_GRAB);
    return near.sort((a, b) => Math.hypot(a.at.x - x, a.at.y - y) - Math.hypot(b.at.x - x, b.at.y - y))[0]?.point;
  }
  const local = event => { const rect = box.getBoundingClientRect(); return {x: event.clientX - rect.left, y: event.clientY - rect.top}; };

  /** Command. Press: grab a point, or add one at the pointer and drag it; right button removes. */
  function down(event) {
    const {x, y} = local(event), found = pointAt(x, y);
    if (event.button === 2) { if (found) edit(() => { automation.points = automation.points.filter(point => point !== found); }); return; }
    if (event.button !== 0) return;
    event.preventDefault();
    box.setPointerCapture(event.pointerId);
    beginGesture();
    let point = found;
    if (!point) {
      automation.points.push(fromPixel(x, y, event.altKey));
      point = automation.points.at(-1);
      automation.points.sort((a, b) => a.tick - b.tick);
    }
    drag = {point};
    hover = {tick: point.tick, value: point.value};
  }
  /** Command. Drag the grabbed point; without a drag, show what is under the pointer. */
  function move(event) {
    const {x, y} = local(event);
    if (!drag) { const found = pointAt(x, y); hover = found ? {tick: found.tick, value: found.value} : fromPixel(x, y, true); return; }
    Object.assign(drag.point, fromPixel(x, y, event.altKey));
    automation.points.sort((a, b) => a.tick - b.tick);
    hover = {tick: drag.point.tick, value: drag.point.value};
  }
  /** Command. Release: the drag is one undo step. */
  function up() { if (drag) { drag = null; endGesture(); } }

  /** Command. Rename the automation (one undo step). */
  function rename(event) {
    const name = event.currentTarget.value.trim();
    if (!name) { event.currentTarget.value = automation.name; return; }
    if (name !== automation.name) edit(() => { automation.name = name; });
  }
  const targetText = $derived(targetLabel(app.project, automation.target));
  const readout = $derived(hover && spec ? `${formatPosition(hover.tick, app.project.timeSig)} ${valueText(hover.value)}` : "");
</script>

{#if clip && automation}
  <div class="theme-toolbar" aria-label="Automation bar">
    <label class="bar-field"><input aria-label="Automation name" value={automation.name} onchange={rename} /></label>
    <span class="bar-text target">{automation.name === targetText ? "" : targetText}</span>  <!-- the target shows only when the clip name no longer says it -->
    <span class="joined-control bar-readout sq-6" role="status" aria-label="Value under the pointer">{readout}</span>
    <button class="icon-button theme-control" type="button" aria-label="Close automation editor" onclick={() => { view.editorClipId = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  {#if spec}
    <div class="plot" bind:this={box} role="application" aria-label="Automation curve" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}
      onpointerleave={() => { if (!drag) hover = null; }} oncontextmenu={event => event.preventDefault()}>
      <canvas bind:this={canvas} aria-hidden="true"></canvas>
    </div>
  {:else}
    <div class="plot missing">This automation points at something that was deleted.</div>
  {/if}
{/if}

<style>
  .target { flex: none; width: calc(8 * var(--toolbar-step)); }  /* a fixed column, so the readout never moves */
  .plot { position: relative; height: var(--automation-body-height); flex: none; margin-top: calc(-1 * var(--line-width)); background: var(--background); cursor: crosshair; touch-action: none; }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; }
  .missing { display: flex; align-items: center; padding: var(--zero) var(--text-inset); color: var(--muted); cursor: default; }
</style>
