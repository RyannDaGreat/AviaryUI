<!--
  A 16 x 16 pixel-map icon as crisp inline SVG (see icons.js). oneBit draws it in black and white (Pebble).
  Props: rows (string[] pixel map), oneBit (boolean)
-->
<script>
  import {mapPaths, ICON_PX} from "./icons.js";

  let {rows, oneBit = false} = $props();
  const paths = $derived(mapPaths(rows, oneBit));
</script>

<svg width={ICON_PX} height={ICON_PX} viewBox="0 0 {ICON_PX} {ICON_PX}" shape-rendering="crispEdges" aria-hidden="true">
  {#each paths as path}<path fill={path.fill} d={path.d} />{/each}
</svg>
