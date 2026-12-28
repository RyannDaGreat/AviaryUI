<script>
  import { app } from '../lib/store.svelte.js';
  import { ix } from '../lib/interact.svelte.js';

  function stepFor(z) {
    const want = 60 / z;
    const pow = Math.pow(10, Math.floor(Math.log10(want)));
    for (const m of [1, 2, 5, 10]) if (pow * m >= want) return pow * m;
    return pow * 10;
  }
  const ticksH = $derived.by(() => {
    const z = app.view.z, step = stepFor(z);
    const w0 = -app.view.x / z, w1 = (app.vp.w - app.view.x) / z;
    const out = [];
    for (let v = Math.floor(w0 / step) * step; v <= w1; v += step) out.push({ v, p: v * z + app.view.x, major: true });
    for (let v = Math.floor(w0 / (step / 5)) * (step / 5); v <= w1; v += step / 5) out.push({ v, p: v * z + app.view.x, major: false });
    return out;
  });
  const ticksV = $derived.by(() => {
    const z = app.view.z, step = stepFor(z);
    const w0 = -app.view.y / z, w1 = (app.vp.h - app.view.y) / z;
    const out = [];
    for (let v = Math.floor(w0 / step) * step; v <= w1; v += step) out.push({ v, p: v * z + app.view.y, major: true });
    for (let v = Math.floor(w0 / (step / 5)) * (step / 5); v <= w1; v += step / 5) out.push({ v, p: v * z + app.view.y, major: false });
    return out;
  });
  const fmt = (v) => String(Math.round(v * 100) / 100);
</script>

<div class="corner"></div>
<svg class="rh" width="100%" height="22">
  {#each ticksH as t}
    <line x1={t.p} x2={t.p} y1={t.major ? 8 : 16} y2="22" />
    {#if t.major}<text x={t.p + 3} y="10">{fmt(t.v)}</text>{/if}
  {/each}
</svg>
<svg class="rv" width="22" height="100%">
  {#each ticksV as t}
    <line y1={t.p} y2={t.p} x1={t.major ? 8 : 16} x2="22" />
    {#if t.major}<text transform={`translate(10 ${t.p - 3}) rotate(-90)`}>{fmt(t.v)}</text>{/if}
  {/each}
</svg>

<style>
  .corner { grid-column: 1; grid-row: 1; background: #121d29; border-right: 1px solid #26384a; border-bottom: 1px solid #26384a; }
  svg { background: #121d29; display: block; }
  .rh { grid-column: 2; grid-row: 1; border-bottom: 1px solid #26384a; }
  .rv { grid-column: 1; grid-row: 2; border-right: 1px solid #26384a; height: 100%; }
  line { stroke: #4b6178; stroke-width: 1; }
  text { fill: #8196ab; font: 500 9px Inter, system-ui, sans-serif; }
</style>
