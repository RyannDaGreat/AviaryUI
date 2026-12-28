<!--
  Playlist time ruler: bar numbers, the loop region, and seeking. Click or drag moves the playhead (snapped to the snap
  grid); Shift-drag or right-drag sets the loop region and turns it on.
  Props: theme (from readPlaylistTheme).
-->
<script>
  import {app, seek, beginGesture, endGesture} from "../state/app.svelte.js";
  import {view} from "../state/views.svelte.js";
  import {snapTicks, rulerLabels, gridLines} from "./playlistMath.js";
  import {snapTick} from "../model/time.js";
  import {snap} from "./playlistDraw.js";

  let {theme} = $props();

  /** Height in px of a bar tick on the ruler, as a fraction of the ruler's height. */
  const BAR_TICK = 0.5, BEAT_TICK = 0.25;
  /** Text inset after a bar tick, px. */
  const LABEL_INSET = 4;

  let box = $state(), canvas = $state();
  let width = $state(0), height = $state(0);
  let drag = null, frame = 0;

  const grid = $derived(snapTicks(view.snap, app.project.timeSig));

  /** Pure function. Tick under an x on the ruler, snapped to the grid and kept at or after 0. */
  const tickAt = x => Math.max(0, snapTick((x + view.scrollX) / view.zoom, grid));

  /** Command. Draw the ruler: loop band, ticks and bar numbers. */
  function draw() {
    const dpr = window.devicePixelRatio || 1;
    if (!canvas || !width || !height) return;
    const pixelW = Math.round(width * dpr), pixelH = Math.round(height * dpr);
    if (canvas.width !== pixelW || canvas.height !== pixelH) { canvas.width = pixelW; canvas.height = pixelH; }
    const ctx = canvas.getContext("2d"), {color, font} = theme, {zoom, scrollX} = view, {timeSig, loop} = app.project, line = 1 / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = color.panel;
    ctx.fillRect(0, 0, width, height);
    if (loop.end > loop.start) {
      ctx.globalAlpha = loop.enabled ? 1 : 0.45;
      ctx.fillStyle = color.loopBar;
      ctx.fillRect(loop.start * zoom - scrollX, 0, (loop.end - loop.start) * zoom, height);
      ctx.fillStyle = color.accent;
      ctx.fillRect(loop.start * zoom - scrollX, snap(line, dpr), (loop.end - loop.start) * zoom, line * 2);
      ctx.globalAlpha = 1;
    }
    const from = scrollX / zoom, to = (scrollX + width) / zoom;
    for (const {tick, kind} of gridLines(from, to, zoom, timeSig)) {
      if (kind === "step") continue;
      const tall = (kind === "bar" ? BAR_TICK : BEAT_TICK) * height;
      ctx.fillStyle = kind === "bar" ? color.strongLine : color.line;
      ctx.fillRect(snap(tick * zoom - scrollX, dpr), height - tall, line, tall);
    }
    ctx.font = `${font.small}px ${font.family}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color.muted;
    for (const {tick, text} of rulerLabels(from, to, zoom, timeSig)) ctx.fillText(text, tick * zoom - scrollX + LABEL_INSET, height / 2);
    ctx.fillStyle = color.line;  // top and bottom line, shared with the bar above and the clip area below
    ctx.fillRect(0, 0, width, line);
    ctx.fillRect(0, height - line, width, line);
  }
  function requestDraw() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); }

  $effect(() => {
    view.zoom; view.scrollX; width; height; theme; grid;
    const {timeSig, loop} = app.project;
    timeSig.num; timeSig.den; loop.enabled; loop.start; loop.end;
    requestDraw();
  });
  $effect(() => {
    const watch = new ResizeObserver(([entry]) => { width = entry.contentRect.width; height = entry.contentRect.height; });
    watch.observe(box);
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  });

  /** Command. Press: left seeks (Shift sets the loop), right sets the loop. */
  function down(event) {
    if (event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    box.setPointerCapture(event.pointerId);
    const x = event.clientX - box.getBoundingClientRect().left;
    if (event.button === 2 || event.shiftKey) { beginGesture(); drag = {kind: "loop", anchor: tickAt(x)}; }
    else { drag = {kind: "seek", last: null}; seekTo(x); }
  }
  /** Command. Seek to the snapped tick under x when it changed (seeking restarts playback, so skip repeats). */
  function seekTo(x) {
    const tick = tickAt(x);
    if (tick !== drag.last) { drag.last = tick; seek(tick); }
  }
  /** Command. Drag: scrub, or stretch the loop between the anchor and the pointer. */
  function move(event) {
    if (!drag) return;
    const x = event.clientX - box.getBoundingClientRect().left;
    if (drag.kind === "seek") { seekTo(x); return; }
    const tick = tickAt(x), start = Math.min(tick, drag.anchor), end = Math.max(tick, drag.anchor);
    if (end > start) Object.assign(app.project.loop, {start, end, enabled: true});
  }
  /** Command. Release: a loop drag is one undo step. */
  function up() {
    if (drag?.kind === "loop") endGesture();
    drag = null;
  }
</script>

<div class="ruler" bind:this={box} role="slider" tabindex="-1" aria-label="Time ruler" aria-valuemin="0" aria-valuenow={app.position}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} oncontextmenu={event => event.preventDefault()}>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
</div>

<style>
  .ruler { position: absolute; inset: var(--zero); cursor: pointer; touch-action: none; background: var(--panel); }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; }
</style>
