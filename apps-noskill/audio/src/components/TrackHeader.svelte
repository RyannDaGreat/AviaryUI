<script>
  import { app, selectTrack, setTrackProp, touch, removeTracks, moveTrack, trackToMono, commit } from '../lib/state.svelte.js';
  import { TRACK_COLORS } from '../lib/project.js';
  import { fmtGain } from '../lib/format.js';

  let { track, index, selected } = $props();
  let editing = $state(false);
  let nameVal = $state('');
  let resizing = null;

  function click(e) {
    if (e.shiftKey) {
      const first = app.project.tracks.findIndex((t) => app.selTracks.includes(t.id));
      if (first >= 0) {
        const a = Math.min(first, index), b = Math.max(first, index);
        app.selTracks = app.project.tracks.slice(a, b + 1).map((t) => t.id);
        return;
      }
    }
    selectTrack(track.id, e.ctrlKey || e.metaKey);
  }

  function focusSel(node) { node.focus(); node.select(); }
  function startEdit() {
    nameVal = track.name;
    editing = true;
  }
  function finishEdit() {
    if (!editing) return;
    editing = false;
    const v = nameVal.trim();
    if (v && v !== track.name) setTrackProp(track.id, 'name', v, 'Rename track');
  }

  function menu(e) {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const id = track.id;
    const set = (k, v, l) => () => setTrackProp(id, k, v, l);
    app.selTracks = [id];
    app.ctxMenu = {
      x: r.left, y: r.bottom + 2,
      items: [
        { label: 'Rename…', run: startEdit },
        { sep: true },
        { label: 'Waveform', checked: track.view === 'wave', run: set('view', 'wave', 'Waveform view') },
        { label: 'Spectrogram', checked: track.view === 'spec', run: set('view', 'spec', 'Spectrogram view') },
        { label: 'Waveform + spectrogram', checked: track.view === 'multi', run: () => { commit('Multi-view', (p) => { const t = p.tracks.find((x) => x.id === id); t.view = 'multi'; if (t.height < 200) t.height = 220; }); } },
        { sep: true },
        { label: 'Colour: next', run: set('color', (track.color + 1) % TRACK_COLORS.length, 'Track colour') },
        { label: 'Stereo to mono', run: () => trackToMono([id]) },
        { label: 'Move up', run: () => moveTrack(id, -1) },
        { label: 'Move down', run: () => moveTrack(id, 1) },
        { sep: true },
        { label: 'Remove track', danger: true, run: () => removeTracks([id]) },
      ],
    };
  }

  function resizeDown(e) {
    e.stopPropagation();
    e.preventDefault();
    resizing = { y: e.clientY, h: track.height };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function resizeMove(e) {
    if (!resizing) return;
    track.height = Math.max(108, Math.min(600, Math.round(resizing.h + e.clientY - resizing.y)));
    touch();
  }
  function resizeUp(e) { resizing = null; try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* */ } }
</script>

