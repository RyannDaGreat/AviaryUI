<!-- Glyph: a wave or effect picture (glyphs.js) as a small SVG, stroked in the current colour or a given one. -->
<script>
  import {glyphPath} from "./glyphs.js";

  let {glyph, colour = "currentColor"} = $props();
  const BOX = {w: 16, h: 10, pad: 1};  // viewBox units: a 16:10 picture with room for the stroke
</script>

<svg class="glyph" viewBox="0 0 {BOX.w} {BOX.h}" aria-hidden="true"><path d={glyphPath(glyph, BOX.pad, BOX.pad, BOX.w - 2 * BOX.pad, BOX.h - 2 * BOX.pad)} stroke={colour} /></svg>

<style>
  :global(:root) { --glyph-width: calc(var(--toolbar-height) * 0.45); --glyph-stroke: 1.4; }  /* a glyph is a bit under half a square wide; stroke in viewBox units */
  .glyph { width: var(--glyph-width); aspect-ratio: 16 / 10; flex: none; overflow: visible; }
  path { fill: none; stroke-width: var(--glyph-stroke); stroke-linejoin: round; stroke-linecap: round; }
</style>
