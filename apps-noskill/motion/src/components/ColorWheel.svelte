<script>
  import { onMount } from 'svelte';
  import { S, setParam, begin, end, toggleKeyframe, touch } from '../lib/store.svelte.js';
  import { paramAt, isAnimated } from '../lib/project.js';
  import { hsv2rgb } from '../lib/util.js';

  // fx: effect object, prefix: 'lift'|'gamma'|'gain'
  let { clip, fx, prefix, label } = $props();
  const kx = $derived(`fx.${fx.id}.${prefix}X`), ky = $derived(`fx.${fx.id}.${prefix}Y`), km = $derived(`fx.${fx.id}.${prefix}M`);
  const local = $derived(S.time - clip.start);
  const x = $derived(paramAt(clip, kx, local)), y = $derived(paramAt(clip, ky, local)), m = $derived(paramAt(clip, km, local));
  const anim = $derived(isAnimated(clip, kx) || isAnimated(clip, ky) || isAnimated(clip, km));
  let cv = $state();
  let wheel = $state();
  const SIZE = 88;

  onMount(() => {
    const g = cv.getContext('2d');
    const img = g.createImageData(SIZE, SIZE);
    const r0 = SIZE / 2;
    for (let j = 0; j < SIZE; j++) {
      for (let i = 0; i < SIZE; i++) {
        const dx = (i + 0.5 - r0) / r0, dy = -(j + 0.5 - r0) / r0;
        const d = Math.hypot(dx, dy);
        const o = (j * SIZE + i) * 4;
        if (d > 1) { img.data[o + 3] = 0; continue; }
        const h = (Math.atan2(dy, dx) * 180) / Math.PI;
        const [r, gg, b] = hsv2rgb(h, d, 0.55 + 0.25 * (1 - d));
        const edge = Math.min(1, (1 - d) * r0);
        img.data[o] = r * 255; img.data[o + 1] = gg * 255; img.data[o + 2] = b * 255; img.data[o + 3] = 255 * edge;
      }
    }
    g.putImageData(img, 0, 0);
  });

  let dragging = false;
  function setXY(e) {
    const r = wheel.getBoundingClientRect();
    let nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    let ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
    const d = Math.hypot(nx, ny);
    if (d > 1) { nx /= d; ny /= d; }
    if (Math.abs(nx) < 0.03 && Math.abs(ny) < 0.03) { nx = 0; ny = 0; }
    setParam(clip.id, kx, Math.round(nx * 1000) / 1000, { live: true });
    setParam(clip.id, ky, Math.round(ny * 1000) / 1000, { live: true });
  }
  function down(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    begin('Adjust ' + label);
    setXY(e);
    const mv = (ev) => dragging && setXY(ev);
    const up = () => { dragging = false; end(); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }
  function reset() {
    setParam(clip.id, kx, 0); setParam(clip.id, ky, 0); setParam(clip.id, km, 0);
  }
  function keyAll() {
    toggleKeyframe(clip.id, kx); toggleKeyframe(clip.id, ky); toggleKeyframe(clip.id, km);
  }
</script>

<div class="wh">
  <div class="top"><span class={['nm', { anim: anim }]}>{label}</span>
    <button class={['dia', { on: anim }]} title="Keyframe this wheel at the playhead" aria-label="Keyframe {label}" onclick={keyAll}></button>
    <button class="rs ghost" title="Reset" aria-label="Reset {label}" onclick={reset}>↺</button>
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="wheel" bind:this={wheel} style="width:{SIZE}px;height:{SIZE}px" onpointerdown={down} ondblclick={reset}>
    <canvas bind:this={cv} width={SIZE} height={SIZE}></canvas>
    <div class="ring"></div>
    <div class="puck" style="left:{50 + x * 50}%;top:{50 - y * 50}%"></div>
  </div>
  <input type="range" min="-1" max="1" step="0.005" value={m} aria-label="{label} master" oninput={(e) => setParam(clip.id, km, +e.target.value)} />
  <div class="rd mono">{x.toFixed(2)} {y.toFixed(2)} · {m.toFixed(2)}</div>
</div>

<style>
  .wh { display: flex; flex-direction: column; align-items: center; gap: 3px; width: 94px; }
  .top { display: flex; align-items: center; gap: 4px; width: 100%; justify-content: center; }
  .nm { font-weight: 600; font-size: 11px; }
  .nm.anim { color: #ffd23f; }
  .wheel { position: relative; border-radius: 50%; cursor: crosshair; touch-action: none; box-shadow: 0 0 0 2px #0c1220, 0 0 0 3px var(--line2); }
  canvas { position: absolute; inset: 0; border-radius: 50%; }
  .ring { position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(circle, transparent 0 24%, #ffffff18 24.5% 25%, transparent 25.5%); pointer-events: none; }
  .puck { position: absolute; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%; border: 2px solid #fff; background: #0006; box-shadow: 0 0 0 1px #000a; pointer-events: none; }
  input[type='range'] { width: 100%; }
  .rd { font-size: 9.5px; color: var(--faint); }
  .rs { padding: 0 4px; font-size: 12px; }
  .dia { width: 10px; height: 10px; padding: 0; transform: rotate(45deg); border: 1.5px solid #8795b3; background: transparent; border-radius: 1px; margin: 0 2px; }
  .dia.on { background: #ffd23f; border-color: #ffd23f; }
</style>
