<!--
  Screen: the FLOE-8 display, a 160x120 canvas scaled by the largest whole number that fits its box (crisp pixels),
  or scaled down to fit when even 1x is too big. Pointer and wheel events go to the running cart's mouse().
-->
<script>
  import {onMount} from "svelte";
  import {runner} from "../runner.svelte.js";
  import {SCREEN_W, SCREEN_H} from "../machine/spec.js";

  let {label = "Game screen", fit = "integer"} = $props();  // fit: "integer" (whole-number scale) or "fill" (largest scale)
  let box, canvas, width = $state(0), height = $state(0);

  const scale = $derived.by(() => {
    const largest = Math.min(width / SCREEN_W, height / SCREEN_H);
    if (largest <= 0) return 1;
    return fit === "integer" && largest >= 1 ? Math.floor(largest) : largest;
  });

  onMount(() => runner.attach(canvas));
</script>

<div class="screen-box" bind:this={box} bind:clientWidth={width} bind:clientHeight={height}>
  <canvas bind:this={canvas} width={SCREEN_W} height={SCREEN_H} aria-label={label} tabindex="-1"
    style:width="{SCREEN_W * scale}px" style:height="{SCREEN_H * scale}px"
    onpointermove={event => runner.pointer(event, canvas)} onpointerdown={event => { canvas.focus(); runner.pointer(event, canvas); }}
    onpointerup={event => runner.pointer(event, canvas)} oncontextmenu={event => event.preventDefault()}
    onwheel={event => { if (runner.machine) { event.preventDefault(); runner.wheel(event); } }}></canvas>
  {#if runner.state === "paused"}<div class="paused" role="status">Paused<span>press Enter to resume</span></div>{/if}
</div>

<style>
  .screen-box { position: relative; flex: 1; min-width: var(--zero); min-height: var(--zero); display: grid; place-items: center; overflow: hidden; background: var(--screen-surround); }
  .paused { position: absolute; inset: var(--zero); display: grid; place-content: center; justify-items: center; gap: var(--space-small); background: var(--pause-dim); color: #ffffff; font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); pointer-events: none; }
  .paused span { color: #c8ccd6; font-size: var(--font-size-small); }
  canvas { image-rendering: pixelated; display: block; outline: none; }
</style>
