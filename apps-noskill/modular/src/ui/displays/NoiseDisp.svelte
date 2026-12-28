<script>
  import { live } from '../../lib/store.svelte.js';
  import { prep } from './util.js';
  let { mod } = $props();
  let canvas;
  const W = 130, H = 34;
  $effect(() => {
    const lv = live.levels[mod.id];
    if (!canvas) return;
    const ctx = prep(canvas, W, H);
    const on = lv && lv[0] > 0;
    ctx.strokeStyle = on ? '#ff9a3c' : '#4a5a74';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < W; x += 2) {
      const a = on ? (Math.random() * 0.9 + 0.1) * (H / 2 - 3) : 2;
      ctx.moveTo(x, H / 2 - a); ctx.lineTo(x, H / 2 + a);
    }
    ctx.stroke();
  });
</script>

<canvas bind:this={canvas} class="disp" style="width:{W}px;height:{H}px"></canvas>
