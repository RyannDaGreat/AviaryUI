<script>
  import { app, stopRecording, cancelRecording } from '../lib/store.svelte.js';
  import { fmtClock } from '../lib/transcript.js';
  import Icon from './Icon.svelte';

  let canvas = $state();
  const bars = [];
  $effect(() => {
    if (!app.rec || !canvas) return;
    let raf = 0;
    let last = 0;
    const draw = (now) => {
      if (!app.rec) return;
      if (now - last > 45) {
        last = now;
        bars.push(Math.min(1, app.rec.level * 5));
        if (bars.length > 220) bars.shift();
      }
      const c = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      c.clearRect(0, 0, w, h);
      const cs = getComputedStyle(document.documentElement);
      c.fillStyle = cs.getPropertyValue('--beak').trim();
      const bw = w / 220;
      bars.forEach((v, i) => {
        const bh = Math.max(2, v * h);
        c.globalAlpha = 0.4 + 0.6 * (i / bars.length);
        c.fillRect(w - (bars.length - i) * bw, (h - bh) / 2, Math.max(1, bw - 1), bh);
      });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  });
  const text = $derived(app.rec ? [...app.rec.lines, app.rec.draft].filter(Boolean).join(' ') : '');
</script>

{#if app.rec}
  <div class="rec card" role="region" aria-label="Recording" data-testid="rec-panel">
    <div class="r1">
      <span class="live"><i></i>REC</span>
      <b class="t">{fmtClock(app.rec.seconds)}</b>
      <canvas bind:this={canvas} width="440" height="36"></canvas>
      <button class="btn primary" onclick={stopRecording} data-testid="rec-stop"><Icon name="stop" size={14} />Stop &amp; transcribe</button>
      <button class="btn ghost" onclick={cancelRecording}>Discard</button>
    </div>
    <div class="cap" aria-live="polite" data-testid="live-caption">
      {#if text}{text}{:else if app.engine.ready}<span class="muted">Listening… live captions appear here while you speak.</span>{:else}<span class="muted">Loading the speech model so live captions can start… (recording is already running)</span>{/if}
    </div>
  </div>
{/if}

<style>
  .rec { padding: 10px 14px; border-color: var(--beak); box-shadow: var(--shadow); display: flex; flex-direction: column; gap: 8px; }
  .r1 { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .live { display: inline-flex; gap: 6px; align-items: center; color: var(--beak); font-weight: 800; letter-spacing: 1px; font-size: 12px; }
  .live i { width: 10px; height: 10px; border-radius: 50%; background: var(--danger); animation: blink 1s infinite; }
  @keyframes blink { 50% { opacity: .25; } }
  .t { font-family: var(--mono); font-size: 18px; }
  canvas { flex: 1; min-width: 120px; max-width: 520px; height: 36px; }
  .cap { font-family: var(--serif); font-size: 18px; min-height: 28px; line-height: 1.5; }
</style>
