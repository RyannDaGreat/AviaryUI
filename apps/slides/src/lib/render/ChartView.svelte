<!--
  ChartView — a chart element drawn as crisp SVG from the pure layout in model/chart.js: theme colours (series take
  accent1..accent6 unless they name a colour) and the theme's body font. Used everywhere a slide is drawn.
-->
<script>
  import {getContext} from "svelte";
  import {chartLayout} from "../model/chart.js";
  import {resolveColor, resolveFont} from "../model/themes.js";
  import {fontStack} from "../model/fonts.js";

  let {el} = $props();
  const ctx = getContext("slide");
  const items = $derived(chartLayout(el, el.w, el.h));
  const font = $derived(fontStack(resolveFont("body", ctx.theme)));
  /** Query (reads the theme). A model colour as CSS. @param {string} c */
  const color = c => resolveColor(c, ctx.theme) ?? "none";
</script>

<svg class="chart" width={el.w} height={el.h} viewBox="0 0 {el.w} {el.h}" font-family={font} aria-hidden="true">
  {#each items as it}
    {#if it.type === "rect"}<rect x={it.x} y={it.y} width={Math.max(0, it.w)} height={Math.max(0, it.h)} rx={it.rx ?? 0} fill={color(it.fill)} />
    {:else if it.type === "line"}<line x1={it.x1} y1={it.y1} x2={it.x2} y2={it.y2} stroke={color(it.stroke)} stroke-width={it.width} />
    {:else if it.type === "path"}<path d={it.d} fill={color(it.fill)} fill-opacity={it.opacity ?? 1} stroke={it.stroke ? color(it.stroke) : "none"} stroke-width={it.width ?? 0} stroke-linejoin="round" stroke-linecap="round" />
    {:else if it.type === "circle"}<circle cx={it.cx} cy={it.cy} r={it.r} fill={color(it.fill)} stroke={color(it.stroke)} stroke-width={it.width} />
    {:else if it.type === "text"}<text x={it.x} y={it.y} font-size={it.size} fill={color(it.fill)} text-anchor={it.anchor} dominant-baseline="central" font-weight={it.weight ?? 400}>{it.text}</text>
    {/if}
  {/each}
</svg>

<style>
  .chart { position: absolute; inset: var(--zero); overflow: visible; display: block; }
</style>
