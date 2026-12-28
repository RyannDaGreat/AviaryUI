<!-- One gate glyph: a 5 by 5 figure of square pixels (gates/address.js glyphBitmap) in the text colour. -->
<script>
  import {glyphBitmap} from "../game/gates/address.js";

  let {index, lit = true} = $props();
  /** The lit pixels as [x, y] pairs. */
  const pixels = $derived(glyphBitmap(index).flatMap((row, y) => [...row].flatMap((c, x) => c === "#" ? [[x, y]] : [])));
</script>

<svg class="glyph" class:dark={!lit} viewBox="0 0 5 5" shape-rendering="crispEdges" aria-hidden="true">
  {#each pixels as [x, y]}<rect {x} {y} width="1" height="1" />{/each}
</svg>

<style>
  .glyph { width: var(--glyph-size); height: var(--glyph-size); fill: currentColor; flex: none; }
  .glyph.dark { opacity: var(--glyph-dark-opacity); }
</style>
