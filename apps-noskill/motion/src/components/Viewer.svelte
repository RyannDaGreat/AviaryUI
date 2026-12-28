<script>
  import { onMount, untrack } from 'svelte';
  import { S, begin, end, touch, setParam, selClip, endTime, toast, env } from '../lib/store.svelte.js';
  import { player } from '../lib/engine.js';
  import { fmtTC, clamp } from '../lib/util.js';
  import { paramAt, clipEnd } from '../lib/project.js';
  import Icon from './Icon.svelte';
  import Scopes from './Scopes.svelte';

  let canvas = $state();
  let stage = $state();
  let glError = $state(null);
  let box = $state({ w: 100, h: 100 });
  let tcText = $state('');
  let tcEditing = $state(false);
  let scrubEl = $state();

  onMount(() => {
    glError = player.attach(canvas);
    player.requestRender();
    const ro = new ResizeObserver(() => {
      const r = stage.getBoundingClientRect();
      box = { w: r.width, h: r.height };
    });
    ro.observe(stage);
    let raf;
    const meter = () => { raf = requestAnimationFrame(meter); };
    meter();
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  });

  // render on any project/time change
  $effect(() => {
    S.rev; S.time;
    untrack(() => player.requestRender());
  });
  $effect(() => {
    S.project.width; S.project.height; S.previewScale;
    untrack(() => player.resize());
  });
  // keep audio in sync when editing while playing
  $effect(() => {
    S.rev;
    untrack(() => { if (S.playing) player.restartAudioSoon(); });
  });

  const W = $derived(S.project.width), H = $derived(S.project.height);
  const fitScale = $derived(Math.max(0.05, Math.min((box.w - 24) / W, (box.h - 24) / H)));
  const cw = $derived(Math.floor(W * fitScale)), ch = $derived(Math.floor(H * fitScale));

  const tc = $derived(fmtTC(S.time, S.project.fps));
  $effect(() => { if (!tcEditing) tcText = tc; });

  function parseTC(s) {
    s = s.trim();
    if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s);
    const parts = s.split(/[:;.]/).map((x) => parseInt(x, 10));
    if (parts.some((x) => isNaN(x))) return null;
    const fps = S.project.fps;
    while (parts.length < 4) parts.unshift(0);
    const [hh, mm, ss, ff] = parts.slice(-4);
    return hh * 3600 + mm * 60 + ss + ff / fps;
  }
  function commitTC() {
    tcEditing = false;
    const t = parseTC(tcText);
    if (t === null) { toast('Timecode not understood — use HH:MM:SS:FF or seconds', 'warn'); return; }
    player.seek(t);
  }

  // ---- scrub bar ----
  function scrubTo(e) {
    const r = scrubEl.getBoundingClientRect();
    const f = clamp((e.clientX - r.left) / r.width, 0, 1);
    player.seek(f * endTime());
  }
  function scrubDown(e) {
    scrubEl.setPointerCapture(e.pointerId);
    scrubTo(e);
    const mv = (ev) => scrubTo(ev);
    const up = () => { scrubEl.removeEventListener('pointermove', mv); scrubEl.removeEventListener('pointerup', up); };
    scrubEl.addEventListener('pointermove', mv);
    scrubEl.addEventListener('pointerup', up);
  }
  function scrubKey(e) {
    if (e.key === 'ArrowLeft') { player.step(-1); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === 'ArrowRight') { player.step(1); e.preventDefault(); e.stopPropagation(); }
  }

  // ---- selection overlay & direct manipulation ----
  const sel = $derived.by(() => {
    S.rev;
    const c = selClip();
    if (!c || c.type === 'audio' || c.type === 'adjust') return null;
    const t = S.time;
    if (t < c.start || t >= clipEnd(c)) return null;
    const local = t - c.start;
    const g = (k) => paramAt(c, k, local);
    let lw = W, lh = H;
    if (c.type === 'video' || c.type === 'image') {
      const m = S.project.media.find((x) => x.id === c.media);
      if (m && m.w) {
        const s = c.fit === 'cover' ? Math.max(W / m.w, H / m.h) : c.fit === 'stretch' ? 0 : c.fit === 'native' ? 1 : Math.min(W / m.w, H / m.h);
        if (c.fit === 'stretch') { lw = W; lh = H; } else { lw = m.w * s; lh = m.h * s; }
      }
    }
    const sx = g('scaleX') / 100, sy = g('scaleY') / 100, rot = (g('rotation') * Math.PI) / 180;
    const ax = g('anchorX'), ay = g('anchorY');
    const cx = W / 2 + g('x'), cy = H / 2 + g('y');
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const px = (a * lw) / 2 - ax, py = (b * lh) / 2 - ay;
      const X = px * sx, Y = py * sy;
      return [cx + X * Math.cos(rot) - Y * Math.sin(rot), cy + X * Math.sin(rot) + Y * Math.cos(rot)];
    });
    return { id: c.id, pts, cx, cy, sx, sy, x: g('x'), y: g('y') };
  });

  let drag = null;
  function overlayDown(e) {
    if (!sel || e.button !== 0) return;
    const c = selClip();
    if (!c) return;
    e.preventDefault();
    const handle = e.target.dataset && e.target.dataset.h;
    const r = canvas.getBoundingClientRect();
    const k = W / r.width;
    drag = { sx: e.clientX, sy: e.clientY, ox: sel.x, oy: sel.y, k, id: c.id, handle, scale0: [paramAt(c, 'scaleX', S.time - c.start), paramAt(c, 'scaleY', S.time - c.start)], d0: Math.hypot(e.clientX - (r.left + sel.cx / k), e.clientY - (r.top + sel.cy / k)), cx: r.left + sel.cx / k, cy: r.top + sel.cy / k };
    begin(handle ? 'Scale clip' : 'Move clip');
    window.addEventListener('pointermove', overlayMove);
    window.addEventListener('pointerup', overlayUp);
  }
  function overlayMove(e) {
    if (!drag) return;
    if (drag.handle) {
      const d = Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy);
      const f = d / Math.max(1, drag.d0);
      setParam(drag.id, 'scaleX', Math.round(drag.scale0[0] * f * 10) / 10, { live: true });
      setParam(drag.id, 'scaleY', Math.round(drag.scale0[1] * f * 10) / 10, { live: true });
    } else {
      let nx = drag.ox + (e.clientX - drag.sx) * drag.k, ny = drag.oy + (e.clientY - drag.sy) * drag.k;
      if (e.shiftKey) { if (Math.abs(nx - drag.ox) > Math.abs(ny - drag.oy)) ny = drag.oy; else nx = drag.ox; }
      setParam(drag.id, 'x', Math.round(nx), { live: true });
      setParam(drag.id, 'y', Math.round(ny), { live: true });
    }
  }
  function overlayUp() {
    drag = null;
    end();
    window.removeEventListener('pointermove', overlayMove);
    window.removeEventListener('pointerup', overlayUp);
  }

  const levelPct = $derived(Math.min(100, Math.round(Math.sqrt(S.meter) * 140)));
  const fpsRead = $derived(S.playing ? player.fpsMeasure.fps : 0);
  const total = $derived(endTime());
