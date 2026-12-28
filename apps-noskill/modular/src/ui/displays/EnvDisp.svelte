<script>
  import { live } from '../../lib/store.svelte.js';
  import { prep } from './util.js';
  let { mod } = $props();
  let canvas;
  const W = 150, H = 54;

  $effect(() => {
    const { a, d, s, r } = mod.params;
    const st = live.st[mod.id];
    if (!canvas) return;
    const ctx = prep(canvas, W, H);
    const wa = Math.pow(a, 0.35), wd = Math.pow(d, 0.35), wh = 0.35, wr = Math.pow(r, 0.35);
    const tot = wa + wd + wh + wr;
    const sc = (W - 8) / tot;
    const x0 = 4, y0 = H - 6, yTop = 6;
    const xa = x0 + wa * sc, xd = xa + wd * sc, xh = xd + wh * sc, xr = xh + wr * sc;
    const ys = y0 - s * (y0 - yTop);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    // exponential-ish attack
    for (let i = 1; i <= 16; i++) { const t = i / 16; ctx.lineTo(x0 + (xa - x0) * t, y0 - (y0 - yTop) * (1 - Math.pow(1 - t, 2.2))); }
    for (let i = 1; i <= 16; i++) { const t = i / 16; ctx.lineTo(xa + (xd - xa) * t, yTop + (ys - yTop) * (1 - Math.exp(-4 * t)) / (1 - Math.exp(-4))); }
    ctx.lineTo(xh, ys);
    for (let i = 1; i <= 20; i++) { const t = i / 20; ctx.lineTo(xh + (xr - xh) * t, ys + (y0 - ys) * (1 - Math.exp(-4 * t)) / (1 - Math.exp(-4))); }
    ctx.strokeStyle = '#3ddc97';
    ctx.stroke();
    ctx.lineTo(xr, y0); ctx.lineTo(x0, y0);
    ctx.fillStyle = 'rgba(61,220,151,0.13)';
    ctx.fill();
    // live marker
    if (st && st.st !== 0) {
      const v = st.v;
      let x;
      if (st.st === 1) x = x0 + v * (xa - x0);
      else if (st.st === 2) x = xa + (s < 1 ? Math.min(1, (1 - v) / Math.max(0.001, 1 - s)) : 1) * (xd - xa);
      else x = xh + (1 - Math.min(1, v / Math.max(0.001, s || v || 1))) * (xr - xh);
      const y = y0 - Math.min(1, v) * (y0 - yTop);
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
    }
  });
</script>

<canvas bind:this={canvas} class="disp" style="width:{W}px;height:{H}px"></canvas>
