<script>
  import { hexToRgb, rgbToHsv, hsvToRgb, rgbToHex } from '../lib/util.js';
  let { color = '#000000', alpha = 1, showAlpha = true, onchange } = $props();

  let h = $state(0), s = $state(0), v = $state(0);
  let lastEmitted = '';
  let sq = $state(), hueEl = $state(), alEl = $state();

  $effect(() => {
    // sync internal HSV when the external colour changes (not caused by us)
    if (color.toLowerCase() !== lastEmitted) {
      const [r, g, b] = hexToRgb(color);
      const [hh, ss, vv] = rgbToHsv(r, g, b);
      if (vv > 0 && ss > 0) h = hh;
      s = ss; v = vv;
    }
  });
  function emit(live) {
    const [r, g, b] = hsvToRgb(h, s, v);
    const hex = rgbToHex(r, g, b);
    lastEmitted = hex;
    onchange(hex, alpha, live);
  }
  function drag(el, fn) {
    return (e) => {
      e.preventDefault();
      e.stopPropagation();
      const move = (ev) => { const r = el.getBoundingClientRect(); fn(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)), true); };
      const up = (ev) => { move(ev); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); fn(null, null, false); };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      move(e);
    };
  }
  const sqDown = (e) => drag(sq, (x, y, live) => { if (x != null) { s = x; v = 1 - y; } emit(live); })(e);
  const hueDown = (e) => drag(hueEl, (x, y, live) => { if (x != null) h = x * 360; emit(live); })(e);
  const alDown = (e) => drag(alEl, (x, y, live) => { if (x != null) { alpha = Math.round(x * 100) / 100; } const [r, g, b] = hsvToRgb(h, s, v); onchange(rgbToHex(r, g, b), alpha, live); })(e);
  const hexNow = $derived.by(() => { const [r, g, b] = hsvToRgb(h, s, v); return rgbToHex(r, g, b); });
  let hexText = $state('');
  $effect(() => { hexText = hexNow; });
  function hexCommit(e) {
    let t = e.currentTarget.value.trim();
    if (!t.startsWith('#')) t = '#' + t;
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t)) {
      const [r, g, b] = hexToRgb(t);
      [h, s, v] = (() => { const x = rgbToHsv(r, g, b); return [x[1] > 0 && x[2] > 0 ? x[0] : h, x[1], x[2]]; })();
      emit(false);
    } else hexText = hexNow;
  }
  const SW = ['#000000', '#ffffff', '#ff3b30', '#ff9a3c', '#ffd23f', '#34c759', '#2fd3c0', '#4aa3ff', '#5b5bff', '#b25bff', '#ff5bb5', '#8a6a4f', '#5c6b7a', '#c5ced8', '#12304a', '#e8f3ff'];
  function pick(c) {
    const [r, g, b] = hexToRgb(c);
    const x = rgbToHsv(r, g, b);
    if (x[1] > 0 && x[2] > 0) h = x[0];
    s = x[1]; v = x[2];
    emit(false);
  }
</script>

<div class="cp" data-testid="colorpicker">
  <div class="sq" bind:this={sq} onpointerdown={sqDown} style:background={`linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(${h},100%,50%))`} role="slider" aria-label="Saturation and brightness" aria-valuenow={Math.round(s * 100)} tabindex="-1">
    <i style:left="{s * 100}%" style:top="{(1 - v) * 100}%"></i>
  </div>
  <div class="bar hue" bind:this={hueEl} onpointerdown={hueDown} role="slider" aria-label="Hue" aria-valuenow={Math.round(h)} tabindex="-1"><i style:left="{(h / 360) * 100}%"></i></div>
  {#if showAlpha}
    <div class="bar alpha" bind:this={alEl} onpointerdown={alDown} style:--c={hexNow} role="slider" aria-label="Opacity" aria-valuenow={Math.round(alpha * 100)} tabindex="-1"><i style:left="{alpha * 100}%"></i></div>
  {/if}
  <div class="row">
    <span class="prev" style:background={hexNow} style:opacity={alpha}></span>
    <input class="hex" value={hexText} onchange={hexCommit} oninput={(e) => (hexText = e.currentTarget.value)} spellcheck="false" aria-label="Hex colour" />
    {#if showAlpha}<span class="pct">{Math.round(alpha * 100)}%</span>{/if}
  </div>
  <div class="sw">
    {#each SW as c}<button style:background={c} title={c} aria-label={c} onclick={() => pick(c)}></button>{/each}
  </div>
</div>

<style>
  .cp { padding: 8px; background: #0f1a26; border: 1px solid #2a3f55; border-radius: 10px; margin: 6px 0; user-select: none; }
  .sq { position: relative; height: 120px; border-radius: 6px; cursor: crosshair; touch-action: none; }
  .sq i, .bar i { position: absolute; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px #0007, inset 0 0 0 1px #0007; pointer-events: none; }
  .bar { position: relative; height: 12px; border-radius: 6px; margin-top: 8px; cursor: pointer; touch-action: none; }
  .bar i { top: 50%; }
  .hue { background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
  .alpha { background: linear-gradient(to right, transparent, var(--c)), repeating-conic-gradient(#8a97a5 0 25%, #c9d2db 0 50%) 0 0 / 8px 8px; }
  .row { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
  .prev { width: 24px; height: 24px; border-radius: 6px; border: 1px solid #fff4; }
  .hex { flex: 1; min-width: 0; background: #0a131d; color: #dbe9f6; border: 1px solid #2a3f55; border-radius: 6px; padding: 4px 8px; font: 500 12px 'Space Mono', monospace; }
  .pct { font: 500 11px Inter, sans-serif; color: #8aa0b5; }
  .sw { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; margin-top: 8px; }
  .sw button { aspect-ratio: 1; border-radius: 5px; border: 1px solid #fff3; cursor: pointer; padding: 0; }
  .sw button:hover { transform: scale(1.15); }
</style>