</script>

<div class="viewer">
  <div class="stage" bind:this={stage}>
    {#if glError}
      <div class="glerr">
        <Icon name="help" size={28} />
        <h3>WebGL 2 is required</h3>
        <p>{glError}</p>
        <p class="dim">Penguin Motion composites every frame on the GPU. Enable hardware acceleration in your browser settings, or try a recent Chrome, Edge, Firefox or Safari.</p>
      </div>
    {/if}
    <div class="frame" style="width:{cw}px;height:{ch}px">
      <canvas bind:this={canvas} class="cv" aria-label="Preview"></canvas>
      {#if S.showSafe}
        <div class="safe s90"></div><div class="safe s80"></div>
        <div class="cross"></div>
      {/if}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <svg class="ov" viewBox="0 0 {W} {H}" onpointerdown={overlayDown}>
        {#if sel && !S.playing}
          <polygon class="selbox" points={sel.pts.map((p) => p.join(',')).join(' ')} />
          <polygon class="selhit" points={sel.pts.map((p) => p.join(',')).join(' ')} />
          {#each sel.pts as p, i}
            <rect class="hdl" data-h={i} x={p[0] - 7 / fitScale} y={p[1] - 7 / fitScale} width={14 / fitScale} height={14 / fitScale} />
          {/each}
        {/if}
      </svg>
    </div>
    {#if S.playing}
      <div class="fpsbadge mono">{fpsRead} fps</div>
    {/if}
    {#if S.showScopes}<Scopes />{/if}
  </div>

  <div class="scrub-wrap">
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scrub" bind:this={scrubEl} onpointerdown={scrubDown} onkeydown={scrubKey} role="slider" tabindex="0" aria-label="Scrub bar" aria-valuemin="0" aria-valuemax={total} aria-valuenow={S.time}>
      {#each S.project.clips as c (c.id)}
        <div class={['mini', { aud: c.type === 'audio' }]} style="left:{(c.start / total) * 100}%;width:{(c.dur / total) * 100}%"></div>
      {/each}
      {#if S.project.inPoint != null || S.project.outPoint != null}
        <div class="range" style="left:{((S.project.inPoint ?? 0) / total) * 100}%;width:{(((S.project.outPoint ?? total) - (S.project.inPoint ?? 0)) / total) * 100}%"></div>
      {/if}
      {#each S.project.markers as m (m.id)}
        <div class="mk" style="left:{(m.t / total) * 100}%"></div>
      {/each}
      <div class="fill" style="width:{(S.time / total) * 100}%"></div>
      <div class="thumb" style="left:{(S.time / total) * 100}%"></div>
    </div>
  </div>

  <div class="transport">
    <div class="left">
      <input class="tc mono" type="text" aria-label="Timecode" bind:value={tcText} onfocus={() => (tcEditing = true)} onblur={commitTC} onkeydown={(e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { tcEditing = false; tcText = tc; e.target.blur(); } e.stopPropagation(); }} />
      <span class="dim mono small">/ {fmtTC(total, S.project.fps)}</span>
    </div>
    <div class="mid">
      <button class="icon ghost" title="Go to start (Home)" aria-label="Go to start" onclick={() => player.seek(S.project.inPoint ?? 0)}><Icon name="toStart" /></button>
      <button class="icon ghost" title="Previous frame (←)" aria-label="Previous frame" onclick={() => player.step(-1)}><Icon name="stepBack" /></button>
      <button class="playbtn" title="Play / Pause (Space)" aria-label={S.playing ? 'Pause' : 'Play'} onclick={() => player.toggle()}><Icon name={S.playing ? 'pause' : 'play'} size={18} /></button>
      <button class="icon ghost" title="Next frame (→)" aria-label="Next frame" onclick={() => player.step(1)}><Icon name="stepFwd" /></button>
      <button class="icon ghost" title="Go to end (End)" aria-label="Go to end" onclick={() => player.seek(S.project.outPoint ?? total)}><Icon name="toEnd" /></button>
      <button class={['icon ghost', { on: S.loop }]} title="Loop playback (Ctrl+L)" aria-label="Loop" onclick={() => (S.loop = !S.loop)}><Icon name="loop" /></button>
    </div>
    <div class="right">
      <div class="meter" title="Output level"><div class="mfill" style="width:{levelPct}%"></div></div>
      <select title="Preview resolution" aria-label="Preview resolution" bind:value={S.previewScale}>
        <option value={1}>Full</option>
        <option value={0.5}>1/2</option>
        <option value={0.25}>1/4</option>
      </select>
      <button class={['icon ghost', { on: S.showScopes }]} title="Video scopes: RGB parade + histogram" aria-label="Video scopes" onclick={() => (S.showScopes = !S.showScopes)}><Icon name="wave" /></button>
      <button class={['icon ghost', { on: S.showSafe }]} title="Safe-area guides" aria-label="Safe-area guides" onclick={() => (S.showSafe = !S.showSafe)}><Icon name="expand" /></button>
    </div>
  </div>
</div>

<style>
  .viewer { display: flex; flex-direction: column; min-width: 0; min-height: 0; height: 100%; background: var(--bg0); }
  .stage { flex: 1; min-height: 0; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden;
    background: radial-gradient(ellipse at center, #0e1522 0%, #070b12 100%); }
  .frame { position: relative; box-shadow: 0 8px 40px #000a, 0 0 0 1px #2b3b5a; background: #000; }
  .cv { width: 100%; height: 100%; display: block; }
  .ov { position: absolute; inset: 0; width: 100%; height: 100%; }
  .selbox { fill: none; stroke: var(--accent); stroke-width: 2; vector-effect: non-scaling-stroke; pointer-events: none; }
  .selhit { fill: transparent; cursor: move; }
  .hdl { fill: var(--bg0); stroke: var(--accent); stroke-width: 2; vector-effect: non-scaling-stroke; cursor: nwse-resize; }
  .safe { position: absolute; border: 1px dashed #ffffff66; pointer-events: none; }
  .s90 { inset: 5%; } .s80 { inset: 10%; border-color: #ffffff3d; }
  .cross { position: absolute; left: 50%; top: 50%; width: 20px; height: 20px; margin: -10px; pointer-events: none;
    background: linear-gradient(#fff6, #fff6) center/1px 100% no-repeat, linear-gradient(#fff6, #fff6) center/100% 1px no-repeat; }
  .fpsbadge { position: absolute; right: 10px; top: 8px; background: #000a; padding: 1px 6px; border-radius: 3px; color: var(--ok); font-size: 11px; }
  .glerr { position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column; align-items: center; justify-content: center; background: var(--bg0); text-align: center; padding: 30px; gap: 4px; }
  .scrub-wrap { padding: 6px 14px 2px; background: var(--bg1); }
  .scrub { position: relative; height: 16px; background: var(--bg0); border: 1px solid var(--line2); border-radius: 4px; cursor: pointer; overflow: hidden; }
  .scrub:focus-visible { outline-offset: 2px; }
  .mini { position: absolute; top: 4px; height: 3px; background: #2f6fd6aa; border-radius: 1px; }
  .mini.aud { top: 9px; background: #2f9e5eaa; }
  .range { position: absolute; top: 0; bottom: 0; background: #ffc85722; border-left: 2px solid var(--warn); border-right: 2px solid var(--warn); }
  .mk { position: absolute; top: 0; width: 0; height: 100%; border-left: 1px dashed var(--accent2); }
  .fill { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #5ad1ff10, #5ad1ff40); pointer-events: none; }
  .thumb { position: absolute; top: -1px; bottom: -1px; width: 3px; margin-left: -1px; background: var(--accent); box-shadow: 0 0 8px var(--accent); pointer-events: none; }
  .transport { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 4px 14px 8px; background: var(--bg1); gap: 8px; border-bottom: 1px solid var(--line); }
  .left { display: flex; align-items: baseline; gap: 8px; }
  .mid { display: flex; align-items: center; gap: 3px; }
  .right { display: flex; align-items: center; justify-content: flex-end; gap: 6px; }
  .tc { width: 132px; font-size: 15px; font-weight: 600; letter-spacing: 0.03em; text-align: center; color: var(--accent); background: var(--bg0); }
  .small { font-size: 11px; white-space: nowrap; }
  @media (max-width: 1250px) { .meter { display: none; } .tc { width: 118px; font-size: 13px; } .left .small { display: none; } }
  .playbtn { width: 38px; height: 30px; justify-content: center; background: linear-gradient(#2b9ccc, #1f7fa8); border-color: #55c3ee; color: #031019; border-radius: 15px; }
  .playbtn:hover:not(:disabled) { background: linear-gradient(#3cb0e0, #2a92bf) !important; }
  .meter { width: 70px; height: 8px; background: var(--bg0); border: 1px solid var(--line2); border-radius: 4px; overflow: hidden; }
  .mfill { height: 100%; background: linear-gradient(90deg, var(--ok), var(--warn) 75%, var(--danger)); transition: width 60ms linear; }
</style>
