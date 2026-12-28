<!--
  CurvesEditor — the curves effect of one clip: a bar of channel tabs (Y master, R, G, B) and a reset, over a square
  plot drawing the channel's curve (sampled with engine/effects.js curveLut, the renderer's own spline) on the viewer
  picture's histogram. Press empty space to add a point and drag it; drag a point to move it; double-click a point or drag
  it out of the plot to delete it. Escape during a drag puts it back. The clip's first curves effect is created by the
  first edit (one undo step). Usage: <CurvesEditor clipId={id} />
-->
<script module>
  const chosen = $state({channel: "master"});  // the open channel tab, shared by every curves editor and kept across clips
</script>

<script>
  import {onMount} from "svelte";
  import {curveLut} from "../../engine/effects.js";
  import {cancelPreview} from "../../store.svelte.js";
  import {viewerState} from "../viewerState.svelte.js";
  import {histogramBins} from "../scopes/scopeMath.js";
  import {throttleDelay} from "../scopes/scopeMath.js";
  import {storedParam, previewValue, setValue} from "./edit.js";
  import {addPoint, movePoint, removePoint, nearestPoint, isIdentityCurve, MIN_POINTS} from "./curves.js";
  import {crisp} from "../scopes/scopeDraw.js";

  let {clipId} = $props();

  const CHANNELS = [
    {id: "master", letter: "Y", name: "Master", token: "--curve-master", bins: 3},
    {id: "r", letter: "R", name: "Red", token: "--curve-red", bins: 0},
    {id: "g", letter: "G", name: "Green", token: "--curve-green", bins: 1},
    {id: "b", letter: "B", name: "Blue", token: "--curve-blue", bins: 2},
  ];
  const SAMPLE = {width: 128, height: 72};  // histogram readback: 9k pixels give a smooth 256-bin shape in well under a millisecond
  const HISTOGRAM_INTERVAL = 1000 / 15;  // ms between histogram refreshes: follows playback without stealing the viewer's frames
  const HIT_PX = 8;  // CSS px around a point that grab it: a fingertip-sized target on a small plot
  const DELETE_PX = 24;  // CSS px a point must be dragged outside the plot before it is deleted on release
  const POINT_PX = 4;  // CSS px half-side of a point's square
  const GRID_DIVISIONS = 4;  // quarter lines: shadows, midtones, highlights

  const target = $derived({clipId, effectType: "curves", key: "curves", label: "Curve"});
  const curves = $derived(storedParam(target));
  const channel = $derived(CHANNELS.find(entry => entry.id === chosen.channel));
  const points = $derived(curves[channel.id]);

  let root = $state(), box = $state(), canvas = $state();
  let size = $state({width: 0, height: 0});  // canvas CSS size
  let bins = $state(null);  // [red, green, blue, luma] Uint32Array(256) of the viewer picture
  let drag = null;  // {index, base, removing}
  let hover = $state(-1);
  let timer = 0, lastRead = 0;

  /**
   * Pure function. The plot square inside a canvas of CSS size (w, h): centred, inset so edge points stay whole.
   *
   * @param {number} w
   * @param {number} h
   * @param {number} inset
   * @returns {{x: number, y: number, side: number}}
   *
   * @example plotSquare(300, 200, 10) // {x: 60, y: 10, side: 180}
   */
  function plotSquare(w, h, inset) {
    const side = Math.max(1, Math.min(w, h) - 2 * inset);
    return {x: Math.round((w - side) / 2), y: Math.round((h - side) / 2), side: Math.round(side)};
  }

  /** Query. The plot square of the current canvas (CSS px). */
  const plot = () => plotSquare(size.width, size.height, POINT_PX + 1);

  /** Query. A pointer position in curve units (x right, y up), unclamped. */
  function toCurve(event) {
    const rect = canvas.getBoundingClientRect(), {x, y, side} = plot();
    return [(event.clientX - rect.left - x) / side, 1 - (event.clientY - rect.top - y) / side];
  }

  /** Query. CSS px the pointer lies outside the plot (0 inside). */
  function outside(event) {
    const rect = canvas.getBoundingClientRect(), {x, y, side} = plot();
    const px = event.clientX - rect.left, py = event.clientY - rect.top;
    return Math.max(x - px, px - (x + side), y - py, py - (y + side), 0);
  }

  /** Command. Writes this channel's points transiently (drag) or as one undo step. */
  const write = (next, final) => (final ? setValue(target, {...curves, [channel.id]: next}, "Edit curve") : previewValue(target, {...curves, [channel.id]: next}));

  /** Command. Press: grab the nearest point, or add one under the pointer and grab it. */
  function down(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    canvas.focus({preventScroll: true});
    const [x, y] = toCurve(event);
    let index = nearestPoint(points, x, y, HIT_PX / plot().side), base = points;
    if (index < 0) ({points: base, index} = addPoint(points, Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))));
    canvas.setPointerCapture(event.pointerId);
    drag = {index, base, removing: false, moved: base !== points};
    if (drag.moved) write(base, false);
  }

  /** Command. Drag: move the grabbed point; far outside the plot it is marked for deletion. */
  function move(event) {
    if (!drag) {
      const [x, y] = toCurve(event);
      hover = nearestPoint(points, x, y, HIT_PX / plot().side);
      return;
    }
    const [x, y] = toCurve(event);
    drag.removing = drag.base.length > MIN_POINTS && outside(event) > DELETE_PX;
    drag.moved = true;
    write(drag.removing ? removePoint(drag.base, drag.index) : movePoint(drag.base, drag.index, x, y), false);
  }

  /** Command. Release: one commit for the whole drag (a press that only added a point commits it too). */
  function up() {
    if (!drag) return;
    const finished = drag;
    drag = null;
    if (finished.moved) write(points, true);
  }

  /** Command. Escape during a drag restores the curve from before it. */
  function key(event) {
    if (event.key !== "Escape" || !drag) return;
    event.preventDefault();
    event.stopPropagation();
    drag = null;
    cancelPreview();
  }

  /** Command. Double-click on a point deletes it. */
  function doubleClick(event) {
    const [x, y] = toCurve(event);
    const index = nearestPoint(points, x, y, HIT_PX / plot().side);
    if (index >= 0 && points.length > MIN_POINTS) write(removePoint(points, index), true);
  }

  /** Command. Reads the viewer picture's histogram (throttled). */
  function readHistogram() {
    timer = 0;
    lastRead = performance.now();
    const rgba = viewerState.compositor?.readScope(SAMPLE.width, SAMPLE.height);
    bins = rgba ? histogramBins(rgba) : null;
  }

  $effect(() => {
    void viewerState.frameVersion;
    if (!timer) timer = setTimeout(readHistogram, throttleDelay(lastRead, performance.now(), HISTOGRAM_INTERVAL));
  });

  /** Command. Paints the plot: background, histogram, grid, identity, curve, points. */
  function draw() {
    if (!canvas || !size.width) return;
    const ratio = devicePixelRatio, ctx = canvas.getContext("2d");
    canvas.width = Math.round(size.width * ratio);
    canvas.height = Math.round(size.height * ratio);
    const style = getComputedStyle(root);
    const token = name => style.getPropertyValue(name).trim();
    const {x, y, side} = plot();
    const X = u => (x + u * side) * ratio, Y = v => (y + (1 - v) * side) * ratio, line = ratio;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = token("--curve-plot");
    ctx.fillRect(X(0), Y(1), side * ratio, side * ratio);

    if (bins) {
      const channelBins = bins[channel.bins];
      const tallest = Math.max(1, ...channelBins.slice(1, -1));  // the clipped ends would flatten every other bin
      ctx.fillStyle = token(channel.token);
      ctx.globalAlpha = Number(token("--curve-histogram-alpha"));
      ctx.beginPath();
      ctx.moveTo(X(0), Y(0));
      channelBins.forEach((count, i) => ctx.lineTo(X(i / (channelBins.length - 1)), Y(Math.min(1, count / tallest))));
      ctx.lineTo(X(1), Y(0));
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = token("--curve-grid");
    ctx.lineWidth = line;
    ctx.beginPath();
    for (let i = 0; i <= GRID_DIVISIONS; i++) {
      const u = i / GRID_DIVISIONS;
      ctx.moveTo(crisp(X(u), line), crisp(Y(0), line)); ctx.lineTo(crisp(X(u), line), crisp(Y(1), line));
      ctx.moveTo(crisp(X(0), line), crisp(Y(u), line)); ctx.lineTo(crisp(X(1), line), crisp(Y(u), line));
    }
    ctx.stroke();
    ctx.setLineDash([2 * line, 2 * line]);
    ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(1), Y(1)); ctx.stroke();
    ctx.setLineDash([]);

    const samples = curveLut(points, Math.max(2, Math.round(side)));
    ctx.strokeStyle = token(channel.token);
    ctx.beginPath();
    samples.forEach((v, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i / (samples.length - 1)), Y(v)));
    ctx.stroke();

    const half = POINT_PX * ratio;
    points.forEach(([u, v], i) => {
      const cx = Math.round(X(u)), cy = Math.round(Y(v));
      ctx.fillStyle = i === hover ? token(channel.token) : token("--curve-plot");
      ctx.fillRect(cx - half, cy - half, 2 * half, 2 * half);
      ctx.strokeStyle = token(channel.token);
      ctx.strokeRect(cx - half + line / 2, cy - half + line / 2, 2 * half - line, 2 * half - line);
    });
  }

  $effect(() => {
    void [points, bins, size.width, size.height, hover, chosen.channel];
    draw();
  });

  onMount(() => {
    const resize = new ResizeObserver(([entry]) => { size = {width: entry.contentRect.width, height: entry.contentRect.height}; });
    resize.observe(box);
    const theme = new MutationObserver(draw);  // plot colours follow the theme
    theme.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    return () => { resize.disconnect(); theme.disconnect(); clearTimeout(timer); };
  });
