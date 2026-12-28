<script>
  /**
   * The navigator: the whole timeline in one strip, with a window showing what the lanes display. Drag the window to
   * pan, drag its left or right edge to zoom, click outside it to centre it there. (The model is SvelteLib's
   * HorizontalViewport navigator; the lanes themselves draw from the session's view, see README.)
   */
  import {session} from "../state.svelte.js";
  import {drawOverview} from "./waveform.js";
  import {laneStyle} from "./lane.js";
  import {grab} from "./pure.js";

  const OVERVIEW_ALPHA = 0.7;
  let canvas = $state(), width = $state(0), height = $state(0), cursor = $state("pointer"), cache = null;

  const extent = $derived(session.extent);
  /** Pure function. Navigator x of a timeline sample. @example toX(50, 100, 200) // 100 */
  const toX = (t, total, px) => t / total * px;
  const windowX = $derived([toX(session.view.start, extent, width), toX(session.view.start + session.laneWidth / session.view.scale, extent, width)]);

  $effect(() => {
    const project = session.project, total = extent, w = width, h = height;
    session.family; session.mode;
    if (!canvas || !w) return;
    const dpr = devicePixelRatio, style = laneStyle(canvas);
    cache = document.createElement("canvas");
    cache.width = Math.round(w * dpr); cache.height = Math.round(h * dpr);
    const ctx = cache.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = OVERVIEW_ALPHA;
    drawOverview(ctx, project.tracks, total, w, h, style.muted);
    paint();
  });
  $effect(() => { windowX; session.playhead; session.selection; paint(); });

  /** Command. Draws the cached overview, then the window, selection and playhead over it. */
  function paint() {
    if (!canvas || !cache || !width) return;
    const dpr = devicePixelRatio, style = laneStyle(canvas), ctx = canvas.getContext("2d");
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = style.panel; ctx.fillRect(0, 0, width, height);
    ctx.drawImage(cache, 0, 0, width, height);
    const {start, end} = session.selection;
    if (end > start) { ctx.globalAlpha = style.selectionAlpha * 2; ctx.fillStyle = style.accent; ctx.fillRect(toX(start, extent, width), 0, Math.max(1, toX(end - start, extent, width)), height); ctx.globalAlpha = 1; }
    const [a, b] = windowX;
    ctx.globalAlpha = style.selectionAlpha; ctx.fillStyle = style.text; ctx.fillRect(a, 0, Math.max(1, b - a), height); ctx.globalAlpha = 1;
    ctx.fillStyle = style.text;
    ctx.fillRect(Math.round(a), 0, 1, height); ctx.fillRect(Math.round(Math.max(a, b - 1)), 0, 1, height);
    ctx.fillStyle = session.recording ? style.recording : style.accent;
    ctx.fillRect(Math.round(toX(session.playhead, extent, width)), 0, 1, height);
  }

  /** Command. Starts a drag on the window (pan), one of its edges (zoom), or the strip (centre the window there). */
  function down(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    const box = canvas.getBoundingClientRect(), scaleX = extent / width, at = e => (e.clientX - box.left) * scaleX;
    const [a, b] = windowX, kind = grab(event.clientX - box.left, [a, b]);
    const visible = session.laneWidth / session.view.scale;
    let offset = at(event) - session.view.start;
    if (kind === "outside") { offset = visible / 2; session.setView(at(event) - offset, session.view.scale); }
    canvas.setPointerCapture(event.pointerId);
    const move = e => {
      const t = Math.max(0, at(e));
      if (kind === "left") session.zoomTo(Math.min(t, session.view.start + visible - 1), session.view.start + visible);
      else if (kind === "right") session.zoomTo(session.view.start, Math.max(t, session.view.start + 1));
      else session.setView(t - offset, session.view.scale);
    };
    const up = () => { canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerup", up); };
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
  }
  /** Command. Cursor by what the pointer is over. */
  function hover(event) {
    const kind = grab(event.clientX - canvas.getBoundingClientRect().left, windowX);
    cursor = kind === "left" || kind === "right" ? "ew-resize" : kind === "inside" ? "grab" : "pointer";
  }
</script>

<canvas bind:this={canvas} bind:clientWidth={width} bind:clientHeight={height} style:cursor onpointerdown={down} onpointermove={hover} aria-label="Navigator"></canvas>

<style>
  canvas { display: block; width: var(--full); height: var(--full); }
</style>
