<script>
  /**
   * The time ruler: ticks and times that adapt to the zoom (down to single samples), the selection, the playhead.
   * Click moves the playhead (and keeps playing from there); drag selects that time on every track.
   */
  import {session} from "../state.svelte.js";
  import * as act from "../actions.js";
  import {laneStyle} from "./lane.js";
  let canvas = $state(), width = $state(0), height = $state(0);
  const LABEL_SPACING = 90;  // px: fewest pixels between labelled ticks so "1:23.456" labels never touch
  const MINOR_PER_MAJOR = 5;
  const NICE = [1, 2, 5];

  /**
   * Pure function. The smallest 1-2-5 step (seconds) whose ticks are at least `minPx` apart at `pxPerSecond`.
   *
   * @example tickStep(100, 90) // 1
   * @example tickStep(3000, 90) // 0.05
   */
  export function tickStep(pxPerSecond, minPx) {
    for (let exp = -7; exp < 6; exp++) for (const n of NICE) { const step = n * 10 ** exp; if (step * pxPerSecond >= minPx) return step; }
    return 10 ** 6;
  }
  /**
   * Pure function. A tick time as text with as many decimals as the step needs.
   *
   * @example tickText(83.5, 0.5) // "1:23.5"
   * @example tickText(5, 1) // "0:05"
   */
  export function tickText(seconds, step) {
    const decimals = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));
    const m = Math.floor(seconds / 60), s = (seconds - m * 60).toFixed(decimals);
    return `${m}:${s.padStart(decimals ? decimals + 3 : 2, "0")}`;
  }

  $effect(() => {
    const {start: viewStart, scale} = session.view, rate = session.rate, sel = session.selection, playhead = session.playhead;
    session.family; session.mode;
    if (!canvas || !width) return;
    const dpr = devicePixelRatio;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d"), s = laneStyle(canvas);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = s.panel; ctx.fillRect(0, 0, width, height);
    const xOf = t => (t - viewStart) * scale;
    if (sel.end > sel.start) { ctx.globalAlpha = s.selectionAlpha; ctx.fillStyle = s.accent; ctx.fillRect(xOf(sel.start), 0, xOf(sel.end) - xOf(sel.start), height); ctx.globalAlpha = 1; }
    const pxPerSecond = scale * rate, step = tickStep(pxPerSecond, LABEL_SPACING), minor = step / MINOR_PER_MAJOR;
    const first = Math.floor(viewStart / rate / minor), last = Math.ceil((viewStart + width / scale) / rate / minor);
    ctx.font = s.font; ctx.textBaseline = "top";
    for (let k = first; k <= last; k++) {
      const seconds = k * minor, x = Math.round(xOf(seconds * rate)), major = k % MINOR_PER_MAJOR === 0;
      ctx.fillStyle = major ? s.strong : s.line;
      ctx.fillRect(x, major ? height / 2 : height * 3 / 4, 1, height);
      if (major) { ctx.fillStyle = s.muted; ctx.fillText(tickText(seconds, step), x + s.handle / 2, s.handle / 2); }
    }
    const px = xOf(playhead);
    ctx.fillStyle = session.recording ? s.recording : s.text;
    ctx.beginPath(); ctx.moveTo(px - s.handle, height / 2); ctx.lineTo(px + s.handle, height / 2); ctx.lineTo(px, height); ctx.fill();
  });

  /** Command. Click to move the playhead, drag to select a time range on every track. */
  function down(event) {
    if (event.button !== 0) return;
    event.stopPropagation();
    const box = canvas.getBoundingClientRect(), t0 = Math.max(0, Math.round(session.tOf(event.clientX - box.left)));
    let moved = false;
    canvas.setPointerCapture(event.pointerId);
    const move = e => {
      moved = true;
      const t = Math.max(0, Math.round(session.tOf(e.clientX - box.left)));
      session.selection = {start: Math.min(t0, t), end: Math.max(t0, t), tracks: session.project.tracks.map(tr => tr.id), labels: true};
    };
    const up = () => {
      canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerup", up);
      if (moved) { if (!session.playing) session.playhead = session.selection.start; return; }
      session.selection = {...session.selection, start: t0, end: t0};
      session.playhead = t0;
      if (session.playing) { act.stop(); act.play(); }
    };
    canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerup", up);
  }
</script>

<canvas bind:this={canvas} bind:clientWidth={width} bind:clientHeight={height} onpointerdown={down} aria-label="Time ruler"></canvas>

<style>
  canvas { display: block; width: var(--full); height: var(--full); cursor: pointer; }
</style>
