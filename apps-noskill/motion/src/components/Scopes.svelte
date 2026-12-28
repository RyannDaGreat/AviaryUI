<script>
  import { onMount } from 'svelte';
  import { S } from '../lib/store.svelte.js';
  import { player } from '../lib/engine.js';

  let wave = $state(), hist = $state();
  const SW = 96, SH = 54, WH = 90;
  let tmp, tctx, last = 0;

  function compute() {
    if (!wave || !player.canvas) return;
    const now = performance.now();
    if (S.playing && now - last < 140) return;
    last = now;
    if (!tmp) { tmp = document.createElement('canvas'); tmp.width = SW; tmp.height = SH; tctx = tmp.getContext('2d', { willReadFrequently: true }); }
    try { tctx.drawImage(player.canvas, 0, 0, SW, SH); } catch (e) { return; }
    const d = tctx.getImageData(0, 0, SW, SH).data;
    // RGB parade
    const g = wave.getContext('2d');
    const W = SW * 3;
    const img = g.createImageData(W, WH);
    const acc = new Uint16Array(W * WH);
    const hr = new Uint32Array(64), hg = new Uint32Array(64), hb = new Uint32Array(64);
    for (let y = 0; y < SH; y++) {
      for (let x = 0; x < SW; x++) {
        const i = (y * SW + x) * 4;
        for (let c = 0; c < 3; c++) {
          const v = d[i + c];
          const row = WH - 1 - Math.round((v / 255) * (WH - 1));
          acc[row * W + c * SW + x]++;
        }
        hr[d[i] >> 2]++; hg[d[i + 1] >> 2]++; hb[d[i + 2] >> 2]++;
      }
    }
    for (let k = 0; k < acc.length; k++) {
      const a = acc[k];
      if (!a) continue;
      const c = Math.floor((k % W) / SW);
      const I = Math.min(255, 70 + a * 55);
      const o = k * 4;
      img.data[o] = c === 0 ? I : 40; img.data[o + 1] = c === 1 ? I : 40; img.data[o + 2] = c === 2 ? I : 40; img.data[o + 3] = 255;
    }
    // fill empty with dark + grid
    for (let k = 0; k < acc.length; k++) { if (!acc[k]) { const o = k * 4; img.data[o] = 10; img.data[o + 1] = 14; img.data[o + 2] = 22; img.data[o + 3] = 255; } }
    g.putImageData(img, 0, 0);
    g.strokeStyle = 'rgba(255,255,255,0.14)';
    g.lineWidth = 1;
    for (const f of [0.25, 0.5, 0.75]) { g.beginPath(); g.moveTo(0, WH * f); g.lineTo(W, WH * f); g.stroke(); }
    g.beginPath(); g.moveTo(SW, 0); g.lineTo(SW, WH); g.moveTo(SW * 2, 0); g.lineTo(SW * 2, WH); g.stroke();
    // histogram
    const h = hist.getContext('2d');
    h.fillStyle = '#0a0e16';
    h.fillRect(0, 0, 160, WH);
    const mx = Math.max(1, ...hr, ...hg, ...hb) * 0.9;
    h.globalCompositeOperation = 'lighter';
    for (const [arr, col] of [[hr, '#ff3b4a'], [hg, '#2fff6a'], [hb, '#3b7bff']]) {
      h.fillStyle = col;
      h.globalAlpha = 0.55;
      for (let i = 0; i < 64; i++) { const bh = Math.min(WH, (arr[i] / mx) * WH); h.fillRect(i * 2.5, WH - bh, 2.5, bh); }
    }
    h.globalCompositeOperation = 'source-over';
    h.globalAlpha = 1;
  }

  onMount(() => {
    player.onFrame = compute;
    compute();
    return () => { player.onFrame = null; };
  });
  $effect(() => { S.time; S.rev; setTimeout(compute, 60); });
</script>

<div class="scopes">
  <div><div class="cap">RGB PARADE</div><canvas bind:this={wave} class="w" width={SW * 3} height={WH}></canvas></div>
  <div><div class="cap">HISTOGRAM</div><canvas bind:this={hist} class="h" width="160" height={WH}></canvas></div>
</div>

<style>
  .scopes { position: absolute; left: 10px; bottom: 10px; display: flex; gap: 10px; background: #05080de6; border: 1px solid var(--line2); border-radius: 8px; padding: 6px 8px; pointer-events: none; z-index: 4; }
  .cap { font: 9px var(--mono); color: var(--dim); letter-spacing: 0.1em; }
  canvas { border: 1px solid #1c2840; border-radius: 3px; }
  canvas.w { width: 288px; height: 90px; } canvas.h { width: 160px; height: 90px; }
</style>
