<!--
  A panel display: a canvas painted from the module's ui() payload (scope, spectrum, ring, curve, meter), or text lines.
  The canvas backing store follows the rack zoom and device pixel ratio, so traces stay sharp when zoomed in.
-->
<script>
  import {PAINTERS} from "../lib/draw.js";

  const MAX_BACKING_SCALE = 4;  // canvas memory grows with the square of this; beyond 4x the trace is already sharper than the screen

  let {kind, data, zoom = 1, theme = ""} = $props();

  let canvas = $state(), box = $state({w: 0, h: 0});
  let colors = null;

  /** Query. Theme colours for the painters, read from CSS tokens. */
  function readColors(el) {
    const s = getComputedStyle(el), v = name => s.getPropertyValue(name).trim();
    return {bg: v("--display-bg"), grid: v("--display-grid"), trace: v("--display-trace"), trace2: v("--display-trace-2"), text: v("--text"),
      dim: v("--muted"), hot: v("--display-hot"), fill: v("--display-fill")};
  }

  $effect(() => { theme; if (canvas) colors = readColors(canvas); });

  $effect(() => {
    if (!canvas || !PAINTERS[kind] || !box.w) return;
    const scale = Math.min(MAX_BACKING_SCALE, (window.devicePixelRatio || 1) * zoom);
    const bw = Math.round(box.w * scale), bh = Math.round(box.h * scale);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    colors ??= readColors(canvas);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(bw / box.w, 0, 0, bh / box.h, 0, 0);
    PAINTERS[kind](ctx, box.w, box.h, data, colors);
  });
</script>

{#if kind === "text"}
  <div class="text" role="status">{#each data ?? [] as line}<div>{line}</div>{/each}</div>
{:else}
  <div class="frame" bind:clientWidth={box.w} bind:clientHeight={box.h}><canvas bind:this={canvas} aria-hidden="true"></canvas></div>
{/if}

<style>
  .frame { width: var(--full); height: var(--full); position: relative; overflow: hidden; }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; }
  .text { width: var(--full); height: var(--full); display: flex; flex-direction: column; align-items: center; justify-content: center; background: var(--display-bg);
    color: var(--display-trace); font-family: var(--font-code); font-size: var(--display-text-size); line-height: 1.2; white-space: nowrap; overflow: hidden; }
</style>
