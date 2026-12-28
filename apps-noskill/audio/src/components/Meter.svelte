<script>
  import { onMount } from 'svelte';
  import { readMeters } from '../lib/audio.js';
  import { readInputLevel } from '../lib/record.js';
  import { app } from '../lib/state.svelte.js';

  let { kind = 'play', label = 'Out', width = 230 } = $props();
  let cv;
  let raf = 0;
  const H = 34;
  const MIN_DB = -60;
  const hold = [0, 0], holdT = [0, 0], clip = [false, false];
  let disp = [0, 0];
  const toFrac = (lin) => { if (lin <= 0.001) return 0; return Math.max(0, Math.min(1, (20 * Math.log10(lin) - MIN_DB) / -MIN_DB)); };

  onMount(() => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = width * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d');
    let last = performance.now();
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      let l = 0, r = 0, lr = 0, rr = 0;
      if (kind === 'play') { const m = readMeters(); l = m.l; r = m.r; lr = m.lr; rr = m.rr; }
      else { const m = readInputLevel(); l = m.l; r = m.r; lr = m.rmsL; rr = m.rmsR; }
      const peaks = [l, r], rms = [lr, rr];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, H);
      const barW = width - 4;
      for (let c = 0; c < 2; c++) {
        const y = 2 + c * 12;
        ctx.fillStyle = '#0a1325';
        ctx.fillRect(2, y, barW, 10);
        const pf = toFrac(peaks[c]);
        // smooth decay
        disp[c] = pf > disp[c] ? pf : Math.max(pf, disp[c] - dt * 0.9);
        const w = disp[c] * barW;
        const g = ctx.createLinearGradient(2, 0, 2 + barW, 0);
        g.addColorStop(0, '#1f9d73'); g.addColorStop(0.65, '#7cf5c0'); g.addColorStop(0.82, '#ffd166'); g.addColorStop(1, '#ff4d6d');
        ctx.fillStyle = g;
        ctx.fillRect(2, y, w, 10);
        const rf = toFrac(rms[c]) * barW;
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(2, y + 3.5, rf, 3);
        if (pf >= hold[c]) { hold[c] = pf; holdT[c] = 1.0; } else { holdT[c] -= dt; if (holdT[c] <= 0) hold[c] = Math.max(pf, hold[c] - dt * 0.5); }
        if (hold[c] > 0.01) { ctx.fillStyle = '#fff'; ctx.fillRect(2 + hold[c] * barW - 1, y, 2, 10); }
        if (peaks[c] >= 0.999) clip[c] = true;
        if (clip[c]) { ctx.fillStyle = '#ff2d55'; ctx.fillRect(2 + barW - 6, y, 6, 10); }
      }
      ctx.fillStyle = '#5d7195';
      ctx.font = '9px system-ui, sans-serif';
      ctx.textBaseline = 'alphabetic';
      for (const db of [-60, -48, -36, -24, -12, -6, 0]) {
        const x = 2 + ((db - MIN_DB) / -MIN_DB) * barW;
        ctx.fillRect(x, 26, 1, 3);
        const s = String(db);
        ctx.fillText(s, Math.min(width - 12, Math.max(0, x - ctx.measureText(s).width / 2)), 34);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });
  function reset() { clip[0] = clip[1] = false; }
  void app;
</script>

<div class="meter" title="{label} level (peak + RMS). Click to clear the clip indicator." onclick={reset} role="button" tabindex="-1" onkeydown={() => {}}>
  <span class="tag">{label}</span>
  <canvas bind:this={cv} style="width:{width}px;height:{H}px"></canvas>
</div>

<style>
  .meter { display: flex; align-items: center; gap: 6px; cursor: pointer; }
  .tag { color: var(--dim); font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; width: 22px; }
  canvas { display: block; border-radius: 4px; }
</style>
