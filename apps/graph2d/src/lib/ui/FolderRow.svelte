<!--
  FolderRow — a titled group of rows: collapse it, hide all its curves, rename it, delete it with its rows.
-->
<script>
  import {graph} from "../state/doc.svelte.js";
  import {reorder} from "../../aviary/javascript/reorder.js";

  let {item, index, selected, count, onselect, onremove, grip} = $props();

  /** Command. Folds or unfolds the folder. */
  function toggle() { graph.update(item.id, {collapsed: !item.collapsed}); }
  /** Command. Shows or hides every curve in the folder. */
  function toggleVisible() { graph.update(item.id, {hidden: !item.hidden}); }
  /** Command. Stores the folder's title (one undo step per burst of typing). */
  function rename(title) { graph.update(item.id, {title}, `folder:${item.id}`); }
</script>

<article class="row" class:selected data-row={item.id} aria-label="Folder {index + 1}">
  <div class="gutter" use:reorder={grip}>
    <button class="tool" type="button" aria-expanded={!item.collapsed} aria-label={item.collapsed ? "Unfold folder" : "Fold folder"} onclick={toggle}>
      <iconify-icon icon={item.collapsed ? "mdi:chevron-right" : "mdi:chevron-down"}></iconify-icon>
    </button>
  </div>
  <div class="title"><input class="plain" value={item.title} placeholder="Folder name" aria-label="Folder name" onfocus={onselect} oninput={event => rename(event.currentTarget.value)} /></div>
  <span class="count">{count}</span>
  <button class="tool" type="button" aria-pressed={!item.hidden} aria-label={item.hidden ? "Show folder" : "Hide folder"} onclick={toggleVisible}>
    <iconify-icon icon={item.hidden ? "mdi:eye-off-outline" : "mdi:eye-outline"}></iconify-icon>
  </button>
  <button class="tool" type="button" aria-label="Delete folder" onclick={onremove}><iconify-icon icon="mdi:close"></iconify-icon></button>
</article>

<style>
  .row { display: flex; align-items: center; height: var(--toolbar-height); background: color-mix(in srgb, var(--text) 4%, var(--panel)); border-bottom: var(--line-width) solid var(--line); }
  .row.selected { background: var(--selection); }
  .gutter { width: var(--gutter-width); flex: none; display: grid; place-items: center; }
  .title { flex: 1; min-width: var(--zero); height: var(--full); }
  .title input { font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-size: var(--font-size-small); }
  .count { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); padding: var(--zero) var(--space-small); }
  .tool { width: var(--row-tool-size); height: var(--row-tool-size); display: grid; place-items: center; background: transparent; border: var(--zero); color: var(--muted); cursor: pointer; }
  .tool:hover { background: var(--hover); color: var(--text); }
  .tool[aria-pressed="false"] { color: var(--muted); }
  .tool iconify-icon { transform: none; }
</style>
