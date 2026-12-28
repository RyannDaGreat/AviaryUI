<script>
  /**
   * A track's header: one bar per square of the track's height. Row 1: track menu (its colour), name, mute, solo.
   * Row 2: volume. Row 3: pan. Further rows are free space that selects the track.
   */
  import {session} from "../state.svelte.js";
  import * as act from "../actions.js";
  import {engine} from "../audio/engine.js";
  import {TRACK_COLORS} from "../audio/model.js";
  import Menu from "./Menu.svelte";
  import Slider from "./Slider.svelte";
  /** @type {{track: import('../audio/types.js').Track, onexport: (id: string) => void}} */
  let {track, onexport} = $props();
  const VOLUME_RANGE = [-48, 12];  // dB: -48 is effectively silent under music; +12 dB lifts a quiet take to full level
  const PAN_STEP = 0.01, VOLUME_STEP = 0.1;
  const MIN_HEIGHT = 1, BODY_ROWS = 3;  // squares: a collapsed track is one bar; the header's controls need three
  let live = $state(null);  // {volume, pan} while a slider drags, before the edit is committed
  const selected = $derived(session.selection.tracks.includes(track.id));
  const volume = $derived(live?.volume ?? track.volume), pan = $derived(live?.pan ?? track.pan);

  /** Pure function. Pan as text. @example panText(-0.3) // "L 30" */
  const panText = p => Math.abs(p) < PAN_STEP / 2 ? "Centre" : `${p < 0 ? "L" : "R"} ${Math.round(Math.abs(p) * 100)}`;
  /** Pure function. Volume as text. @example volumeText(-3.04) // "−3.0 dB" */
  const volumeText = v => `${v < 0 ? "−" : v > 0 ? "+" : ""}${Math.abs(v).toFixed(1)} dB`;

  /** Command. Selects this track (Ctrl/Cmd/Shift adds it to the selection). */
  function select(event) {
    const ids = session.selection.tracks;
    const tracks = event?.ctrlKey || event?.metaKey || event?.shiftKey ? (ids.includes(track.id) ? ids.filter(id => id !== track.id) : [...ids, track.id]) : [track.id];
    session.selection = {...session.selection, tracks};
  }
  /** Command. Live slider value: heard at once, committed on release. */
  function slide(field, value) {
    live = {volume, pan, [field]: value};
    engine.setTrackParams({...track, ...live});
  }
  function commit(field, value) {
    live = null;
    if (value !== track[field]) act.updateTrack(track.id, {[field]: value}, field === "volume" ? "Volume" : "Pan");
  }

  const menu = $derived([
    {value: "wave", label: "Waveform view", icon: "mdi:waveform", run: () => act.updateTrack(track.id, {view: "wave"}, "Track view")},
    {value: "spectrum", label: "Spectrogram view", icon: "mdi:chart-bar-stacked", run: () => act.updateTrack(track.id, {view: "spectrum"}, "Track view")},
    {value: "both", label: "Waveform and spectrogram", icon: "mdi:view-split-horizontal", run: () => act.updateTrack(track.id, {view: "both"}, "Track view")},
    {value: "taller", label: "Taller", icon: "mdi:arrow-expand-vertical", group: true, run: () => act.updateTrack(track.id, {height: track.height + 1}, "Track height")},
    {value: "shorter", label: "Shorter", icon: "mdi:arrow-collapse-vertical", disabled: track.height <= MIN_HEIGHT, run: () => act.updateTrack(track.id, {height: track.height - 1}, "Track height")},
    {value: "up", label: "Move up", icon: "mdi:arrow-up", group: true, disabled: session.project.tracks[0]?.id === track.id, run: () => act.moveTrack(track.id, -1)},
    {value: "down", label: "Move down", icon: "mdi:arrow-down", disabled: session.project.tracks.at(-1)?.id === track.id, run: () => act.moveTrack(track.id, 1)},
    {value: "color", label: "Next colour", icon: "mdi:palette-outline", run: () => act.updateTrack(track.id, {color: (track.color + 1) % TRACK_COLORS}, "Track colour")},
    {value: "flat", label: "Clear envelope", icon: "mdi:vector-polyline-remove", disabled: !track.envelope.length, run: () => act.updateTrack(track.id, {envelope: []}, "Clear envelope")},
    {value: "export", label: "Export track…", icon: "mdi:export", group: true, run: () => onexport(track.id)},
    {value: "remove", label: "Remove track", icon: "mdi:delete-outline", run: () => act.removeTrack(track.id)},
  ]);
