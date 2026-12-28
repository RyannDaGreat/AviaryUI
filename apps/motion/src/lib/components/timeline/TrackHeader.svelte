<!--
  A track's header cell: a one-square bar with the track name (click targets the track for paste and drops,
  double-click renames) and its switches, then the rest of the row's height. Columns line up across tracks: Lock is
  always last, the output switch (Hide on video, Mute on audio) next to it, Solo (audio only) before that; the name fills
  what is left. The row's bottom line resizes the row.
-->
<script>
  import {tick} from "svelte";
  import {commit} from "../../store.svelte.js";
  import {refreshPlayback} from "../../player.svelte.js";
  import {view} from "./view.svelte.js";
  import {pressRowResize} from "./gestures.js";

  let {track, height, minimum} = $props();

  let renaming = $state(false), input = $state();
  const audio = $derived(track.kind === "audio");

  /** Command. Flips one switch of the track (one undo step); audio switches restart playback so the change is heard. */
  function flip(key, label) {
    commit(`${label} ${track.name}`, project => {
      const target = project.tracks.find(entry => entry.id === track.id);
      target[key] = !target[key];
    });
    if (audio) refreshPlayback();
  }

  /** Command. Opens the inline name field. */
  async function startRename() {
    renaming = true;
    await tick();
    input.select();
  }

  /** Command. Applies the typed name (an empty name keeps the old one). Escape restores the old name first, so the blur closes without a change. */
  function finishRename() {
    const name = input.value.trim();
    renaming = false;
    if (!name || name === track.name) return;
    commit("Rename track", project => { project.tracks.find(entry => entry.id === track.id).name = name; });
  }
</script>

<div class="header" class:target={view.trackId === track.id} style:height="{height}px">
  <div class="theme-toolbar bar" aria-label="{track.name} track">
    {#if renaming}
      <label class="joined-control bar-field name-field">
        <input bind:this={input} value={track.name} aria-label="Track name" onblur={finishRename}
          onkeydown={event => { if (event.key === "Enter") input.blur(); if (event.key === "Escape") { input.value = track.name; input.blur(); } event.stopPropagation(); }} />
      </label>
    {:else}
      <button class="theme-control name" class:on={view.trackId === track.id} type="button" aria-pressed={view.trackId === track.id} title="Target track"
        onclick={() => view.trackId = track.id} ondblclick={startRename}>
        <iconify-icon icon={audio ? "mdi:waveform" : "mdi:filmstrip"}></iconify-icon><span>{track.name}</span>
      </button>
    {/if}
    {#if audio}
      <button class="icon-button theme-control" class:on={track.solo} type="button" aria-pressed={track.solo} aria-label="Solo" onclick={() => flip("solo", "Solo")}><iconify-icon icon="mdi:headphones"></iconify-icon></button>
      <button class="icon-button theme-control" class:on={track.muted} type="button" aria-pressed={track.muted} aria-label="Mute" onclick={() => flip("muted", "Mute")}><iconify-icon icon={track.muted ? "mdi:volume-off" : "mdi:volume-high"}></iconify-icon></button>
    {:else}
      <button class="icon-button theme-control" class:on={track.hidden} type="button" aria-pressed={track.hidden} aria-label="Hide" onclick={() => flip("hidden", "Hide")}><iconify-icon icon={track.hidden ? "mdi:eye-off-outline" : "mdi:eye-outline"}></iconify-icon></button>
    {/if}
    <button class="icon-button theme-control" class:on={track.locked} type="button" aria-pressed={track.locked} aria-label="Lock" onclick={() => flip("locked", "Lock")}><iconify-icon icon={track.locked ? "mdi:lock-outline" : "mdi:lock-open-variant-outline"}></iconify-icon></button>
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="resize" title="Row height" onpointerdown={event => pressRowResize(event, track.id, height, minimum)}></div>
</div>

<style>
  .header {
    --resize-hit: calc(var(--toolbar-height) / 8);  /* the row line's grab zone, half on each side */
    position: relative; box-sizing: border-box; background: var(--panel);
    border-right: var(--line-width) solid var(--line);
  }
  .bar { margin-right: calc(-1 * var(--line-width)); }  /* the last switch's right border is the header column's line */
  .name { flex: 1; min-width: var(--zero); display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--text-inset); font-size: var(--font-size-normal); text-transform: none; letter-spacing: normal; }
  .name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name iconify-icon { flex: none; color: var(--muted); }
  .name.on iconify-icon { color: var(--accent); }
  .name-field { flex: 1; min-width: var(--zero); }
  .resize { position: absolute; left: var(--zero); right: var(--zero); bottom: calc(-1 * var(--resize-hit) / 2); height: var(--resize-hit); cursor: row-resize; z-index: 3; }
</style>
