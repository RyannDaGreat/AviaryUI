<script>
  import { live } from '../../lib/store.svelte.js';
  import { euclidPattern } from '../../lib/defs.js';
  import { prep } from './util.js';
  let { mod } = $props();
  let canvas;
  const S = 112;

  $effect(() => {
    const { steps, hits, rot } = mod.params;
    const cur = live.st[mod.id]?.step ?? -1;
    if (!canvas) return;
    const ctx = prep(canvas, S, S);
    const pat = euclidPattern(steps, hits, rot);
    const n = pat.length, c = S / 2, R = S / 2 - 11;
    ctx.strokeStyle = 'rgba(255,210,63,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(c, c, R, 0, 7); ctx.stroke();
    // polygon of hits
    const pts = [];
    for (let i = 0; i < n; i++) if (pat[i]) { const a = (i / n) * Math.PI * 2 - Math.PI / 2; pts.push([c + R * Math.cos(a), c + R * Math.sin(a)]); }
    if (pts.length > 1) {
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
      ctx.fillStyle = 'rgba(255,210,63,0.10)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,63,0.45)'; ctx.stroke();
    }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = c + R * Math.cos(a), y = c + R * Math.sin(a);
      ctx.beginPath();
      ctx.arc(x, y, pat[i] ? 4.2 : 2.2, 0, 7);
      ctx.fillStyle = i === cur ? '#fff' : pat[i] ? '#ffd23f' : '#3b4a66';
      ctx.fill();
      if (i === cur) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.stroke(); ctx.lineWidth = 1; }
    }
    ctx.fillStyle = '#c9d6ea';
    ctx.font = '600 11px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`E(${Math.min(hits, steps)},${steps})`, c, c + 4);
  });
</script>

<canvas bind:this={canvas} class="disp" style="width:{S}px;height:{S}px"></canvas>
