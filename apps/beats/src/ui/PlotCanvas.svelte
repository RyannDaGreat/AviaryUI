<!--
  PlotCanvas: a canvas that fills its box, keeps its pixels sharp (device pixel ratio), reads the theme colours again after
  a theme change, and redraws when what `watch()` reads changes. The caller supplies two functions:
    watch()                              reads every reactive value the drawing uses (so this component can track them)
    draw(ctx, width, height, colors, dpr) paints; colors = {background, line, strongLine, text, muted, accent}
  Props: draw, watch, label (accessible name), height (CSS length, default the plot height), handlers (optional DOM event handlers to put on the box, e.g. {onpointerdown}).
-->
<script>
  import {readColors, readFont} from "./themeProbe.js";

  let {draw, watch, label, height = "var(--plot-height)", handlers = {}} = $props();

  let box = $state(), canvas = $state();
  let width = $state(0), pixelHeight = $state(0);
  let colors = $state(readTokens());
  let frame = 0;

  /** Query. The colours plots use, resolved from the current theme. */
  function readTokens() {
    return {...readColors({background: "var(--background)", panel: "var(--panel)", line: "var(--line)", strongLine: "var(--strong-line)", text: "var(--text)", muted: "var(--muted)", accent: "var(--accent)"}), font: readFont()};
  }

  function paint() {
    if (!canvas || !width || !pixelHeight) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(width * dpr), h = Math.round(pixelHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, width, pixelHeight, colors, dpr);
  }

  $effect(() => {
    watch();
    width; pixelHeight; colors;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(paint);
  });
  $effect(() => {
    const size = new ResizeObserver(([entry]) => { width = entry.contentRect.width; pixelHeight = entry.contentRect.height; });
    size.observe(box);
    const themed = new MutationObserver(() => { colors = readTokens(); });
    themed.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    return () => { size.disconnect(); themed.disconnect(); cancelAnimationFrame(frame); };
  });
</script>

<div class="plot" bind:this={box} style:height role="img" aria-label={label} {...handlers}><canvas bind:this={canvas}></canvas></div>

<style>
  .plot { position: relative; background: var(--background); }
  .plot::after { content: ""; position: absolute; inset: auto var(--zero) var(--zero) var(--zero); height: var(--line-width); background: var(--line); pointer-events: none; }  /* a closing line under the plot */
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; }
</style>
