<script>
  import { live, S } from '../../lib/store.svelte.js';
  import { getFrame } from '../../dsp/wavetables.js';
  import { prep } from './util.js';
  let { mod } = $props();
  let canvas;
  const W = 150, H = 50;
  const buf = new Float32Array(150);

  $effect(() => {
    const bank = mod.params.bank | 0;
    let pos = mod.params.pos;
    const st = live.st[mod.id];
    if (st && typeof st.pos === 'number') pos = st.pos;
    if (!canvas) return;
    const ctx = prep(canvas, W, H);
    ctx.fillStyle = '#0a121c';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,154,60,0.15)';
    ctx.beginPath(); ctx.moveTo(0, H / 2 + 0.5); ctx.lineTo(W, H / 2 + 0.5); ctx.stroke();
    // faint neighbours for a "3D" feel
    for (const [off, a] of [[-0.12, 0.12], [0.12, 0.12]]) {
      const pp = Math.min(1, Math.max(0, pos + off));
      getFrame(bank, pp, buf, W);
      ctx.strokeStyle = `rgba(255,154,60,${a})`;
      ctx.beginPath();
      for (let x = 0; x < W; x++) { const y = H / 2 - buf[x] * (H / 2 - 5); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
    getFrame(bank, pos, buf, W);
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = 0; x < W; x++) { const y = H / 2 - buf[x] * (H / 2 - 5); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.lineWidth = 1;
  });
</script>

<canvas bind:this={canvas} class="disp" style="width:{W}px;height:{H}px"></canvas>
