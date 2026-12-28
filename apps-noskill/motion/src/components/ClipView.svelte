<script>
  import { S, edit, begin, end, touch, clipById } from '../lib/store.svelte.js';
  import { CLIP_COLORS, paramAt, setKeyframe } from '../lib/project.js';
  import { mediaStore, getPeaks, loadMediaAudio, PEAK_RATE, sceneThumb, titleThumb, videoThumb, imageThumb } from '../lib/media.js';
  import { clamp } from '../lib/util.js';
  import Icon from './Icon.svelte';

  let { clip, zoom, rowH, selected, onDown, onCtx, onDrop } = $props();

  const w = $derived(Math.max(2, clip.dur * zoom));
  const color = $derived(CLIP_COLORS[clip.type] || '#667');
  const media = $derived(S.project.media.find((m) => m.id === clip.media));
  const hasWave = $derived(clip.type === 'audio' || (clip.type === 'video' && media && media.hasAudio));
  const isAudio = $derived(clip.type === 'audio');
  const offline = $derived(!!clip.media && !mediaStore.has(clip.media));

  let peaksVer = $state(0);
  let thumb = $state('');
  let cv = $state();

  $effect(() => {
    if (hasWave && clip.media) {
      const entry = S.project.media.find((m) => m.id === clip.media);
      loadMediaAudio(clip.media, entry).then(() => { peaksVer++; });
    }
  });

  $effect(() => {
    const c = clip;
    if (c.type === 'gen' && c.gen) thumb = sceneThumb(c.gen.scene, c.gen.params, c.in + Math.min(c.dur * 0.4, 2));
    else if (c.type === 'title') thumb = titleThumb(c.title);
    else if (c.type === 'video') { videoThumb(c.media).then((u) => (thumb = u)); }
    else if (c.type === 'image') { imageThumb(c.media).then((u) => (thumb = u)); }
    else thumb = '';
  });

  // waveform painting
  $effect(() => {
    peaksVer; zoom;
    const c = clip;
    const canvas = cv;
    if (!canvas || !hasWave) return;
    const peaks = getPeaks(c.media);
    const cwid = Math.min(8192, Math.max(2, Math.round(c.dur * zoom)));
    const chei = Math.max(8, rowH - 22);
    canvas.width = cwid;
    canvas.height = chei;
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, cwid, chei);
    if (!peaks) return;
    const mid = chei / 2;
    g.fillStyle = isAudio ? 'rgba(190,255,215,0.85)' : 'rgba(255,255,255,0.55)';
    const sp = c.speed || 1;
    for (let x = 0; x < cwid; x++) {
      const t0 = c.in + (x / cwid) * c.dur * sp, t1 = c.in + ((x + 1) / cwid) * c.dur * sp;
      const i0 = Math.floor(t0 * PEAK_RATE), i1 = Math.max(i0 + 1, Math.ceil(t1 * PEAK_RATE));
      let mn = 0, mx = 0;
      for (let i = i0; i < i1 && i * 2 + 1 < peaks.length; i++) {
        if (peaks[i * 2] < mn) mn = peaks[i * 2];
        if (peaks[i * 2 + 1] > mx) mx = peaks[i * 2 + 1];
      }
      const a = Math.min(1, -mn) * mid * 0.95, b = Math.min(1, mx) * mid * 0.95;
      g.fillRect(x, mid - b, 1, Math.max(1, a + b));
    }
  });

  // keyframe times across all params
  const kfTimes = $derived.by(() => {
    const set = new Set();
    for (const k in clip.kf) if (k !== 'volume') for (const q of clip.kf[k]) set.add(Math.round(q.t * 1000) / 1000);
    return [...set];
  });

  // ---- volume envelope ----
  const envH = $derived(rowH - 22);
  const showEnv = $derived(S.showEnv && hasWave);
  const envPoints = $derived.by(() => {
    if (!showEnv) return [];
    const kfs = clip.kf.volume || [];
    return kfs.map((k, i) => ({ i, x: k.t * zoom, y: envH * (1 - clamp(k.v, 0, 2) / 2), t: k.t, v: k.v }));
  });
  const envLine = $derived.by(() => {
    if (!showEnv) return '';
    const kfs = clip.kf.volume;
    if (!kfs || !kfs.length) {
      const y = envH * (1 - clip.p.volume / 2);
      return `0,${y} ${w},${y}`;
    }
    const pts = [];
    const n = Math.min(300, Math.max(2, Math.round(w / 3)));
    for (let i = 0; i <= n; i++) {
      const t = (clip.dur * i) / n;
      pts.push(`${t * zoom},${envH * (1 - clamp(paramAt(clip, 'volume', t), 0, 2) / 2)}`);
    }
    return pts.join(' ');
  });

  function envDown(e, pt) {
    e.stopPropagation();
    e.preventDefault();
    if (S.selection.indexOf(clip.id) < 0) S.selection = [clip.id];
    const el = e.currentTarget.ownerSVGElement;
    const r = el.getBoundingClientRect();
    begin('Edit volume envelope');
    const mv = (ev) => {
      const c = clipById(clip.id);
      const k = c && c.kf.volume && c.kf.volume[pt.i];
      if (!k) return;
      const t = clamp((ev.clientX - r.left) / zoom, 0, c.dur);
      const v = clamp(2 * (1 - (ev.clientY - r.top) / envH), 0, 2);
      k.v = Math.round(v * 100) / 100;
      const prev = c.kf.volume[pt.i - 1], next = c.kf.volume[pt.i + 1];
      k.t = clamp(t, prev ? prev.t + 0.01 : 0, next ? next.t - 0.01 : c.dur);
      touch();
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); end(); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }
  function envDbl(e, pt) {
    e.stopPropagation();
    edit('Remove envelope point', (p) => {
      const c = p.clips.find((x) => x.id === clip.id);
      c.kf.volume.splice(pt.i, 1);
      if (!c.kf.volume.length) { c.p.volume = pt.v; delete c.kf.volume; }
    });
  }
  function bodyDbl(e) {
    if (!showEnv) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = clamp((e.clientX - r.left) / zoom, 0, clip.dur);
    const v = paramAt(clip, 'volume', t);
    edit('Add envelope point', (p) => {
      const c = p.clips.find((x) => x.id === clip.id);
      if (!c.kf.volume) { setKeyframe(c, 'volume', 0, c.p.volume, 'linear'); setKeyframe(c, 'volume', c.dur, c.p.volume, 'linear'); }
      setKeyframe(c, 'volume', t, v, 'linear');
    });
  }
  function fadeDown(e, side) {
    e.stopPropagation();
    e.preventDefault();
    if (S.selection.indexOf(clip.id) < 0) S.selection = [clip.id];
    const r = e.currentTarget.parentElement.getBoundingClientRect();
    begin('Audio fade');
    const mv = (ev) => {
      const c = clipById(clip.id);
      if (!c) return;
      const x = ev.clientX - r.left;
      if (side === 'in') c.fadeIn = clamp(x / zoom, 0, c.dur - c.fadeOut);
      else c.fadeOut = clamp((r.width - x) / zoom, 0, c.dur - c.fadeIn);
      touch();
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); end(); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }

  function zoneOf(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const edge = Math.min(8, r.width / 3);
    if (x < edge) return 'trimL';
    if (x > r.width - edge) return 'trimR';
    return 'move';
  }
  function down(e) {
    if (e.button !== 0) return;
    onDown(e, clip, zoneOf(e));
  }
  function hover(e) {
    if (S.tool === 'razor') { e.currentTarget.style.cursor = 'crosshair'; return; }
    const z = zoneOf(e);
    e.currentTarget.style.cursor = z === 'move' ? 'grab' : 'ew-resize';
  }
  function dragover(e) { if (e.dataTransfer && e.dataTransfer.types.includes('application/x-pm')) { e.preventDefault(); } }
  function drop(e) { onDrop && onDrop(e, clip); }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class={[`clip ${clip.type}`, { selected: selected, muted: clip.mute, offline }]}


  style="left:{clip.start * zoom}px;width:{w}px;height:{rowH - 6}px;--c:{color}"
  onpointerdown={down}
  onpointermove={hover}
  oncontextmenu={(e) => onCtx(e, clip)}
  ondblclick={bodyDbl}
  ondragover={dragover}
  ondrop={drop}
  title={offline ? clip.name + ' — media file is missing from this project' : clip.name}
  data-clip={clip.id}
