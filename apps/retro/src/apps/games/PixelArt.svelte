<!--
  A pixel-art glyph as inline SVG: character rows and a palette (see pixels.js), one-bit dithered on Pebble.
  Props: rows (string[]), palette ({char: "#rrggbb"}), mono (boolean)
-->
<script>
  import {parseSprite, spritePaths} from "./pixels.js";

  let {rows, palette, mono = false} = $props();
  const sprite = $derived(parseSprite(rows, palette));
  const paths = $derived(spritePaths(sprite, mono));
</script>

<svg width={sprite.w} height={sprite.h} viewBox="0 0 {sprite.w} {sprite.h}" shape-rendering="crispEdges" aria-hidden="true">
  {#each paths as path (path.color)}<path d={path.d} fill={path.color} />{/each}
</svg>

<style>
  svg { display: block; }
</style>