<div class={["th", (selected) && 'sel']} style="height:{track.height + 3}px" role="group" aria-label="Track {track.name}"
  onpointerdown={click} data-track={track.id}>
  <div class="bar" style="background:{TRACK_COLORS[track.color % TRACK_COLORS.length]}"></div>
  <div class="body">
    <div class="r1">
      {#if editing}
        <input id="rn-{track.id}" class="rename" type="text" bind:value={nameVal} onblur={finishEdit} {@attach focusSel}
          onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter') finishEdit(); else if (e.key === 'Escape') editing = false; }} />
      {:else}
        <span class="name" ondblclick={startEdit} title="Double-click to rename" role="button" tabindex="-1">{track.name}</span>
      {/if}
      <button class="mini" title="Track menu" aria-label="Track menu" onclick={menu} onpointerdown={(e) => e.stopPropagation()}>▾</button>
    </div>
    <div class="r2">
      <button class={["ms", (track.mute) && 'on']} title="Mute" onpointerdown={(e) => e.stopPropagation()}
        onclick={() => setTrackProp(track.id, 'mute', !track.mute, track.mute ? 'Unmute' : 'Mute')}>M</button>
      <button class={["ms solo", (track.solo) && 'on']} title="Solo" onpointerdown={(e) => e.stopPropagation()}
        onclick={() => setTrackProp(track.id, 'solo', !track.solo, track.solo ? 'Unsolo' : 'Solo')}>S</button>
      <select class="vsel" value={track.view} title="Track view" onpointerdown={(e) => e.stopPropagation()}
        onchange={(e) => setTrackProp(track.id, 'view', e.currentTarget.value, 'Track view')}>
        <option value="wave">Waveform</option>
        <option value="spec">Spectrogram</option>
        <option value="multi">Wave + Spec</option>
      </select>
    </div>
    <div class="r3" role="group" onpointerdown={(e) => e.stopPropagation()}>
      <span class="lbl">Gain</span>
      <input type="range" min="-36" max="12" step="0.5" value={track.gain} aria-label="Track gain"
        oninput={(e) => setTrackProp(track.id, 'gain', +e.currentTarget.value, 'Track gain', true)}
        ondblclick={() => setTrackProp(track.id, 'gain', 0, 'Track gain')} />
      <span class="val">{fmtGain(track.gain)}</span>
    </div>
    <div class="r3" role="group" onpointerdown={(e) => e.stopPropagation()}>
      <span class="lbl">Pan</span>
      <input type="range" min="-1" max="1" step="0.05" value={track.pan} aria-label="Track pan"
        oninput={(e) => setTrackProp(track.id, 'pan', +e.currentTarget.value, 'Track pan', true)}
        ondblclick={() => setTrackProp(track.id, 'pan', 0, 'Track pan')} />
      <span class="val">{track.pan === 0 ? 'C' : (track.pan < 0 ? 'L' : 'R') + Math.round(Math.abs(track.pan) * 100)}</span>
    </div>
  </div>
  <div class="grip" role="separator" aria-label="Resize track" onpointerdown={resizeDown} onpointermove={resizeMove} onpointerup={resizeUp}></div>
</div>

<style>
  .th { position: relative; display: flex; border-bottom: 3px solid #060b16; background: var(--panel); cursor: pointer; overflow: hidden; }
  .th.sel { background: #172a4d; }
  .bar { width: 5px; flex: none; opacity: 0.9; }
  .body { flex: 1; padding: 5px 8px 4px 7px; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .r1 { display: flex; align-items: center; gap: 4px; }
  .name { flex: 1; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rename { flex: 1; min-width: 0; padding: 1px 5px; }
  .mini { background: none; border: 1px solid transparent; border-radius: 4px; color: var(--muted); width: 22px; height: 20px; padding: 0; }
  .mini:hover { border-color: var(--line2); color: var(--text); background: #1b2b4a; }
  .r2 { display: flex; gap: 5px; align-items: center; }
  .ms { width: 24px; height: 21px; padding: 0; border-radius: 5px; border: 1px solid var(--line2); background: #101c34; color: var(--muted); font-weight: 700; font-size: 11px; }
  .ms.on { background: #a6414f; color: #fff; border-color: #ff6b81; }
  .ms.solo.on { background: #b88a1e; border-color: #ffd166; color: #1a1200; }
  .vsel { flex: 1; min-width: 0; font-size: 11px; padding: 1px 3px; height: 22px; }
  .r3 { display: flex; align-items: center; gap: 6px; }
  .r3 input { flex: 1; min-width: 0; }
  .lbl { width: 24px; color: var(--dim); font-size: 11px; }
  .val { width: 56px; white-space: nowrap; text-align: right; font-family: var(--mono); font-size: 11px; color: var(--muted); }
  .grip { position: absolute; left: 0; right: 0; bottom: 0; height: 5px; cursor: ns-resize; }
  .grip:hover { background: rgba(90, 209, 255, 0.35); }
</style>
