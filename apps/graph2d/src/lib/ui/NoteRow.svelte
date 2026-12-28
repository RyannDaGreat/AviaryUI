<!--
  NoteRow — a free-text note between expressions (a label, an explanation).
-->
<script>
  import {graph} from "../state/doc.svelte.js";
  import {reorder} from "../../aviary/javascript/reorder.js";

  let {item, index, selected, onselect, onremove, grip} = $props();
  let area;

  /** Command. Focuses the note's text, caret at the end (a note just added from the Add menu). */
  export function focus() {
    area?.focus();
    area?.setSelectionRange(area.value.length, area.value.length);
  }

  /** Command. Stores the note text (one undo step per burst of typing). */
  function change(text) {
    graph.update(item.id, {text}, `note:${item.id}`);
  }
</script>

<article class="row" class:selected data-row={item.id} aria-label="Note {index + 1}">
  <div class="gutter" use:reorder={grip}><iconify-icon icon="mdi:text"></iconify-icon></div>
  <div class="body">
    <textarea bind:this={area} class="plain" value={item.text} placeholder="Write a note" aria-label="Note text" onfocus={onselect} oninput={event => change(event.currentTarget.value)}></textarea>
  </div>
  <button class="tool" type="button" aria-label="Delete row" onclick={onremove}><iconify-icon icon="mdi:close"></iconify-icon></button>
</article>

<style>
  .row { display: flex; background: var(--panel); border-bottom: var(--line-width) solid var(--line); }
  .row.selected { background: var(--selection); }
  .gutter { width: var(--gutter-width); flex: none; display: grid; place-items: start center; padding-top: calc((var(--math-min-height) - var(--icon-size)) / 2); color: var(--muted); }
  .body { flex: 1; min-width: var(--zero); }
  textarea { font-family: var(--font-interface); font-size: var(--font-size-normal); resize: none; field-sizing: content; min-height: var(--math-min-height); padding: calc((var(--math-min-height) - 1lh) / 2) var(--space-small); height: auto; line-height: 1.5; display: block; }
  .tool { width: var(--row-tool-size); height: var(--row-tool-size); margin-top: calc((var(--math-min-height) - var(--row-tool-size)) / 2); flex: none; display: grid; place-items: center; background: transparent; border: var(--zero); color: var(--muted); cursor: pointer; opacity: var(--opacity-idle); }
  .tool:hover { background: var(--hover); color: var(--text); opacity: 1; }
  .tool iconify-icon { transform: none; }
</style>
