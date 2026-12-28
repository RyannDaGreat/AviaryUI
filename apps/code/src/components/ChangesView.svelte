<!--
  ChangesView — the files with unsaved edits. Open one, compare it with its saved text, revert it, or save it.
-->
<script>
  import FileIcon from "./FileIcon.svelte";
  import {dirty, save, revert} from "../lib/editor/buffers.svelte.js";
  import {openFile, openTab} from "../lib/layout.svelte.js";
  import {basename} from "../lib/paths.js";
  import {folderLabel} from "../lib/tree.js";
  import {vfs} from "../lib/workspace.svelte.js";

  const paths = $derived(Object.keys(dirty).filter(path => vfs.isFile(path)).sort());
</script>

<div class="changes">
  {#each paths as path (path)}
    <div class="row" role="button" tabindex="0" onclick={() => openFile(path)} onkeydown={event => { if (event.key === "Enter") openFile(path); }}>
      <FileIcon {path} />
      <span class="name">{basename(path)}</span><span class="where muted">{folderLabel(path)}</span>
      <span class="actions">
        <button type="button" aria-label="Compare with saved" title="Compare with saved" onclick={event => { event.stopPropagation(); openTab({kind: "diff", path, other: "saved"}, {group: "side"}); }}><iconify-icon icon="mdi:compare"></iconify-icon></button>
        <button type="button" aria-label="Revert" title="Revert" onclick={event => { event.stopPropagation(); revert(path); }}><iconify-icon icon="mdi:undo-variant"></iconify-icon></button>
        <button type="button" aria-label="Save" title="Save" onclick={event => { event.stopPropagation(); save(path); }}><iconify-icon icon="mdi:content-save-outline"></iconify-icon></button>
      </span>
      <span class="mark" title="Modified">M</span>
    </div>
  {:else}
    <div class="empty">
      <iconify-icon icon="mdi:check-circle-outline"></iconify-icon>
      <p>No unsaved changes.</p>
      <p class="muted">Edited files appear here, with a way to compare each with its saved text.</p>
    </div>
  {/each}
</div>

<style>
  .changes { height: 100%; overflow: auto; }
  .row { display: flex; align-items: center; gap: var(--space-small); height: var(--menu-row-height); padding: var(--zero) var(--space-small); cursor: pointer; white-space: nowrap; }
  .row:hover { background: var(--hover); }
  .name { overflow: hidden; text-overflow: ellipsis; }
  .where { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; font-size: var(--font-size-small); }
  .mark { flex: none; width: var(--icon-size); text-align: center; color: var(--color-modified); font-family: var(--font-code); font-size: var(--font-size-small); }
  .actions { display: none; flex: none; gap: var(--space-small); }
  .row:hover .actions, .row:focus-within .actions { display: flex; }
  .actions button { display: grid; place-items: center; width: var(--icon-size); height: var(--icon-size); padding: var(--zero); border: var(--zero); background: none; color: var(--muted); cursor: pointer; }
  .actions button:hover { color: var(--accent); }
  .empty { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-small); padding: var(--space-large); }
  .empty p { margin: var(--zero); }
  .empty iconify-icon { color: var(--color-added); }
</style>
