<!--
  A three-digit red seven-segment counter (crevasses left, seconds), drawn pixel by pixel (sevenseg.js).
  Props: value (number), label (accessible name)
-->
<script>
  import {DIGIT_W, DIGIT_H, digitPaths, counterText} from "./sevenseg.js";

  let {value, label} = $props();
  const DIGITS = 3;
  const text = $derived(counterText(value));
  const paths = $derived(digitPaths(text));
</script>

<span class="counter" role="timer" aria-label="{label}: {text}">
  <svg width={DIGITS * DIGIT_W} height={DIGIT_H} viewBox="0 0 {DIGITS * DIGIT_W} {DIGIT_H}" shape-rendering="crispEdges" aria-hidden="true">
    <rect width={DIGITS * DIGIT_W} height={DIGIT_H} class="bg" />
    <path d={paths.dim} class="dim" />
    <path d={paths.lit} class="lit" />
  </svg>
</span>

<style>
  .counter { --edge: 1px; --led-bg: #000000; --led-on: #ff0000; --led-off: #2a0000;
    display: block; padding: var(--edge); box-shadow: var(--r-bevel-thin-in); background: var(--r-face); line-height: 0; }
  svg { display: block; }
  .bg { fill: var(--led-bg); }
  .lit { fill: var(--led-on); }
  .dim { fill: var(--led-off); }
  :global([data-skin="pebble"]) .counter { --led-bg: #ffffff; --led-on: #000000; --led-off: #ffffff; box-shadow: inset 0 0 0 1px #000000; }
  :global([data-skin="floexb"]) .counter { --led-off: #3a0a0a; }
</style>
