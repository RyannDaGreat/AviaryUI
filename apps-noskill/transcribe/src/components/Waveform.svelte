<script>
  import { app, seek } from '../lib/store.svelte.js';
  import Icon from './Icon.svelte';

  const H = 128;
  const BAND = 22;
  let canvas = $state();
  let width = $state(600);
  let pps = $state(0); // pixels per second (0 = fit)
  let start = $state(0);
  let hoverX = $state(-1);
  let dragging = false;
  let colors = null;
  let colorTheme = '';

  const dur = $derived(app.doc.duration || (app.peaks ? app.peaks.mins.length / app.peaks.perSec : 0));
  const fitPps = $derived(dur > 0 ? width / dur : 50);
  // Default view: whole clip when it is short, else about 75 seconds.
  const basePps = $derived(Math.max(fitPps, width / 75));
  const curPps = $derived(pps || basePps);
  const viewSec = $derived(width / curPps);

  function clampStart(s) {
    return Math.max(0, Math.min(s, Math.max(0, dur - viewSec)));
  }

  function zoom(factor, anchorX = width / 2) {
    const t = start + anchorX / curPps;
    const np = Math.max(fitPps, Math.min(3000, curPps * factor));
    pps = np;
    start = Math.max(0, Math.min(t - anchorX / np, Math.max(0, dur - width / np)));
  }
  function fit() {
    pps = fitPps;
    start = 0;
  }

  // follow the playhead
  $effect(() => {
    const t = app.time;
    if (!dur) return;
    const vs = width / curPps;
    if (vs >= dur) { start = 0; return; }
    if (dragging) return;
    if (t < start || t > start + vs * 0.88) start = clampStart(t - vs * 0.2);
  });

  function theme() {
    const th = document.documentElement.dataset.theme;
    if (colors && colorTheme === th) return colors;
    const cs = getComputedStyle(document.documentElement);
    const g = (n) => cs.getPropertyValue(n).trim();
    colors = { aurora: g('--aurora'), ice: g('--ice'), muted: g('--muted'), line: g('--line'), bg: g('--bg2'), text: g('--text'), raised: g('--raised'), beak: g('--beak') };
    colorTheme = th;
    return colors;
  }

  function lowerBound(words, t) {
    let lo = 0, hi = words.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (words[m].e < t) lo = m + 1; else hi = m; }
    return lo;
  }

  function draw() {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(H * dpr);
    }
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const col = theme();
    c.clearRect(0, 0, width, H);
    const pk = app.peaks;
    const words = app.words;
    const p = curPps;
    const t0 = start, t1 = start + width / p;
    const mid = BAND + (H - BAND) / 2;
    const amp = (H - BAND) / 2 - 4;
    // grid lines
    c.strokeStyle = col.line;
    c.globalAlpha = 0.5;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, mid + 0.5);
    c.lineTo(width, mid + 0.5);
    c.stroke();
    c.globalAlpha = 1;

    // word bands
    if (words.length) {
      c.font = '11px ' + getComputedStyle(document.body).fontFamily;
      c.textBaseline = 'middle';
      for (let i = lowerBound(words, t0); i < words.length; i++) {
        const w = words[i];
        if (w.s > t1) break;
        const x0 = (w.s - t0) * p, x1 = Math.max(x0 + 2, (w.e - t0) * p);
        const act = i === app.active;
        c.fillStyle = act ? col.aurora : col.ice;
        c.globalAlpha = act ? 0.95 : 0.2;
        c.beginPath();
        c.roundRect(x0 + 0.5, 2, Math.max(1.5, x1 - x0 - 1.5), BAND - 5, 4);
        c.fill();
        c.globalAlpha = 1;
        if (x1 - x0 > 26) {
          c.fillStyle = act ? '#04222a' : col.text;
          c.save();
          c.beginPath();
          c.rect(x0 + 2, 2, x1 - x0 - 4, BAND - 5);
          c.clip();
          c.fillText(w.t, x0 + 5, BAND / 2 - 0.5);
          c.restore();
        }
      }
    }

    // waveform
    if (pk) {
      const per = pk.perSec;
      const playedX = (app.time - t0) * p;
      for (let x = 0; x < width; x++) {
        const a = Math.floor((t0 + x / p) * per);
        const b = Math.max(a + 1, Math.floor((t0 + (x + 1) / p) * per));
        let mn = 1, mx = -1;
        for (let k = Math.max(0, a); k < b && k < pk.mins.length; k++) {
          if (pk.mins[k] < mn) mn = pk.mins[k];
          if (pk.maxs[k] > mx) mx = pk.maxs[k];
        }
        if (mn > mx) continue;
        const y0 = mid - Math.min(1, mx * 1.6) * amp;
        const y1 = mid - Math.max(-1, mn * 1.6) * amp;
        c.fillStyle = x < playedX ? col.aurora : col.ice;
        c.globalAlpha = x < playedX ? 0.95 : 0.55;
        c.fillRect(x, y0, 1, Math.max(1, y1 - y0));
      }
      c.globalAlpha = 1;
    }

    // hover
    if (hoverX >= 0) {
      c.fillStyle = col.text;
      c.globalAlpha = 0.25;
      c.fillRect(hoverX, BAND, 1, H - BAND);
      c.globalAlpha = 1;
    }
    // playhead
    const px = (app.time - t0) * p;
    if (px >= -4 && px <= width + 4) {
      c.fillStyle = col.beak;
      c.fillRect(px - 1, 0, 2, H);
      c.beginPath();
      c.moveTo(px - 6, 0); c.lineTo(px + 6, 0); c.lineTo(px, 8); c.closePath();
      c.fill();
    }
  }

  $effect(() => {
    // track everything the drawing depends on
    app.time; app.active; app.peaks; app.words; width; pps; start; hoverX; app.settings.theme; curPps;
    draw();
  });

  function xToTime(e) {
    const r = canvas.getBoundingClientRect();
    return start + (e.clientX - r.left) / curPps;
  }
  function down(e) {
    if (!app.hasDoc) return;
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    seek(xToTime(e));
  }
  function move(e) {
    const r = canvas.getBoundingClientRect();
    hoverX = e.clientX - r.left;
    if (dragging) seek(xToTime(e));
  }
  function up() { dragging = false; }
  function leave() { hoverX = -1; }
  function wheel(e) {
    if (!dur) return;
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) zoom(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left);
    else start = clampStart(start + ((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / curPps) * 1.2);
  }
  const hoverTime = $derived(hoverX >= 0 ? start + hoverX / curPps : -1);
  const showScroll = $derived(viewSec < dur - 0.01);