>
  {#if thumb && !isAudio}
    <div class="thumb" style="background-image:url({thumb});background-size:auto 100%"></div>
  {/if}
  <div class="tint"></div>
  {#if hasWave}
    <canvas class="wave" bind:this={cv} style="top:18px;height:{rowH - 24}px;width:100%"></canvas>
  {/if}
  <div class="label"><span class="ic"><Icon name={clip.type === 'audio' ? 'music' : clip.type === 'title' ? 'title' : clip.type === 'image' ? 'image' : clip.type === 'adjust' ? 'slider' : clip.type === 'gen' ? 'sparkle' : 'film'} size={11} /></span><span class="nm">{clip.name}</span>{#if clip.speed !== 1}<span class="sp mono">{clip.speed.toFixed(2)}×</span>{/if}{#if clip.fx.length}<span class="fxb" title="{clip.fx.length} effect(s)">fx{clip.fx.length}</span>{/if}</div>

  {#if clip.tin.type !== 'none'}
    <div class="trin" style="width:{Math.min(w, clip.tin.dur * zoom)}px" title="In: {clip.tin.type}"></div>
  {/if}
  {#if clip.tout.type !== 'none'}
    <div class="trout" style="width:{Math.min(w, clip.tout.dur * zoom)}px" title="Out: {clip.tout.type}"></div>
  {/if}

  {#if hasWave && (clip.fadeIn > 0 || clip.fadeOut > 0 || selected)}
    <svg class="fades" width={w} height={rowH - 6}>
      {#if clip.fadeIn > 0}<polygon points="0,18 {clip.fadeIn * zoom},18 0,{rowH - 6}" class="fadepoly" />{/if}
      {#if clip.fadeOut > 0}<polygon points="{w},18 {w - clip.fadeOut * zoom},18 {w},{rowH - 6}" class="fadepoly" />{/if}
    </svg>
    {#if selected}
      <div class="fh l" style="left:{Math.max(12, clip.fadeIn * zoom - 4)}px" title="Drag: fade in" onpointerdown={(e) => fadeDown(e, 'in')}></div>
      <div class="fh r" style="right:{Math.max(12, clip.fadeOut * zoom - 4)}px" title="Drag: fade out" onpointerdown={(e) => fadeDown(e, 'out')}></div>
    {/if}
  {/if}

  {#if showEnv}
    <svg class="env" style="top:18px" width={w} height={envH}>
      <polyline points={envLine} class="envline" />
      {#each envPoints as pt (pt.i)}
        <circle cx={pt.x} cy={pt.y} r="4" class="envpt" onpointerdown={(e) => envDown(e, pt)} ondblclick={(e) => envDbl(e, pt)} />
      {/each}
    </svg>
  {/if}

  {#if kfTimes.length}
    <div class="kfrow">
      {#each kfTimes as t}<span class="kfd" style="left:{t * zoom}px"></span>{/each}
    </div>
  {/if}
</div>

<style>
  .clip { position: absolute; top: 3px; border-radius: 5px; overflow: hidden; background: color-mix(in srgb, var(--c) 35%, #0a111d); border: 1px solid color-mix(in srgb, var(--c) 75%, #fff 0%); box-shadow: 0 1px 3px #0007; touch-action: none; }
  .clip.selected { border-color: #fff; box-shadow: 0 0 0 1px #fff, 0 0 12px color-mix(in srgb, var(--c) 80%, #fff 20%); z-index: 3; }
  .clip.muted { opacity: 0.55; }
  .clip.offline { border-color: var(--danger); background: repeating-linear-gradient(135deg, #3a1620, #3a1620 8px, #2a0f17 8px, #2a0f17 16px); }
  .thumb { position: absolute; inset: 0; background-repeat: repeat-x; opacity: 0.55; top: 17px; }
  .tint { position: absolute; inset: 0; background: linear-gradient(180deg, color-mix(in srgb, var(--c) 80%, #000) 0, color-mix(in srgb, var(--c) 80%, #000) 17px, transparent 18px); opacity: 0.95; pointer-events: none; }
  .clip.audio .tint, .clip.video .tint { background: linear-gradient(180deg, color-mix(in srgb, var(--c) 85%, #000) 0, color-mix(in srgb, var(--c) 85%, #000) 17px, transparent 18px); }
  .clip.solid { background: color-mix(in srgb, var(--c) 55%, #101826); }
  .clip.adjust { background: repeating-linear-gradient(135deg, #3a1630, #3a1630 8px, #2b1124 8px, #2b1124 16px); }
  .wave { position: absolute; left: 0; pointer-events: none; }
  .label { position: absolute; left: 0; right: 0; top: 0; height: 17px; display: flex; align-items: center; gap: 4px; padding: 0 6px; font-size: 11px; font-weight: 600; color: #fff; text-shadow: 0 1px 2px #0009; white-space: nowrap; overflow: hidden; pointer-events: none; }
  .nm { overflow: hidden; text-overflow: ellipsis; }
  .ic { opacity: 0.85; display: flex; }
  .sp { color: var(--warn); font-size: 10px; }
  .fxb { background: #0006; border-radius: 3px; padding: 0 4px; font-size: 9.5px; color: #ffd9a0; }
  .trin, .trout { position: absolute; top: 17px; bottom: 0; pointer-events: none; opacity: 0.8; }
  .trin { left: 0; background: linear-gradient(to top right, transparent 49%, #ffffff55 50%); border-left: 2px solid #fff9; }
  .trout { right: 0; background: linear-gradient(to top left, transparent 49%, #ffffff55 50%); border-right: 2px solid #fff9; }
  .fades { position: absolute; left: 0; top: 0; pointer-events: none; }
  .fadepoly { fill: #000a; stroke: #fff8; stroke-width: 1; }
  .fh { position: absolute; top: 17px; width: 9px; height: 9px; background: #fff; border: 1px solid #000a; border-radius: 2px; cursor: ew-resize; z-index: 4; }
  .env { position: absolute; left: 0; overflow: visible; pointer-events: none; }
  .envline { fill: none; stroke: #ffd23f; stroke-width: 1.5; vector-effect: non-scaling-stroke; opacity: 0.9; }
  .envpt { fill: #ffd23f; stroke: #000a; stroke-width: 1; pointer-events: all; cursor: ns-resize; }
  .kfrow { position: absolute; left: 0; right: 0; bottom: 1px; height: 8px; pointer-events: none; }
  .kfd { position: absolute; bottom: 0; width: 7px; height: 7px; margin-left: -3.5px; background: #ffd23f; transform: rotate(45deg) scale(0.85); border: 1px solid #5b4300; }
</style>
