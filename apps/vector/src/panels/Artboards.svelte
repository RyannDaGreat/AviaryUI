<!-- Artboards: one row per artboard with its size. Click to select and show it, double-click to rename, the trash button deletes. -->
<script>
  import {produce} from "immer";
  import {editor} from "../editor/store.svelte.js";
  import {fit, removeArtboard} from "../editor/actions.js";

  let renaming = $state(null);
  const boards = $derived(editor.doc.artboards);

  /** Command. Selects an artboard (its properties show in the inspector) and brings it into view. */
  function pick(board) {
    editor.select([]);
    editor.artboardId = board.id;
    fit({x: board.x, y: board.y, w: board.w, h: board.h});
  }
  /** Command. Ends renaming and gives the artboard the trimmed new name, unless it is empty or unchanged. */
  const rename = (board, value) => { renaming = null; if (value.trim() && value !== board.name) editor.edit(doc => produce(doc, d => { d.artboards.find(a => a.id === board.id).name = value.trim(); })); };

  /** Command. Svelte action: focuses an input and selects its text. */
  const focusSelect = el => { el.focus(); el.select(); };
</script>

<div class="boards" role="list" aria-label="Artboards">
  {#each boards as board (board.id)}
    <div class="row" role="listitem" class:selected={editor.artboardId === board.id}>
      {#if renaming === board.id}
        <iconify-icon class="kind" icon="mdi:artboard"></iconify-icon>
        <input class="rename" aria-label="Artboard name" value={board.name} use:focusSelect onblur={e => rename(board, e.target.value)} onkeydown={e => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") { e.target.value = board.name; renaming = null; } e.stopPropagation(); }} />
        <span class="size">{board.w} × {board.h}</span>
      {:else}
        <button class="pick" type="button" onclick={() => pick(board)} ondblclick={() => { renaming = board.id; }}><iconify-icon class="kind" icon="mdi:artboard"></iconify-icon><span class="name">{board.name}</span><span class="size">{board.w} × {board.h}</span></button>
      {/if}
      <button class="flag" type="button" aria-label="Delete {board.name}" disabled={boards.length < 2} onclick={() => removeArtboard(board)}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
    </div>
  {/each}
</div>

<style>
  .boards { height: var(--full); overflow-y: auto; background: var(--panel); }
  .row { display: flex; align-items: center; gap: var(--space-small); height: var(--row-height); padding-left: var(--space-small); border-bottom: var(--line-width) solid var(--line); }
  .pick { flex: 1; min-width: var(--zero); height: var(--full); display: flex; align-items: center; gap: var(--space-small); padding: var(--zero); border: var(--zero); background: none; color: inherit; cursor: default; text-align: left; }
  .row:hover { background: var(--hover); }
  .row.selected { background: var(--selection); color: var(--accent); }
  .kind { flex: none; color: var(--muted); }
  .row.selected .kind { color: var(--accent); }
  .name { flex: 1; min-width: var(--zero); text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .size { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
  .rename { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); border-bottom: var(--line-width) solid var(--accent); background: var(--background); color: var(--text); outline: none; padding: var(--zero) var(--space-small); }
  .flag { flex: none; width: var(--row-height); height: var(--row-height); display: grid; place-items: center; padding: var(--zero); border: var(--zero); background: none; color: var(--muted); cursor: pointer; }
  .flag:hover:not(:disabled) { color: var(--accent); }
  .flag:disabled { opacity: var(--disabled-ink); cursor: default; }
</style>
