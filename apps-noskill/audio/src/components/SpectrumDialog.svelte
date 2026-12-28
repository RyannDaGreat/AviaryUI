<script>
  import { onMount } from 'svelte';
  import Modal from './Modal.svelte';
  import { app, closeDialog, activeTracks, hasSel, projectEnd, fmtTime } from '../lib/state.svelte.js';
  import { renderRange, trackChannels } from '../lib/project.js';
  import { createFFT, hann } from '../lib/dsp/fft.js';

  const W = 640, H = 300, PL = 44, PB = 24, PT = 8, PR = 10;
  let cv;
  let hover = $state(null);
  const sr = app.project.sampleRate;
  const N = 8192;
  const fft = createFFT(N);
  const win = hann(N);
  let curve = null; // dB per bin
  let stats = $state({ peak: -Infinity, rms: -Infinity, dur: 0, peakFreq: 0, label: '' });

  function analyse() {
    const t = activeTracks()[0];
    if (!t) return;
    let a = hasSel() ? app.sel.s : 0;
    let b = hasSel() ? app.sel.e : projectEnd();
    b = Math.min(b, a + sr * 30);
    const nch = trackChannels(t);
    const pcm = renderRange(t, a, b, nch);
    const n = pcm[0].length;
    const mono = new Float32Array(n);
    let pk = 0, sq = 0;
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let c = 0; c < nch; c++) { v += pcm[c][i]; const q = Math.abs(pcm[c][i]); if (q > pk) pk = q; sq += pcm[c][i] * pcm[c][i]; }
      mono[i] = v / nch;
    }
    const power = new Float32Array(N / 2);
    const re = new Float32Array(N), im = new Float32Array(N);
    let frames = 0;
    for (let s = 0; s + N <= n || (s === 0 && n > 0); s += N / 2) {
      for (let i = 0; i < N; i++) { re[i] = (mono[s + i] || 0) * win[i]; im[i] = 0; }
      fft.forward(re, im);
      for (let k = 0; k < N / 2; k++) power[k] += re[k] * re[k] + im[k] * im[k];
      frames++;
      if (s + N > n) break;
    }
    const norm = 4 / (N * 0.5 * N * 0.5 * 1) / Math.max(1, frames);
    curve = new Float32Array(N / 2);
    let bestK = 0, best = -1e9;
    for (let k = 1; k < N / 2; k++) {
      curve[k] = 10 * Math.log10(power[k] * norm + 1e-14);
      if (k * sr / N > 30 && curve[k] > best) { best = curve[k]; bestK = k; }
    }
    stats = {
      peak: 20 * Math.log10(pk + 1e-9),
      rms: 10 * Math.log10(sq / Math.max(1, n * nch) + 1e-14),
      dur: n / sr,
      peakFreq: (bestK * sr) / N,
      label: t.name + ' · ' + fmtTime(a) + ' – ' + fmtTime(b),
    };
  }

  const fx = (f) => PL + ((Math.log10(f) - Math.log10(20)) / (Math.log10(sr / 2) - Math.log10(20))) * (W - PL - PR);
  const xf = (x) => Math.pow(10, Math.log10(20) + ((x - PL) / (W - PL - PR)) * (Math.log10(sr / 2) - Math.log10(20)));
  const MINDB = -110, MAXDB = -10;
  const dy = (db) => PT + ((MAXDB - Math.max(MINDB, Math.min(MAXDB, db))) / (MAXDB - MINDB)) * (H - PT - PB);

  function draw() {
    if (!cv || !curve) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#08111f'; ctx.fillRect(0, 0, W, H);
    ctx.font = '10px system-ui'; ctx.textBaseline = 'middle';
    for (let db = MINDB + 10; db <= MAXDB; db += 20) {
      const y = Math.round(dy(db)) + 0.5;
      ctx.strokeStyle = 'rgba(120,160,210,0.14)'; ctx.beginPath(); ctx.moveTo(PL, y); ctx.lineTo(W - PR, y); ctx.stroke();
      ctx.fillStyle = '#6f87ad'; ctx.fillText(db + ' dB', 4, y);
    }
    ctx.textBaseline = 'alphabetic';
    for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) {
      if (f > sr / 2) continue;
      const x = Math.round(fx(f)) + 0.5;
      ctx.strokeStyle = 'rgba(120,160,210,0.14)'; ctx.beginPath(); ctx.moveTo(x, PT); ctx.lineTo(x, H - PB); ctx.stroke();
      ctx.fillStyle = '#6f87ad';
      const t = f >= 1000 ? f / 1000 + 'k' : String(f);
      ctx.fillText(t, x - ctx.measureText(t).width / 2, H - 8);
    }
    ctx.beginPath();
    let started = false;
    for (let px = PL; px <= W - PR; px++) {
      const f0 = xf(px), f1 = xf(px + 1);
      const k0 = Math.max(1, Math.floor((f0 * N) / sr)), k1 = Math.max(k0, Math.ceil((f1 * N) / sr));
      let m = -300;
      for (let k = k0; k <= Math.min(N / 2 - 1, k1); k++) if (curve[k] > m) m = curve[k];
      const y = dy(m);
      if (!started) { ctx.moveTo(px, y); started = true; } else ctx.lineTo(px, y);
    }
    ctx.strokeStyle = '#5ad1ff'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.lineTo(W - PR, H - PB); ctx.lineTo(PL, H - PB); ctx.closePath();
    ctx.fillStyle = 'rgba(90,209,255,0.15)'; ctx.fill();
    if (hover) {
      ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.beginPath(); ctx.moveTo(hover.x + 0.5, PT); ctx.lineTo(hover.x + 0.5, H - PB); ctx.stroke();
    }
  }
  onMount(() => { analyse(); draw(); });
  $effect(() => { hover; draw(); });

  function move(e) {
    const r = cv.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    if (x < PL || x > W - PR) { hover = null; return; }
    const f = xf(x);
    const k = Math.max(1, Math.min(N / 2 - 1, Math.round((f * N) / sr)));
    hover = { x, f, db: curve[k] };
  }
  const noteName = (f) => {
    const n = Math.round(12 * Math.log2(f / 440) + 69);
    const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
    return names[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
  };
</script>

<Modal title="Plot spectrum" width={700} onclose={closeDialog}>
  <div class="info">{stats.label} {#if hasSel() === false}(entire track, first 30 s){/if}</div>
  <canvas bind:this={cv} style="width:{W}px;height:{H}px" onpointermove={move} onpointerleave={() => (hover = null)} aria-label="Average spectrum plot"></canvas>
  <div class="read">
    {#if hover}
      <b>{hover.f < 1000 ? hover.f.toFixed(0) + ' Hz' : (hover.f / 1000).toFixed(2) + ' kHz'}</b> · {noteName(hover.f)} · {hover.db.toFixed(1)} dB
    {:else}
      Hover the plot to read a frequency. Strongest peak above 30 Hz: <b>{stats.peakFreq.toFixed(0)} Hz</b> ({noteName(stats.peakFreq)})
    {/if}
  </div>
  <div class="stats">
    <span>Peak <b>{isFinite(stats.peak) ? stats.peak.toFixed(1) : '−∞'} dBFS</b></span>
    <span>RMS <b>{isFinite(stats.rms) ? stats.rms.toFixed(1) : '−∞'} dBFS</b></span>
    <span>Length <b>{stats.dur.toFixed(2)} s</b></span>
  </div>
  {#snippet footer()}<span class="grow"></span><button class="btn" onclick={() => { analyse(); draw(); }}>Refresh</button><button class="btn primary" onclick={closeDialog}>Close</button>{/snippet}
</Modal>

<style>
  canvas { display: block; border-radius: 8px; border: 1px solid var(--line2); max-width: 100%; }
  .info { color: var(--muted); margin-bottom: 8px; font-size: 12px; }
  .read { margin-top: 8px; color: var(--muted); min-height: 20px; }
  .read b { color: var(--accent); }
  .stats { display: flex; gap: 22px; margin-top: 6px; color: var(--muted); }
  .stats b { color: var(--text); font-family: var(--mono); }
  .grow { flex: 1; }
</style>
