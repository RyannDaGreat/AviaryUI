<script>
  import { layoutChart } from '../lib/charts.js'
  import { fontCss } from '../lib/resolve.js'
  let { el, theme, prog = 1 } = $props()
  const prims = $derived(layoutChart(el, theme, prog))
  const ff = $derived(fontCss('body', theme))
</script>

<svg width={el.w} height={el.h} viewBox="0 0 {el.w} {el.h}" style="overflow:visible;display:block" font-family={ff}>
  {#each prims as p, i (i)}
    {#if p.k === 'rect'}
      <rect x={p.x} y={p.y} width={Math.max(0, p.w)} height={Math.max(0, p.h)} rx={p.rx || 0} fill={p.fill} />
    {:else if p.k === 'line'}
      <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={p.stroke} stroke-opacity={p.op ?? 1} stroke-width={p.sw} />
    {:else if p.k === 'text'}
      <text x={p.x} y={p.y} font-size={p.size} fill={p.fill} text-anchor={p.anchor} font-weight={p.bold ? 700 : 400} transform={p.rot ? `rotate(${p.rot} ${p.x} ${p.y})` : undefined}>{p.t}</text>
    {:else if p.k === 'path'}
      <path d={p.d} fill={p.fill} fill-opacity={p.op ?? 1} stroke={p.stroke} stroke-width={p.sw} stroke-linecap={p.cap || 'butt'} stroke-linejoin="round" />
    {:else if p.k === 'circle'}
      <circle cx={p.x} cy={p.y} r={p.r} fill={p.fill} stroke={p.stroke} stroke-width={p.sw} />
    {/if}
  {/each}
</svg>
