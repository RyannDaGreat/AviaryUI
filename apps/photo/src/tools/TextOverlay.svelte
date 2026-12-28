<!--
  TextOverlay: the field the text is typed into, placed on the photo where the text will be, in the text's own font and
  (zoomed) size. The layer underneath already shows the text, so the field itself is see-through.
-->
<script>
  import {text as textTool, edit} from "./text.svelte.js";
  import {fontString} from "../engine/text.js";

  let {editor} = $props();
  const EM = 1000;  // tracking is stored in thousandths of an em
  let zoom = $derived(editor.view.zoom);
  let style = $derived(edit.text && {
    left: edit.x * zoom + editor.view.panX, top: edit.y * zoom + editor.view.panY,
    font: fontString({...edit.text, size: edit.text.size * zoom}), lineHeight: edit.text.size * edit.text.lineHeight * zoom, spacing: edit.text.tracking * edit.text.size * zoom / EM,
  });
  const focusField = field => field.focus();

  /** Command. Escape and Ctrl+Enter finish; other keys belong to the field (shortcuts do not fire while typing). */
  function keydown(event) {
    event.stopPropagation();
    if (event.key === "Escape" || (event.key === "Enter" && (event.ctrlKey || event.metaKey))) { event.preventDefault(); textTool.commit(editor); }
  }
</script>

{#if edit.open && edit.editorId === editor.id}
  {#key edit.id}
    <textarea class="field" aria-label="Text" value={edit.text.content} use:focusField spellcheck="false" rows="1"
      style:left="{style.left}px" style:top="{style.top}px" style:font={style.font} style:line-height="{style.lineHeight}px" style:letter-spacing="{style.spacing}px" style:text-align={edit.text.align} style:color="transparent" style:caret-color={edit.text.color}
      oninput={event => textTool.input(editor, event.currentTarget.value)} onkeydown={keydown}></textarea>
  {/key}
{/if}

<style>
  .field { position: absolute; pointer-events: auto; field-sizing: content; min-width: var(--text-edit-min-width); margin: var(--zero); padding: var(--zero); border: var(--zero); outline: var(--line-width) dashed var(--overlay-ink); outline-offset: var(--space-small); background: transparent; resize: none; overflow: hidden; white-space: pre; }
</style>