</script>

<div class="header" class:selected style:--track-color="var(--track-{track.color % TRACK_COLORS})" role="group" aria-label="{track.name} controls">
  <div class="theme-toolbar">
    <Menu label="Track menu" icon="mdi:square" items={menu} width={1} squares={7} />
    <input class="theme-control name" value={track.name} aria-label="Track name" onfocus={() => select()} onkeydown={e => { e.stopPropagation(); if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); }}
      onchange={e => act.updateTrack(track.id, {name: e.currentTarget.value.trim() || track.name}, "Rename track")} />
    <button class="theme-control icon-button" class:active={track.mute} class:muted={track.mute} type="button" title="Mute" aria-pressed={track.mute} onclick={() => act.updateTrack(track.id, {mute: !track.mute}, track.mute ? "Unmute" : "Mute")}><iconify-icon icon={track.mute ? "mdi:volume-off" : "mdi:volume-high"}></iconify-icon></button>
    <button class="theme-control icon-button" class:active={track.solo} type="button" title="Solo" aria-pressed={track.solo} onclick={() => act.updateTrack(track.id, {solo: !track.solo}, track.solo ? "Unsolo" : "Solo")}><iconify-icon icon="mdi:headphones"></iconify-icon></button>
  </div>
  {#if track.height >= 2}
    <div class="theme-toolbar">
      <span class="joined-control bar-label sq-1" title="Volume"><iconify-icon icon="mdi:tune-vertical-variant"></iconify-icon></span>
      <Slider label="{track.name} volume" value={volume} min={VOLUME_RANGE[0]} max={VOLUME_RANGE[1]} step={VOLUME_STEP} origin={0} oninput={v => slide("volume", v)} onchange={v => commit("volume", v)} />
      <span class="joined-control bar-readout sq-2">{volumeText(volume)}</span>
    </div>
  {/if}
  {#if track.height >= BODY_ROWS}
    <div class="theme-toolbar">
      <span class="joined-control bar-label sq-1" title="Pan"><iconify-icon icon="mdi:pan-horizontal"></iconify-icon></span>
      <Slider label="{track.name} pan" value={pan} min={-1} max={1} step={PAN_STEP} origin={0} oninput={v => slide("pan", v)} onchange={v => commit("pan", v)} />
      <span class="joined-control bar-readout sq-2">{panText(pan)}</span>
    </div>
  {/if}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the name field and Ctrl+click select by keyboard and mouse; this is extra room) -->
  <div class="rest" onclick={select}>
    {#each Array.from({length: Math.max(0, track.height - BODY_ROWS)}) as _}<div class="theme-toolbar"></div>{/each}
  </div>
</div>

<style>
  .header { display: flex; flex-direction: column; width: var(--header-width); flex: none; }
  .rest { display: flex; flex-direction: column; }
  .rest .theme-toolbar, .header > .theme-toolbar + .rest > .theme-toolbar:first-child { margin-top: calc(-1 * var(--line-width)); }
  .header :global(.dd-trigger iconify-icon) { color: var(--track-color); }
  .name { flex: 1; min-width: var(--zero); height: var(--full); padding: var(--zero) var(--text-inset); background: var(--panel); color: var(--text); font-family: var(--font-interface); font-size: var(--font-size-normal); }
  .selected .name { color: var(--accent); }
  .muted { color: var(--meter-clip); }
  .bar-label { justify-content: center; padding: var(--zero); }
  .bar-readout { justify-content: flex-end; }
</style>