</script>

<div class="curves" bind:this={root}>
  <div class="theme-toolbar" aria-label="Curve channels">
    {#each CHANNELS as entry}
      <button class="theme-control theme-tab sq-1 tab-{entry.id}" class:active={chosen.channel === entry.id} type="button" aria-pressed={chosen.channel === entry.id}
        aria-label={entry.name} title={entry.name} onclick={() => chosen.channel = entry.id}>{entry.letter}</button>
    {/each}
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Reset curve" disabled={isIdentityCurve(points)}
      onclick={() => write([[0, 0], [1, 1]], true)}><iconify-icon icon="mdi:restore"></iconify-icon></button>
  </div>
  <div class="box" bind:this={box}>
    <canvas bind:this={canvas} class:grab={hover >= 0} tabindex="-1" aria-label="{channel.name} curve"
      onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onpointerleave={() => { if (!drag) hover = -1; }}
      ondblclick={doubleClick} onkeydown={key}></canvas>
  </div>
</div>

<style>
  .curves {
    --curve-plot: var(--canvas);
    --curve-grid: var(--line);
    --curve-master: var(--text);
    --curve-red: #ff5a50; --curve-green: #4ee07c; --curve-blue: #4a8cff;  /* channel colours, bright on the dark plot (the scopes' own) */
    --curve-histogram-alpha: 0.22;  /* the picture's histogram stays behind the curve */
    display: flex; flex-direction: column; min-height: var(--zero); height: var(--full);
  }
  :global(:root[data-theme="light"]) .curves { --curve-red: #d8322c; --curve-green: #1f9447; --curve-blue: #2459d6; --curve-grid: var(--strong-line); }
  .tab-r { color: var(--curve-red); }
  .tab-g { color: var(--curve-green); }
  .tab-b { color: var(--curve-blue); }
  .box { position: relative; flex: 1; min-height: var(--zero); background: var(--panel); }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); cursor: crosshair; outline: none; touch-action: none; }
  canvas.grab { cursor: grab; }
</style>
