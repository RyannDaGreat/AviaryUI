<script>
  import { live } from '../../lib/store.svelte.js';
  import { prep } from './util.js';
  let { mod } = $props();
  let canvas;
  const W = 250, H = 112;

  $effect(() => {
    const st = live.st[mod.id];
    const floor = mod.params.floor;
    if (!canvas) return;
    const ctx = prep(canvas, W, H);
    ctx.fillStyle = '#071018';
    ctx.fillRect(0, 0, W, H);
    const xf = (f) => (Math.log(f / 20) / Math.log(1000)) * W;
    ctx.strokeStyle = 'rgba(77,225,232,0.14)';
    ctx.fillStyle = 'rgba(160,190,220,0.5)';
    ctx.font = '8px ui-monospace, Menlo, Consolas, monospace';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) { const x = Math.round(xf(f)) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let d = 0; d > floor; d -= 20) { const y = Math.round((d / floor) * (H - 12)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    for (const [f, t] of [[100, '100'], [1000, '1k'], [10000, '10k']]) ctx.fillText(t, xf(f) + 2, H - 2);
    if (!st) return;
    const mag = st.mag, n = mag.length;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(77,225,232,0.85)');
    grad.addColorStop(1, 'rgba(77,225,232,0.05)');
    ctx.beginPath();
    ctx.moveTo(0, H - 12);
    for (let x = 0; x < W; x++) {
      const i = Math.min(n - 1, Math.floor((x / W) * n));
      const db = Math.max(floor, Math.min(0, mag[i]));
      ctx.lineTo(x, (db / floor) * (H - 12));
    }
    ctx.lineTo(W, H - 12);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#4de1e8';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
</script>

<canvas bind:this={canvas} class="disp" style="width:{W}px;height:{H}px"></canvas>
