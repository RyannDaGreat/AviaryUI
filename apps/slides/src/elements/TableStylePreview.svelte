<!--
  TableStylePreview — a small 3 x 4 table drawn in a table style preset (fills and grid lines as TableView draws them),
  for the style gallery. Props: style (a table's style object), theme.
-->
<script>
  import {resolveColor} from "../lib/model/themes.js";
  import {cellBoxes, cellLook, tableLines} from "./table-model.js";

  let {style, theme} = $props();
  const W = 60, H = 40, ROWS = 4, COLS = 3;  // preview box (units) and grid: small enough for a gallery tile
  const LINE_SCALE = 0.5;  // preset line widths are slide units for a full-size table; halved so they read at preview size
  const el = $derived({w: W, h: H, cols: Array(COLS).fill(1), rows: Array.from({length: ROWS}, () => ({h: 1, cells: Array.from({length: COLS}, () => ({}))})), style});
</script>

<svg class="table-preview" viewBox="-1 -1 {W + 2} {H + 2}" aria-hidden="true">
  <rect x="0" y="0" width={W} height={H} fill={theme.colors.background} />
  {#each cellBoxes(el) as b}
    {@const look = cellLook(el, b.r, b.c)}
    {#if look.fill}<rect x={b.x} y={b.y} width={b.w} height={b.h} fill={resolveColor(look.fill, theme)} />{/if}
    <rect x={b.x + b.w * 0.2} y={b.y + b.h * 0.42} width={b.w * 0.5} height={b.h * 0.16} fill={resolveColor(look.color ?? "text", theme)} opacity={look.b ? 0.9 : 0.45} />
  {/each}
  {#each tableLines(el) as l}<line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={resolveColor(l.color, theme)} stroke-width={l.width * LINE_SCALE} />{/each}
</svg>

<style>
  .table-preview { width: var(--full); height: auto; display: block; }
</style>