</script>

<div class="wave" bind:clientWidth={width}>
  <canvas
    bind:this={canvas}
    style="width:100%;height:{H}px"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    onpointerleave={leave}
    onwheel={wheel}
    aria-label="Waveform. Click to seek."
    data-testid="waveform"
  ></canvas>
  {#if hoverTime >= 0}
    <span class="hint" style="left:{Math.min(width - 60, Math.max(0, hoverX + 8))}px">{hoverTime.toFixed(2)}s</span>
  {/if}
  <div class="zoomctl">
    <button class="btn sm icon" onclick={() => zoom(0.8)} title="Zoom out" aria-label="Zoom out"><Icon name="zoomout" size={14} /></button>
    <button class="btn sm icon" onclick={() => zoom(1.25)} title="Zoom in (Ctrl+wheel)" aria-label="Zoom in"><Icon name="zoomin" size={14} /></button>
    <button class="btn sm" onclick={fit} title="Show the whole recording">Fit</button>
  </div>
  {#if showScroll}
    <input class="pan" type="range" min="0" max={Math.max(0, dur - viewSec)} step="0.01" value={start} oninput={(e) => (start = +e.currentTarget.value)} aria-label="Scroll waveform" />
  {/if}
</div>

<style>
  .wave { position: relative; background: var(--bg2); border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
  canvas { display: block; cursor: crosshair; touch-action: none; }
  .hint { position: absolute; top: 28px; font-size: 11px; font-family: var(--mono); background: var(--panel); border: 1px solid var(--line); padding: 1px 5px; border-radius: 5px; pointer-events: none; color: var(--muted); }
  .zoomctl { position: absolute; right: 6px; bottom: 6px; display: flex; gap: 4px; opacity: .0; transition: opacity .15s; }
  .wave:hover .zoomctl, .zoomctl:focus-within { opacity: 1; }
  .pan { width: 100%; display: block; margin: 0; height: 12px; }
</style>
