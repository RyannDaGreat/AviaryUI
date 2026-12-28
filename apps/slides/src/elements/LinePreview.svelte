<!--
  LinePreview — a short line drawn in a menu row or trigger: its dash style and the end it shows (for the line-end menus).
  Props: dash (a DASHES value), end (an ENDS value at the right end, or null).
-->
<script>
  import {dashArray} from "../lib/render/paint.js";
  let {dash = "solid", end = null} = $props();
  const W = 48, H = 12, STROKE = 2;  // preview box (units) and line width: a line readable at menu-row height
</script>

<svg class="line-preview" viewBox="0 0 {W} {H}" aria-hidden="true">
  <line x1="2" y1={H / 2} x2={end && end !== "none" ? W - 8 : W - 2} y2={H / 2} stroke-width={STROKE} stroke-dasharray={dashArray({dash, width: STROKE})} />
  {#if end === "triangle"}<path d="M{W - 10} 1L{W - 1} {H / 2}L{W - 10} {H - 1}Z" />
  {:else if end === "arrow"}<path class="open" d="M{W - 9} 1.5L{W - 2} {H / 2}L{W - 9} {H - 1.5}" stroke-width={STROKE} />
  {:else if end === "oval"}<circle cx={W - 5} cy={H / 2} r="4" />
  {:else if end === "diamond"}<path d="M{W - 10} {H / 2}L{W - 5} 1L{W} {H / 2}L{W - 5} {H - 1}Z" />{/if}
</svg>

<style>
  .line-preview { width: var(--preview-line-width); height: var(--preview-line-height); stroke: currentColor; fill: currentColor; flex: none; overflow: visible; }
  .open { fill: none; }
</style>
