<script>
  import { S, begin, end, touch, clipById } from '../lib/store.svelte.js';
  import { curveFn } from '../lib/gl.js';
  import { clamp } from '../lib/util.js';

  let { clip, fx } = $props();
  let ch = $state('m');
  let cv = $state();
  const SZ = 216, PAD = 8;
  const colors = { m: '#e8f0ff', r: '#ff6b7a', g: '#5de08a', b: '#5aa8ff' };

  const pts = $derived(fx.p.curves[ch]);

  function toPx(p) { return [PAD + p[0] * (SZ - 2 * PAD), SZ - PAD - p[1] * (SZ - 2 * PAD)]; }
  function fromPx(x, y) { return [clamp((x - PAD) / (SZ - 2 * PAD), 0, 1), clamp(1 - (y - PAD) / (SZ - 2 * PAD), 0, 1)]; }

  $effect(() => {
    S.rev;
    const arr = fx.p.curves[ch];
    JSON.stringify(arr);
    const g = cv && cv.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, SZ, SZ);
    g.fillStyle = '#0a101b';
    g.fillRect(0, 0, SZ, SZ);
    g.strokeStyle = '#1f2c45';
    g.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const p = PAD + (i / 4) * (SZ - 2 * PAD);
      g.beginPath(); g.moveTo(p, PAD); g.lineTo(p, SZ - PAD); g.moveTo(PAD, p); g.lineTo(SZ - PAD, p); g.stroke();
    }
    g.strokeStyle = '#3a4c70';
    g.beginPath(); g.moveTo(PAD, SZ - PAD); g.lineTo(SZ - PAD, PAD); g.stroke();
    // histogram-ish ghost of other channels
    for (const k of ['r', 'g', 'b', 'm']) {
      if (k === ch) continue;
      const f = curveFn(fx.p.curves[k]);
      g.strokeStyle = colors[k] + '33';
      g.beginPath();
      for (let i = 0; i <= 64; i++) { const x = i / 64; const [px, py] = toPx([x, f(x)]); i ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.stroke();
    }
    const f = curveFn(arr);
    g.strokeStyle = colors[ch];
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i <= 96; i++) { const x = i / 96; const [px, py] = toPx([x, clamp(f(x), 0, 1)]); i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
    for (const p of arr) {
      const [px, py] = toPx(p);
      g.fillStyle = '#0a101b'; g.strokeStyle = colors[ch]; g.lineWidth = 2;
      g.beginPath(); g.arc(px, py, 4.5, 0, 7); g.fill(); g.stroke();
    }
  });

  function hit(e) {
    const r = cv.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * SZ, y = ((e.clientY - r.top) / r.height) * SZ;
    const arr = fx.p.curves[ch];
    let idx = -1, bd = 100;
    arr.forEach((p, i) => { const [px, py] = toPx(p); const d = Math.hypot(px - x, py - y); if (d < 9 && d < bd) { bd = d; idx = i; } });
    return { x, y, idx };
  }
  function down(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const h = hit(e);
    begin('Edit curve');
    const arr = fx.p.curves[ch];
    let idx = h.idx;
    if (idx < 0) {
      const np = fromPx(h.x, h.y);
      arr.push(np);
      arr.sort((a, b) => a[0] - b[0]);
      idx = arr.findIndex((p) => p === np || (p[0] === np[0] && p[1] === np[1]));
      touch();
    }
    const mv = (ev) => {
      const r = cv.getBoundingClientRect();
      const a = fx.p.curves[ch];
      let [nx, ny] = fromPx(((ev.clientX - r.left) / r.width) * SZ, ((ev.clientY - r.top) / r.height) * SZ);
      const first = idx === 0, last = idx === a.length - 1;
      if (first) nx = Math.min(nx, a[1] ? a[1][0] - 0.02 : 1);
      else if (last) nx = Math.max(nx, a[idx - 1][0] + 0.02);
      else nx = clamp(nx, a[idx - 1][0] + 0.02, a[idx + 1][0] - 0.02);
      a[idx] = [Math.round(nx * 1000) / 1000, Math.round(ny * 1000) / 1000];
      touch();
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); end(); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }
  function dbl(e) {
    const h = hit(e);
    const arr = fx.p.curves[ch];
    if (h.idx > 0 && h.idx < arr.length - 1) {
      begin('Remove curve point');
      arr.splice(h.idx, 1);
      touch();
      end();
    }
  }
  function reset() {
    begin('Reset curve');
    fx.p.curves[ch] = [[0, 0], [1, 1]];
    touch();
    end();
  }
  function preset(name) {
    begin('Curve preset');
    const P = {
      contrast: [[0, 0], [0.25, 0.17], [0.75, 0.83], [1, 1]],
      fade: [[0, 0.08], [1, 0.94]],
      bright: [[0, 0], [0.5, 0.62], [1, 1]],
      dark: [[0, 0], [0.5, 0.38], [1, 1]],
      invert: [[0, 1], [1, 0]],
    };
    fx.p.curves[ch] = P[name].map((p) => [...p]);
    touch();
    end();
  }
</script>

<div class="ce">
  <div class="tabs">
    {#each ['m', 'r', 'g', 'b'] as c}
      <button class={['ct', { on: ch === c }]} style="--cc:{colors[c]}" aria-label="Channel {c.toUpperCase()}" onclick={() => (ch = c)}>{c === 'm' ? 'RGB' : c.toUpperCase()}</button>
    {/each}
    <span class="grow"></span>
    <button class="ghost" title="Reset channel" onclick={reset}>Reset</button>
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <canvas bind:this={cv} width={SZ} height={SZ} class="cvs" onpointerdown={down} ondblclick={dbl}></canvas>
  <div class="pre">
    <button class="ghost" onclick={() => preset('contrast')}>S-curve</button>
    <button class="ghost" onclick={() => preset('fade')}>Fade</button>
    <button class="ghost" onclick={() => preset('bright')}>Brighter</button>
    <button class="ghost" onclick={() => preset('dark')}>Darker</button>
    <button class="ghost" onclick={() => preset('invert')}>Invert</button>
  </div>
  <div class="hint dim">Click to add a point · drag to move · double-click to remove</div>
</div>

<style>
  .ce { display: flex; flex-direction: column; gap: 5px; align-items: center; }
  .tabs { display: flex; gap: 3px; width: 100%; align-items: center; }
  .grow { flex: 1; }
  .ct { padding: 2px 8px; font-weight: 700; color: var(--cc); }
  .ct.on { background: color-mix(in srgb, var(--cc) 22%, #0a101b); border-color: var(--cc); }
  .cvs { width: 216px; height: 216px; border-radius: 6px; border: 1px solid var(--line2); cursor: crosshair; touch-action: none; }
  .pre { display: flex; flex-wrap: wrap; gap: 2px; justify-content: center; }
  .pre button { padding: 1px 6px; font-size: 11px; }
  .hint { font-size: 10.5px; }
</style>
