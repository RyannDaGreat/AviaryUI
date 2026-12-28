<script>
  import { onMount, untrack } from 'svelte';
  import {
    S, edit, begin, end, touch, select, clipById, trackById, snapPoints, snapTo, snapFrame, endTime, splitClipAt,
    splitAtPlayhead, deleteSelected, rippleDeleteSelected, addTrack, toggleTrackFlag, renameTrack, removeTrack, addMarker,
    removeMarker, setInPoint, setOutPoint, undo, redo, duplicateSelected, copySelected, detachAudio, addClipFromMedia,
    addSceneClip, addTitleClip, addSolidClip, addAdjustClip, addSynthClip, addEffect, applyLook, setTransition, toast,
    addTransitionBetween, trackTypeFor, clearRange,
  } from '../lib/store.svelte.js';
  import { player } from '../lib/engine.js';
  import { clipEnd } from '../lib/project.js';
  import { clamp, fmtDur } from '../lib/util.js';
  import { importFiles } from '../lib/fileio.js';
  import ClipView from './ClipView.svelte';
  import Icon from './Icon.svelte';

  const HEAD = 168, RULER = 28, ROW = 52;
  let scroller = $state();
  let viewW = $state(800);
  let dropAt = $state(null);
  let editingTrack = $state(null);
  let scrollX = $state(0);

  const zoom = $derived(S.zoom);
  const total = $derived(Math.max(endTime() + 12, (viewW - HEAD) / zoom));
  const innerW = $derived(HEAD + total * zoom + 60);
  const innerH = $derived(RULER + S.project.tracks.length * ROW + 40);

  onMount(() => {
    const onScroll = () => { scrollX = scroller.scrollLeft; };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(() => { viewW = scroller.clientWidth; });
    ro.observe(scroller);
    const wheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = scroller.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const tAt = (mx + scroller.scrollLeft - HEAD) / S.zoom;
        const nz = clamp(S.zoom * Math.exp(-e.deltaY * 0.0018), 6, 900);
        S.zoom = nz;
        requestAnimationFrame(() => { scroller.scrollLeft = tAt * nz + HEAD - mx; });
      }
    };
    scroller.addEventListener('wheel', wheel, { passive: false });
    document.addEventListener('pm-fit', fit);
    return () => { ro.disconnect(); scroller.removeEventListener('scroll', onScroll); scroller.removeEventListener('wheel', wheel); document.removeEventListener('pm-fit', fit); };
  });

  // follow playhead while playing
  $effect(() => {
    const t = S.time;
    if (!S.playing || !scroller) return;
    untrack(() => {
      const x = HEAD + t * S.zoom;
      const l = scroller.scrollLeft, r = l + scroller.clientWidth;
      if (x > r - 40) scroller.scrollLeft = x - HEAD - 100;
      else if (x < l + HEAD) scroller.scrollLeft = Math.max(0, x - HEAD - 100);
    });
  });

  const timeFromX = (cx) => (cx - scroller.getBoundingClientRect().left + scroller.scrollLeft - HEAD) / S.zoom;
  const rowFromY = (cy) => Math.floor((cy - scroller.getBoundingClientRect().top + scroller.scrollTop - RULER) / ROW);

  function setZoom(z) {
    const mid = (scroller.scrollLeft + (scroller.clientWidth - HEAD) / 2) ;
    const tMid = (mid) / S.zoom;
    S.zoom = clamp(z, 6, 900);
    requestAnimationFrame(() => { scroller.scrollLeft = Math.max(0, tMid * S.zoom - (scroller.clientWidth - HEAD) / 2); });
  }
  function fit() {
    const e = Math.max(1, endTime());
    S.zoom = clamp((scroller.clientWidth - HEAD - 50) / e, 6, 200);
    scroller.scrollLeft = 0;
  }

  // ---- ruler ----
  const steps = [1 / 30, 1 / 15, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
  const major = $derived(steps.find((s) => s * zoom >= 90) || 600);
  const ticks = $derived.by(() => {
    const out = [];
    const t0 = Math.max(0, (scrollX - 200) / zoom), t1 = (scrollX + viewW + 200) / zoom;
    const i0 = Math.max(0, Math.floor(t0 / major)), n = Math.min(Math.ceil(total / major), Math.ceil(t1 / major));
    const sub = major >= 1 ? (major % 5 === 0 ? 5 : major % 2 === 0 ? 4 : 5) : 5;
    for (let i = i0; i <= n; i++) {
      const t = i * major;
      out.push({ t, major: true, label: fmtTick(t) });
      for (let k = 1; k < sub; k++) if ((major / sub) * zoom >= 7) out.push({ t: t + (major * k) / sub, major: false });
    }
    return out;
  });
  function fmtTick(t) {
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    if (major < 1) return `${m}:${s.toFixed(major < 0.1 ? 2 : 1).padStart(major < 0.1 ? 5 : 4, '0')}`;
    return `${m}:${String(Math.round(s)).padStart(2, '0')}`;
  }

  let rulerDrag = false;
  function rulerDown(e) {
    if (e.button !== 0) return;
    rulerDrag = true;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const mv = (ev) => {
      let t = clamp(timeFromX(ev.clientX), 0, 3600);
      if (S.snap && !ev.altKey) { const s = snapTo(t, snapPoints(), 10); t = s.t; S.snapLine = s.snapped; }
      player.seek(snapFrame(t));
    };
    mv(e);
    const up = () => { rulerDrag = false; S.snapLine = null; el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  // ---- clip dragging ----
  function clipDown(e, clip, zone) {
    const tr = trackById(clip.track);
    if (S.tool === 'razor') {
      e.preventDefault();
      let t = timeFromX(e.clientX);
      t = snapTo(t, snapPoints([clip.id]), 8).t;
      t = snapFrame(t);
      if (tr && tr.lock) return toast('Track is locked', 'warn', 1500);
      const did = edit('Split', (p) => {
        const c = p.clips.find((x) => x.id === clip.id);
        const r = splitClipAt(p, c, t);
        if (r) S.selection = [r.id];
      });
      if (!did) toast('Cannot split that close to a clip edge', 'warn', 1500);
      return;
    }
    e.preventDefault();
    const additive = e.shiftKey || e.ctrlKey || e.metaKey;
    const wasSel = S.selection.includes(clip.id);
    if (!wasSel) select([clip.id], additive);
    else if (additive) { select([clip.id], true); return; }
    if (S.selection.length === 1 && S.rightTab !== 'fx' && S.rightTab !== 'title' && S.rightTab !== 'curves') S.rightTab = 'clip';
    if (tr && tr.lock) return;

    const sx = e.clientX, sy = e.clientY;
    const ids = S.selection.filter((id) => { const c = clipById(id); const t = c && trackById(c.track); return c && !(t && t.lock); });
    const tracks = S.project.tracks;
    const orig = new Map(ids.map((id) => {
      const c = clipById(id);
      return [id, { start: c.start, dur: c.dur, in: c.in, track: c.track, idx: tracks.findIndex((t) => t.id === c.track), kf: JSON.parse(JSON.stringify(c.kf)) }];
    }));
    const prim = orig.get(clip.id);
    const pts = snapPoints(ids);
    let started = false;
    const mv = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!started) {
        if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
        started = true;
        begin(zone === 'move' ? 'Move clips' : 'Trim clip');
      }
      const dt = dx / S.zoom;
      const c0 = clipById(clip.id);
      if (!c0) return;
      if (zone === 'move') {
        let ns = prim.start + dt;
        const a = snapTo(ns, pts, 9), b = snapTo(ns + prim.dur, pts, 9);
        S.snapLine = null;
        if (!ev.altKey && a.snapped !== null && (b.snapped === null || Math.abs(a.t - ns) <= Math.abs(b.t - (ns + prim.dur)))) { ns = a.t; S.snapLine = a.snapped; }
        else if (!ev.altKey && b.snapped !== null) { ns = b.t - prim.dur; S.snapLine = b.snapped; }
        else ns = snapFrame(ns);
        let delta = ns - prim.start;
        const minStart = Math.min(...[...orig.values()].map((o) => o.start));
        delta = Math.max(delta, -minStart);
        const rowDelta = clamp(rowFromY(ev.clientY), 0, tracks.length - 1) - prim.idx;
        for (const [id, o] of orig) {
          const c = clipById(id);
          if (!c) continue;
          c.start = Math.round((o.start + delta) * 1000) / 1000;
          const ni = clamp(o.idx + rowDelta, 0, tracks.length - 1);
          const nt = tracks[ni];
          const ot = tracks[o.idx];
          if (nt && ot && nt.type === ot.type && !nt.lock) c.track = nt.id;
        }
      } else if (zone === 'trimL') {
        const o = prim;
        let ns = snapTo(o.start + dt, pts, 9);
        S.snapLine = ns.snapped;
        let nstart = ns.snapped !== null ? ns.t : snapFrame(o.start + dt);
        const hasSrc = c0.type === 'video' || c0.type === 'audio' || c0.type === 'gen';
        const minStart = hasSrc ? o.start - o.in / (c0.speed || 1) : (c0.type === 'image' || c0.type === 'title' || c0.type === 'solid' || c0.type === 'adjust' ? 0 : 0);
        nstart = clamp(nstart, Math.max(0, minStart), o.start + o.dur - 0.05);
        const d = nstart - o.start;
        c0.start = nstart;
        c0.dur = o.dur - d;
        if (hasSrc) c0.in = Math.max(0, o.in + d * (c0.speed || 1));
        for (const k in o.kf) c0.kf[k] = o.kf[k].map((q) => ({ ...q, t: q.t - d }));
      } else if (zone === 'trimR') {
        const o = prim;
        const s = snapTo(o.start + o.dur + dt, pts, 9);
        S.snapLine = s.snapped;
        let ne = s.snapped !== null ? s.t : snapFrame(o.start + o.dur + dt);
        let maxEnd = Infinity;
        const m = S.project.media.find((x) => x.id === c0.media);
        if ((c0.type === 'video' || c0.type === 'audio') && m && m.dur) maxEnd = o.start + (m.dur - c0.in) / (c0.speed || 1);
        ne = clamp(ne, o.start + 0.05, maxEnd);
        c0.dur = ne - o.start;
      }
      touch();
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      S.snapLine = null;
      if (started) end();
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }

  function laneDown(e) {
    if (e.target !== e.currentTarget) return;
    if (e.button !== 0) return;
    if (!e.shiftKey) S.selection = [];
    // click in an empty lane also moves playhead
    if (S.tool === 'select') player.seek(snapFrame(Math.max(0, timeFromX(e.clientX))));
  }

  // ---- context menu ----
  function clipCtx(e, clip) {
    e.preventDefault();
    if (!S.selection.includes(clip.id)) S.selection = [clip.id];
    const c = clip;
    S.ctxMenu = {
      x: e.clientX, y: e.clientY,
      items: [
        { label: 'Split at playhead', key: 'S', action: splitAtPlayhead },
        { label: 'Duplicate', key: 'Ctrl+D', action: duplicateSelected },
        { label: 'Copy', key: 'Ctrl+C', action: copySelected },
        { sep: true },
        { label: 'Delete', key: 'Del', action: deleteSelected },
        { label: 'Ripple delete', key: 'Shift+Del', action: rippleDeleteSelected },
        { sep: true },
        { label: 'Detach audio', action: detachAudio, disabled: c.type !== 'video' },
        { label: 'Add fade-in transition', action: () => setTransition(c.id, 'in', 'fade', 0.8) },
        { label: 'Add fade-out transition', action: () => setTransition(c.id, 'out', 'fade', 0.8) },
        { label: 'Reset speed to 100%', action: () => edit('Speed', (p) => { const cc = p.clips.find((x) => x.id === c.id); cc.dur = cc.dur * cc.speed; cc.speed = 1; }), disabled: c.speed === 1 },
      ],
    };
  }
  function trackCtx(e, tr) {
    e.preventDefault();
    S.ctxMenu = {
      x: e.clientX, y: e.clientY,
      items: [
        { label: 'Add video track', action: () => addTrack('video') },
        { label: 'Add audio track', action: () => addTrack('audio') },
        { sep: true },
        { label: 'Rename…', action: () => (editingTrack = tr.id) },
        { label: 'Delete track', action: () => removeTrack(tr.id) },
      ],
    };
  }

  // ---- drag & drop from bin / files ----
  function lanePos(e) {
    const t = Math.max(0, timeFromX(e.clientX));
    return snapFrame(snapTo(t, snapPoints(), 8).t);
  }
  function laneOver(e, tr) {
    const types = e.dataTransfer ? [...e.dataTransfer.types] : [];
    if (types.includes('application/x-pm') || types.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      dropAt = { t: lanePos(e), track: tr.id };
    }
  }
  async function laneDrop(e, tr) {
    e.preventDefault();
    e.stopPropagation();
    dropAt = null;
    const t = lanePos(e);
    const raw = e.dataTransfer.getData('application/x-pm');
    if (!raw) {
      if (e.dataTransfer.files && e.dataTransfer.files.length) await importFiles(e.dataTransfer.files, { place: true, at: t, track: tr.id });
      return;
    }
    const d = JSON.parse(raw);
    applyDrop(d, t, tr.id);
  }
  function applyDrop(d, t, trackId) {
    const tt = trackById(trackId);
    const need = d.kind === 'media' ? (S.project.media.find((m) => m.id === d.id) || {}).kind : null;
    const want = d.kind === 'synth' || need === 'audio' ? 'audio' : 'video';
    const useTrack = tt && tt.type === want ? trackId : undefined;
    if (d.kind === 'media') addClipFromMedia(d.id, t, useTrack);
    else if (d.kind === 'scene') addSceneClip(d.id, t, useTrack);
    else if (d.kind === 'title') addTitleClip(d.id, t, useTrack);
    else if (d.kind === 'synth') addSynthClip(d.id, t, useTrack);
    else if (d.kind === 'solid') addSolidClip(undefined, t, useTrack);
    else if (d.kind === 'adjust') addAdjustClip(t, useTrack);
    else toast('Drop effects and transitions onto a clip', 'info', 2000);
  }
  function clipDrop(e, clip) {
    const raw = e.dataTransfer.getData('application/x-pm');
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.kind === 'effect' || d.kind === 'look' || d.kind === 'transition') {
      e.preventDefault();
      e.stopPropagation();
      dropAt = null;
      S.selection = [clip.id];
      if (d.kind === 'effect') {
        if (clip.type === 'audio') return toast('Effects apply to visual clips', 'warn');
        addEffect(clip.id, d.id);
      } else if (d.kind === 'look') applyLook(d.id);
      else {
        const r = e.currentTarget.getBoundingClientRect();
        const side = e.clientX - r.left < r.width / 2 ? 'in' : 'out';
        setTransition(clip.id, side, d.id, 0.8);
        toast(`${side === 'in' ? 'In' : 'Out'} transition set`, 'ok', 1500);
      }
    }
  }

  function markerClick(e, m) {
    e.stopPropagation();
    if (e.altKey) removeMarker(m.id);
    else player.seek(m.t);
  }

  function commitRename(e, tr) {
    const v = e.target.value.trim();
    if (v) renameTrack(tr.id, v);
    editingTrack = null;
  }
</script>

<div class="tl">
  <div class="bar">
    <div class="grp">
      <button class={['icon', { on: S.tool === 'select' }]} title="Select tool (V)" aria-label="Select tool" onclick={() => (S.tool = 'select')}><Icon name="cursor" /></button>
      <button class={['icon', { on: S.tool === 'razor' }]} title="Razor tool (C) — click a clip to cut" aria-label="Razor tool" onclick={() => (S.tool = 'razor')}><Icon name="razor" /></button>
    </div>
    <div class="grp">
      <button class="icon" title="Split at playhead (S)" aria-label="Split" onclick={splitAtPlayhead}><Icon name="split" /></button>
      <button class="icon danger" title="Delete (Del)" aria-label="Delete" onclick={deleteSelected}><Icon name="trash" /></button>
      <button title="Ripple delete (Shift+Del) — delete and close the gap" aria-label="Ripple delete" onclick={rippleDeleteSelected}><Icon name="trash" /> Ripple</button>
    </div>
    <div class="grp">
      <button class={['icon', { on: S.snap }]} title="Snapping (N)" aria-label="Snapping" onclick={() => (S.snap = !S.snap)}><Icon name="magnet" /></button>
      <button class={['icon', { on: S.showEnv }]} title="Show audio volume envelopes" aria-label="Volume envelopes" onclick={() => (S.showEnv = !S.showEnv)}><Icon name="volume" /></button>
      <button class="icon" title="Add marker (M)" aria-label="Add marker" onclick={() => addMarker()}><Icon name="marker" /></button>
      <button class="icon" title="Set in point (I)" aria-label="Set in point" onclick={() => setInPoint()}>I</button>
      <button class="icon" title="Set out point (O)" aria-label="Set out point" onclick={() => setOutPoint()}>O</button>
      {#if S.project.inPoint != null || S.project.outPoint != null}
        <button class="icon" title="Clear in/out range" aria-label="Clear range" onclick={clearRange}><Icon name="close" size={12} /></button>
      {/if}
    </div>
    <div class="grp">
      <button title="Add video track" onclick={() => addTrack('video')}><Icon name="plus" size={12} /> Video</button>
      <button title="Add audio track" onclick={() => addTrack('audio')}><Icon name="plus" size={12} /> Audio</button>
    </div>
    <div class="grow"></div>
    <div class="grp">
      <button class="icon ghost" disabled={!S.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" onclick={undo}><Icon name="undo" /></button>
      <button class="icon ghost" disabled={!S.canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" onclick={redo}><Icon name="redo" /></button>
    </div>
    <div class="grp zoomg">
      <button class="icon ghost" title="Zoom out (-)" aria-label="Zoom out" onclick={() => setZoom(S.zoom / 1.35)}><Icon name="zoomOut" /></button>
      <input type="range" min="6" max="600" step="1" value={S.zoom} aria-label="Timeline zoom" oninput={(e) => setZoom(+e.target.value)} />
      <button class="icon ghost" title="Zoom in (=)" aria-label="Zoom in" onclick={() => setZoom(S.zoom * 1.35)}><Icon name="zoomIn" /></button>
      <button title="Fit project to window (Shift+Z)" onclick={fit}><Icon name="fit" size={13} /> Fit</button>
    </div>
  </div>

  <div class="scroll" bind:this={scroller}>
    <div class="inner" style="width:{innerW}px;height:{innerH}px">
      <!-- ruler -->
      <div class="rulerrow" style="height:{RULER}px;width:{innerW}px">
      <div class="corner" style="width:{HEAD}px;height:{RULER}px"><span class="mono dim">{S.project.fps} fps</span></div>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="ruler" style="left:{HEAD}px;height:{RULER}px;width:{innerW - HEAD}px" onpointerdown={rulerDown}>
        {#each ticks as tk}
          <div class={['tick', { major: tk.major }]} style="left:{tk.t * zoom}px">{#if tk.major}<span>{tk.label}</span>{/if}</div>
        {/each}
        {#if S.project.inPoint != null || S.project.outPoint != null}
          <div class="rng" style="left:{(S.project.inPoint ?? 0) * zoom}px;width:{((S.project.outPoint ?? total) - (S.project.inPoint ?? 0)) * zoom}px"></div>
        {/if}
        {#each S.project.markers as m (m.id)}
          <div class="mk" style="left:{m.t * zoom}px" title="{m.name} — click to jump, Alt+click to delete" onpointerdown={(e) => markerClick(e, m)}><Icon name="marker" size={11} /></div>
        {/each}
      </div>
      </div>

      <!-- tracks -->
      {#each S.project.tracks as tr, i (tr.id)}
        <div class={['row', { alt: i % 2 }]} style="top:{RULER + i * ROW}px;height:{ROW}px;width:{innerW}px">
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class={['head', { lock: tr.lock }]} style="width:{HEAD}px" oncontextmenu={(e) => trackCtx(e, tr)}>
            <span class="badge {tr.type}">{tr.type === 'video' ? 'V' : 'A'}</span>
            {#if editingTrack === tr.id}
              <!-- svelte-ignore a11y_autofocus -->
              <input type="text" class="rn" value={tr.name} autofocus onblur={(e) => commitRename(e, tr)} onkeydown={(e) => { if (e.key === 'Enter') e.target.blur(); e.stopPropagation(); }} />
            {:else}
              <span class="tname" role="button" tabindex="-1" ondblclick={() => (editingTrack = tr.id)} title="Double-click to rename">{tr.name}</span>
            {/if}
            <span class="grow"></span>
            {#if tr.type === 'video'}
              <button class={['icon ghost mini', { on: tr.hide }]} title={tr.hide ? 'Show track' : 'Hide track'} aria-label="Toggle track visibility" onclick={() => toggleTrackFlag(tr.id, 'hide')}><Icon name={tr.hide ? 'eyeOff' : 'eye'} size={13} /></button>
            {/if}
            <button class={['icon ghost mini', { on: tr.mute }]} title={tr.mute ? 'Unmute' : 'Mute'} aria-label="Toggle mute" onclick={() => toggleTrackFlag(tr.id, 'mute')}><Icon name={tr.mute ? 'mute' : 'volume'} size={13} /></button>
            <button class={['icon ghost mini txt', { on: tr.solo }]} title="Solo" aria-label="Toggle solo" onclick={() => toggleTrackFlag(tr.id, 'solo')}>S</button>
            <button class={['icon ghost mini', { on: tr.lock }]} title={tr.lock ? 'Unlock' : 'Lock'} aria-label="Toggle lock" onclick={() => toggleTrackFlag(tr.id, 'lock')}><Icon name={tr.lock ? 'lock' : 'unlock'} size={13} /></button>
          </div>
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class={['lane', { vid: tr.type === 'video' }]} style="left:{HEAD}px;width:{innerW - HEAD}px" data-track={tr.id}
            onpointerdown={laneDown} ondragover={(e) => laneOver(e, tr)} ondragleave={() => (dropAt = null)} ondrop={(e) => laneDrop(e, tr)}>
            {#each S.project.clips.filter((c) => c.track === tr.id) as c (c.id)}
              <ClipView clip={c} {zoom} rowH={ROW} selected={S.selection.includes(c.id)} onDown={clipDown} onCtx={clipCtx} onDrop={clipDrop} />
            {/each}
            {#if dropAt && dropAt.track === tr.id}
              <div class="dropline" style="left:{dropAt.t * zoom}px"></div>
            {/if}
          </div>
        </div>
      {/each}

      {#if S.snapLine != null}
        <div class="snapline" style="left:{HEAD + S.snapLine * zoom}px"></div>
      {/if}
      <div class="playhead" style="left:{HEAD + S.time * zoom}px">
        <div class="cap"></div>
      </div>
    </div>
  </div>
</div>

<style>
  .tl { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--bg1); }
  .bar { display: flex; align-items: center; gap: 12px; padding: 5px 8px; background: var(--bg2); border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .grp { display: flex; align-items: center; gap: 4px; }
  .grow { flex: 1; }
  .zoomg input[type='range'] { width: 110px; }
  .scroll { position: relative; flex: 1; overflow: auto; min-height: 0; background: var(--bg0); }
  .inner { position: relative; }
  .rulerrow { position: sticky; top: 0; z-index: 15; }
  .corner { position: sticky; left: 0; top: 0; z-index: 20; background: var(--bg2); border-right: 1px solid var(--line2); border-bottom: 1px solid var(--line2); display: flex; align-items: center; padding: 0 10px; }
  .ruler { position: absolute; top: 0; z-index: 10; background: var(--bg2); border-bottom: 1px solid var(--line2); cursor: text; overflow: visible; }
  .ruler::before { content: ''; position: absolute; left: 0; right: 0; top: 0; bottom: 0; }
  .tick { position: absolute; bottom: 0; height: 6px; border-left: 1px solid #3b4d70; pointer-events: none; }
  .tick.major { height: 14px; border-left-color: #6f86b3; }
  .tick span { position: absolute; left: 4px; top: -14px; font: 10px var(--mono); color: var(--dim); white-space: nowrap; }
  .rng { position: absolute; top: 0; height: 100%; background: #ffc85726; border-left: 2px solid var(--warn); border-right: 2px solid var(--warn); pointer-events: none; }
  .mk { position: absolute; top: 2px; margin-left: -5px; color: var(--accent2); cursor: pointer; }
  .row { position: absolute; left: 0; border-bottom: 1px solid var(--line); }
  .row.alt .lane { background: #0b121e; }
  .head { position: sticky; left: 0; z-index: 18; background: var(--bg2); border-right: 1px solid var(--line2); height: 100%; display: flex; align-items: center; gap: 3px; padding: 0 4px 0 6px; }
  .head.lock { background: repeating-linear-gradient(135deg, var(--bg2), var(--bg2) 6px, #1b2236 6px, #1b2236 12px); }
  .badge { width: 16px; height: 16px; border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; color: #001018; }
  .badge.video { background: #5aa0ff; } .badge.audio { background: #55d28f; }
  .tname { font-weight: 600; max-width: 66px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: text; }
  .rn { width: 52px; font-size: 11px; padding: 1px 3px; }
  .mini { width: 20px; height: 20px; padding: 2px; }
  .mini.txt { font-size: 10px; font-weight: 700; }
  .mini.on { color: var(--warn); }
  .lane { position: absolute; top: 0; height: 100%; background: var(--bg0); }
  .lane.vid { background-image: linear-gradient(90deg, #ffffff05 1px, transparent 1px); background-size: 90px 100%; }
  .dropline { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--accent); box-shadow: 0 0 8px var(--accent); pointer-events: none; z-index: 8; }
  .snapline { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--accent2); z-index: 11; pointer-events: none; box-shadow: 0 0 6px var(--accent2); }
  .playhead { position: absolute; top: 0; bottom: 0; width: 0; z-index: 16; pointer-events: none; border-left: 1px solid #ff5d73; }
  .playhead .cap { position: absolute; top: 0; left: -6px; width: 13px; height: 15px; background: #ff5d73; clip-path: polygon(0 0, 100% 0, 100% 60%, 50% 100%, 0 60%); }
</style>
