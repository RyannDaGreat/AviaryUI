<script>
  import ColorPicker from './ColorPicker.svelte';
  import Icon from './Icon.svelte';
  import { clone, mixHex, clamp, deg } from '../lib/util.js';

  let { paint, onchange, label = 'Fill', lastColor = '#4aa3ff' } = $props();
  let open = $state(false);
  let selStop = $state(0);
  let barEl = $state();

  const mode = $derived(paint ? paint.t : 'none');
  const cssPaint = $derived.by(() => {
    if (!paint) return 'transparent';
    if (paint.t === 'solid') return paint.c;
    return `linear-gradient(90deg, ${[...paint.stops].sort((a, b) => a.o - b.o).map((s) => `${s.c}${s.a < 1 ? Math.round(s.a * 255).toString(16).padStart(2, '0') : ''} ${s.o * 100}%`).join(',')})`;
  });
  const angle = $derived(paint && paint.t === 'linear' ? Math.round(deg(Math.atan2(paint.y2 - paint.y1, paint.x2 - paint.x1))) : 0);

  function setMode(m) {
    if (m === mode) return;
    const c = paint ? (paint.t === 'solid' ? paint.c : paint.stops[0].c) : lastColor;
    if (m === 'none') onchange(null, false);
    else if (m === 'solid') onchange({ t: 'solid', c, a: 1 }, false);
    else if (m === 'linear') { onchange({ t: 'linear', stops: [{ o: 0, c, a: 1 }, { o: 1, c: mixHex(c, '#ffffff', 0.0) === '#ffffff' ? '#000000' : '#ffffff', a: 1 }], x1: 0, y1: 0.5, x2: 1, y2: 0.5 }, false); selStop = 0; }
    else if (m === 'radial') { onchange({ t: 'radial', stops: [{ o: 0, c, a: 1 }, { o: 1, c: '#000000', a: 1 }], cx: 0.5, cy: 0.5, r: 0.5, fx: 0.5, fy: 0.5 }, false); selStop = 0; }
  }
  function solidChange(c, a, live) { onchange({ t: 'solid', c, a }, live); }
  function stopChange(c, a, live) {
    const p = clone(paint);
    const st = p.stops[Math.min(selStop, p.stops.length - 1)];
    st.c = c; st.a = a;
    onchange(p, live);
  }
  function barDown(e) {
    if (!barEl) return;
    const r = barEl.getBoundingClientRect();
    const o = clamp((e.clientX - r.left) / r.width, 0, 1);
    const p = clone(paint);
    const sorted = [...p.stops].sort((a, b) => a.o - b.o);
    let lo = sorted[0], hi = sorted[sorted.length - 1];
    for (let i = 0; i < sorted.length - 1; i++) if (o >= sorted[i].o && o <= sorted[i + 1].o) { lo = sorted[i]; hi = sorted[i + 1]; }
    const t = hi.o === lo.o ? 0 : (o - lo.o) / (hi.o - lo.o);
    p.stops.push({ o, c: mixHex(lo.c, hi.c, t), a: lo.a + (hi.a - lo.a) * t });
    selStop = p.stops.length - 1;
    onchange(p, false);
  }
  function stopDown(e, i) {
    e.stopPropagation();
    e.preventDefault();
    selStop = i;
    const move = (ev) => {
      const r = barEl.getBoundingClientRect();
      const p = clone(paint);
      p.stops[i].o = Math.round(clamp((ev.clientX - r.left) / r.width, 0, 1) * 1000) / 1000;
      onchange(p, true);
    };
    const up = (ev) => { move(ev); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); onchange(clone(paint), false); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  function delStop() {
    if (paint.stops.length < 3) return;
    const p = clone(paint);
    p.stops.splice(selStop, 1);
    selStop = 0;
    onchange(p, false);
  }
  function reverse() {
    const p = clone(paint);
    p.stops.forEach((s) => (s.o = 1 - s.o));
    onchange(p, false);
  }
  function setAngle(a) {
    const p = clone(paint);
    const r = (a * Math.PI) / 180;
    p.x1 = 0.5 - Math.cos(r) / 2; p.y1 = 0.5 - Math.sin(r) / 2; p.x2 = 0.5 + Math.cos(r) / 2; p.y2 = 0.5 + Math.sin(r) / 2;
    onchange(p, false);
  }
  const curStop = $derived(paint && paint.t !== 'solid' ? paint.stops[Math.min(selStop, paint.stops.length - 1)] : null);
</script>

<div class="paint" data-testid={'paint-' + label.toLowerCase()}>
  <div class="head">
    <span class="lbl">{label}</span>
    <div class="modes" role="group" aria-label={label + ' type'}>
      <button class={[{ on: mode === 'none' }]} onclick={() => setMode('none')} title="None" aria-label="None"><svg width="14" height="14" viewBox="0 0 14 14"><rect x="1.5" y="1.5" width="11" height="11" fill="none" stroke="currentColor" /><path d="M2 12L12 2" stroke="#ff4d4d" /></svg></button>
      <button class={[{ on: mode === 'solid' }]} onclick={() => setMode('solid')} title="Solid" aria-label="Solid"><svg width="14" height="14" viewBox="0 0 14 14"><rect x="1.5" y="1.5" width="11" height="11" fill="currentColor" /></svg></button>
      <button class={[{ on: mode === 'linear' }]} onclick={() => setMode('linear')} title="Linear gradient" aria-label="Linear gradient"><svg width="14" height="14" viewBox="0 0 14 14"><defs><linearGradient id="lgi"><stop offset="0" stop-color="#fff" /><stop offset="1" stop-color="#456" /></linearGradient></defs><rect x="1.5" y="1.5" width="11" height="11" fill="url(#lgi)" stroke="currentColor" /></svg></button>
      <button class={[{ on: mode === 'radial' }]} onclick={() => setMode('radial')} title="Radial gradient" aria-label="Radial gradient"><svg width="14" height="14" viewBox="0 0 14 14"><defs><radialGradient id="rgi"><stop offset="0" stop-color="#fff" /><stop offset="1" stop-color="#456" /></radialGradient></defs><rect x="1.5" y="1.5" width="11" height="11" fill="url(#rgi)" stroke="currentColor" /></svg></button>
    </div>
  </div>
  {#if mode === 'solid'}
    <div class="row">
      <button class="swatch" style:background={paint.c} style:opacity={paint.a ?? 1} onclick={() => (open = !open)} aria-label="Edit colour" data-testid={'swatch-' + label.toLowerCase()}></button>
      <span class="hexl">{paint.c.toUpperCase()}</span>
      <span class="a">{Math.round((paint.a ?? 1) * 100)}%</span>
    </div>
    {#if open}<ColorPicker color={paint.c} alpha={paint.a ?? 1} onchange={solidChange} />{/if}
  {:else if mode !== 'none'}
    <div class="gbar" bind:this={barEl} onpointerdown={barDown} style:background={cssPaint} role="presentation" data-testid="gradient-bar">
      {#each paint.stops as st, i}
        <button class={["stop", { sel: i === selStop }]} style:left="{st.o * 100}%" style:--c={st.c} onpointerdown={(e) => stopDown(e, i)} aria-label={'Gradient stop ' + (i + 1)}></button>
      {/each}
    </div>
    <div class="row g">
      {#if mode === 'linear'}
        <label>Angle <input type="number" value={angle} onchange={(e) => setAngle(+e.currentTarget.value)} /></label>
      {/if}
      <button class="mini" onclick={reverse} title="Reverse stops" aria-label="Reverse stops"><Icon name="swap" size={14} /></button>
      <button class="mini" onclick={delStop} disabled={paint.stops.length < 3} title="Delete selected stop" aria-label="Delete stop"><Icon name="trash" size={14} /></button>
      <span class="a">Stop {Math.round((curStop?.o ?? 0) * 100)}%</span>
    </div>
    {#if curStop}
      <div class="row">
        <button class="swatch" style:background={curStop.c} style:opacity={curStop.a ?? 1} onclick={() => (open = !open)} aria-label="Edit stop colour"></button>
        <span class="hexl">{curStop.c.toUpperCase()}</span>
        <span class="a">{Math.round((curStop.a ?? 1) * 100)}%</span>
      </div>
      {#if open}<ColorPicker color={curStop.c} alpha={curStop.a ?? 1} onchange={stopChange} />{/if}
    {/if}
  {/if}
</div>

<style>
  .paint { padding: 4px 0; }
  .head { display: flex; align-items: center; justify-content: space-between; }
  .lbl { font: 600 11px Inter, sans-serif; color: #9db2c6; text-transform: uppercase; letter-spacing: .06em; }
  .modes { display: flex; gap: 2px; background: #0c1620; border-radius: 7px; padding: 2px; }
  .modes button { width: 26px; height: 22px; display: grid; place-items: center; background: none; border: 0; color: #8fa4b8; border-radius: 5px; cursor: pointer; }
  .modes button.on { background: #2b5b8a; color: #fff; }
  .row { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
  .swatch { width: 28px; height: 22px; border-radius: 6px; border: 1.5px solid #ffffff55; cursor: pointer; padding: 0; }
  .hexl { font: 500 12px 'Space Mono', monospace; color: #cfe0f0; flex: 1; }
  .a { font: 500 11px Inter, sans-serif; color: #8aa0b5; }
  .gbar { position: relative; height: 18px; border-radius: 6px; margin: 12px 4px 6px; border: 1px solid #ffffff33; cursor: copy; }
  .stop { position: absolute; top: 12px; width: 14px; height: 14px; margin-left: -7px; background: var(--c); border: 2px solid #fff; border-radius: 50%; box-shadow: 0 1px 4px #000a; cursor: grab; padding: 0; }
  .stop.sel { outline: 2px solid #4aa3ff; outline-offset: 1px; z-index: 2; }
  .g { gap: 6px; }
  .g label { font: 500 11px Inter, sans-serif; color: #9db2c6; display: flex; gap: 4px; align-items: center; }
  .g input { width: 48px; background: #0a131d; color: #dbe9f6; border: 1px solid #2a3f55; border-radius: 5px; padding: 3px 4px; font: 500 12px Inter, sans-serif; }
  .mini { width: 24px; height: 24px; display: grid; place-items: center; background: #14283b; border: 1px solid #2a3f55; border-radius: 6px; color: #c9dcee; cursor: pointer; }
  .mini:disabled { opacity: .35; }
</style>
