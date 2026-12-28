<script>
  import { onMount } from 'svelte';
  import { eqResponse } from '../lib/dsp/effects.js';

  let { bands = $bindable(), sr = 44100, onchange } = $props();
  const FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const W = 560, H = 220, PADL = 34, PADB = 22, RANGE = 24;
  let cv;
  let dragging = -1;

  const fx = (f) => PADL + ((Math.log10(f) - Math.log10(20)) / (Math.log10(22000) - Math.log10(20))) * (W - PADL - 8);
  const gy = (g) => 8 + ((RANGE - g) / (2 * RANGE)) * (H - PADB - 8);
  const yg = (y) => RANGE - ((y - 8) / (H - PADB - 8)) * 2 * RANGE;

  function draw() {
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#08111f'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(120,160,210,0.15)'; ctx.fillStyle = '#6f87ad'; ctx.font = '10px system-ui'; ctx.lineWidth = 1;
    for (const g of [-24, -12, 0, 12, 24]) {
      const y = Math.round(gy(g)) + 0.5;
      ctx.strokeStyle = g === 0 ? 'rgba(160,200,255,0.4)' : 'rgba(120,160,210,0.15)';
      ctx.beginPath(); ctx.moveTo(PADL, y); ctx.lineTo(W - 4, y); ctx.stroke();
      ctx.fillText((g > 0 ? '+' : '') + g, 4, y + 3);
    }
    for (const f of [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]) {
      const x = Math.round(fx(f)) + 0.5;
      ctx.strokeStyle = 'rgba(120,160,210,0.12)';
      ctx.beginPath(); ctx.moveTo(x, 6); ctx.lineTo(x, H - PADB); ctx.stroke();
      ctx.fillStyle = '#6f87ad';
      const t = f >= 1000 ? f / 1000 + 'k' : String(f);
      ctx.fillText(t, x - ctx.measureText(t).width / 2, H - 6);
    }
    // response curve
    const N = 240;
    const fr = new Float32Array(N);
    for (let i = 0; i < N; i++) fr[i] = 20 * Math.pow(1100, i / (N - 1));
    const resp = eqResponse(bands, sr, fr);
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = fx(fr[i]), y = gy(Math.max(-RANGE, Math.min(RANGE, resp[i])));
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.strokeStyle = '#5ad1ff'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.lineTo(fx(fr[N - 1]), gy(0)); ctx.lineTo(fx(fr[0]), gy(0)); ctx.closePath();
    ctx.fillStyle = 'rgba(90,209,255,0.12)'; ctx.fill();
    FREQS.forEach((f, i) => {
      const x = fx(f), y = gy(bands[i] || 0);
      ctx.beginPath(); ctx.arc(x, y, 6, 0, 6.3);
      ctx.fillStyle = dragging === i ? '#ffd166' : '#e9f3ff'; ctx.fill();
      ctx.strokeStyle = '#0a1325'; ctx.lineWidth = 2; ctx.stroke();
    });
  }

  $effect(() => { bands.join(','); sr; draw(); });
  onMount(draw);

  function pos(e) { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; }
  function down(e) {
    const [x, y] = pos(e);
    let best = -1, bd = 1e9;
    FREQS.forEach((f, i) => { const d = Math.abs(fx(f) - x) + Math.abs(gy(bands[i] || 0) - y) * 0.2; if (d < bd) { bd = d; best = i; } });
    dragging = best;
    cv.setPointerCapture(e.pointerId);
    move(e);
  }
  function move(e) {
    if (dragging < 0) return;
    const [, y] = pos(e);
    const v = Math.max(-RANGE, Math.min(RANGE, Math.round(yg(y) * 2) / 2));
    const nb = bands.slice(); nb[dragging] = v;
    bands = nb;
    onchange && onchange();
  }
  function up(e) { dragging = -1; try { cv.releasePointerCapture(e.pointerId); } catch { /* */ } draw(); }
  function dbl(e) {
    const [x] = pos(e);
    let best = 0, bd = 1e9;
    FREQS.forEach((f, i) => { const d = Math.abs(fx(f) - x); if (d < bd) { bd = d; best = i; } });
    const nb = bands.slice(); nb[best] = 0; bands = nb; onchange && onchange();
  }
  function preset(name) {
    const P = {
      flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bass: [8, 7, 5, 2, 0, 0, 0, 0, 0, 0],
      treble: [0, 0, 0, 0, 0, 1, 3, 5, 7, 8],
      voice: [-24, -10, -3, 0, 1, 3, 4, 2, 0, -3],
      hum: [0, -24, -20, -2, 0, 0, 0, 0, 0, 0],
      phone: [-24, -24, -12, 0, 6, 6, 3, -12, -24, -24],
      smile: [6, 4, 1, -2, -3, -2, 1, 4, 6, 7],
    };
    bands = P[name].slice(); onchange && onchange();
  }
</script>

<div class="eq">
  <canvas bind:this={cv} style="width:{W}px;height:{H}px" onpointerdown={down} onpointermove={move} onpointerup={up} ondblclick={dbl}
    aria-label="Equalizer curve: drag the dots to set band gains"></canvas>
  <div class="presets">
    <span>Presets:</span>
    <button class="btn small" onclick={() => preset('flat')}>Flat</button>
    <button class="btn small" onclick={() => preset('bass')}>Bass boost</button>
    <button class="btn small" onclick={() => preset('treble')}>Treble boost</button>
    <button class="btn small" onclick={() => preset('voice')}>Voice clarity</button>
    <button class="btn small" onclick={() => preset('hum')}>Hum cut (60/120 Hz)</button>
    <button class="btn small" onclick={() => preset('phone')}>Telephone</button>
    <button class="btn small" onclick={() => preset('smile')}>Smile</button>
  </div>
  <div class="hint">Drag the dots up or down (±24 dB). Double-click a band to reset it.</div>
</div>

<style>
  .eq { display: flex; flex-direction: column; gap: 8px; }
  canvas { border-radius: 8px; border: 1px solid var(--line2); touch-action: none; cursor: ns-resize; }
  .presets { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; color: var(--muted); font-size: 12px; }
  .hint { color: var(--dim); font-size: 11px; }
</style>
