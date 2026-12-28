<!--
  Track headers: one row per playlist track, left of the clip area. Colour (opens the palette), name (double-click renames),
  a mute and a solo button. The rows scroll with the clip area (view.scrollY) and share its row pitch, so lines meet.
  Props: pitch (row pitch in pixels).
-->
<script>
  import {tick} from "svelte";
  import ColorSwatch from "./ColorSwatch.svelte";
  import {app, edit, toggleSolo} from "../state/app.svelte.js";
  import {playlistAudibility} from "../model/solo.js";
  import {view} from "../state/views.svelte.js";

  let {pitch} = $props();

  const heard = $derived(playlistAudibility(app.project.tracks));
  let renaming = $state(null);  // track index being renamed
  let draft = $state("");
  let input = $state();

  /** Command. Start renaming a track: show the field with its current name selected. */
  async function startRename(index) {
    renaming = index;
    draft = app.project.tracks[index].name;
    await tick();
    input?.select();
  }

  /** Command. Apply the rename (one undo step); an empty name keeps the old one. */
  function commitRename() {
    if (renaming === null) return;
    const index = renaming, name = draft.trim();
    renaming = null;
    if (name && name !== app.project.tracks[index].name) edit(project => { project.tracks[index].name = name; });
  }

  /** Command. Key in the rename field: Enter applies, Escape drops the change. */
  function renameKey(event) {
    if (event.key === "Enter") commitRename();
    else if (event.key === "Escape") { event.stopPropagation(); renaming = null; }
  }
</script>

<div class="headers" role="list" aria-label="Tracks">
  <div class="scroll" style:transform={`translateY(${-view.scrollY}px)`}>
    {#each app.project.tracks as track, index}
      <div class="header" role="listitem" style:height={`calc(${pitch}px + var(--line-width))`} style:margin-top={index ? "calc(-1 * var(--line-width))" : undefined}>
        <div class="cell color"><ColorSwatch value={track.color} label={`Colour of ${track.name}`} onchange={value => edit(() => { track.color = value; })} /></div>
        {#if renaming === index}
          <input class="cell name edit" aria-label={`Name of track ${index + 1}`} bind:this={input} bind:value={draft} onkeydown={renameKey} onblur={commitRename} />
        {:else}
          <button class="cell name" type="button" class:muted={!heard[index]} title="Rename: double-click" ondblclick={() => startRename(index)}><span>{track.name}</span></button>
        {/if}
        <button class="cell mute" type="button" class:active={track.mute} aria-pressed={track.mute} aria-label={`Mute ${track.name}`} title="Mute" onclick={() => edit(() => { track.mute = !track.mute; })}>M</button>
        <button class="cell mute" type="button" class:active={track.solo} aria-pressed={track.solo} aria-label={`Solo ${track.name}`} title="Solo (Alt-click: only this)" onclick={event => toggleSolo(track, event)}>S</button>
      </div>
    {/each}
  </div>
</div>

<style>
  .headers { position: relative; overflow: hidden; width: var(--playlist-header-width); flex: none; }
  .scroll { position: absolute; inset: var(--zero) var(--zero) auto var(--zero); will-change: transform; }
  .header { display: flex; background: var(--panel); }
  .cell { position: relative; margin: var(--zero) var(--zero) var(--zero) calc(-1 * var(--line-width)); border: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); padding: var(--zero); min-width: var(--zero); font: inherit; }
  .header > .cell:first-child { margin-left: var(--zero); }
  .color { width: var(--toolbar-height); flex: none; border: var(--zero); }  /* the palette button draws this cell's frame */
  .color :global(.dd-trigger) { background: var(--panel); }
  .name { flex: 1; display: flex; align-items: center; padding: var(--zero) var(--text-inset); text-align: left; cursor: default; overflow: hidden; }
  .name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name.muted { color: var(--muted); }
  .name.edit { outline: none; cursor: text; border-color: var(--accent); z-index: var(--sticky-layer); }
  .mute { width: var(--toolbar-height); flex: none; cursor: pointer; font-family: var(--font-label); font-size: var(--font-size-small); color: var(--muted); }
  .mute.active { color: var(--accent-contrast); background: var(--accent); }
  .cell:is(button):hover { background: var(--hover); border-color: var(--strong-line); z-index: var(--sticky-layer); }
  .mute.active:hover { background: var(--accent); }
  .cell:is(button):focus { outline: none; border-color: var(--strong-line); z-index: var(--sticky-layer); }
</style>
