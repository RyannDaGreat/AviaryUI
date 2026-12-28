<script>
  /**
   * The Labels tab: every label of the project as a row (start time, text, delete). A click on the time selects the
   * label's region; the text edits in place. Add makes a label over the selection; Import and Export read and write
   * Audacity-style label text files.
   */
  import {session} from "../state.svelte.js";
  import * as act from "../actions.js";
  import {formatTime} from "../audio/model.js";

  /** Command. Renames a label when its text field is committed. */
  const rename = (label, event) => { const text = event.currentTarget.value; if (text !== label.text) act.updateLabel(label.id, {text}, "Edit label"); };
</script>

<div class="panel">
  <div class="theme-toolbar">
    <button class="theme-control sq-3" type="button" disabled={!session.project.tracks.length} onclick={() => act.addLabel()}><iconify-icon icon="mdi:label-outline"></iconify-icon>Add</button>
    <button class="theme-control sq-3" type="button" onclick={() => act.importLabels()}>Import</button>
    <button class="theme-control sq-3" type="button" disabled={!session.project.labels.length} onclick={() => act.exportLabels()}>Export</button>
    <span class="bar-fill"></span>
    <span class="bar-readout sq-3">{session.project.labels.length}</span>
  </div>
  <div class="list">
    {#each session.project.labels as label (label.id)}
      <div class="theme-toolbar">
        <button class="theme-control sq-4 time" type="button" title="Select region" onclick={() => act.selectLabel(label)}>{formatTime(label.start, session.rate)}</button>
        <input class="theme-control text" value={label.text} placeholder="Label" aria-label="Label text" onchange={event => rename(label, event)} onkeydown={event => { event.stopPropagation(); if (event.key === "Enter") event.currentTarget.blur(); }} />
        <button class="theme-control icon-button" type="button" title="Delete label" aria-label="Delete label" onclick={() => act.removeLabel(label.id)}><iconify-icon icon="mdi:close"></iconify-icon></button>
      </div>
    {:else}
      <p class="hint">No labels yet. Select a region and press B to name it: a label marks a spot or a stretch of the timeline and saves with the project.</p>
    {/each}
  </div>
</div>

<style>
  .panel { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); }
  .list { flex: 1; min-height: var(--zero); overflow: hidden auto; margin-top: calc(-1 * var(--line-width)); }
  .list .theme-toolbar:first-child { margin-top: var(--zero); }
  .time { font-family: var(--font-code); text-transform: none; justify-content: center; }
  .text { flex: 1; min-width: var(--zero); padding: var(--zero) var(--text-inset); background: var(--panel); font-family: var(--font-interface); font-size: var(--font-size-normal); }
  .hint { margin: var(--zero); padding: var(--space-medium) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; letter-spacing: normal; }
</style>
