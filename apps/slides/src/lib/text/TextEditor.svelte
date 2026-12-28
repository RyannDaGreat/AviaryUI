<!--
  TextEditor — the canvas's in-place text editor. The canvas mounts it inside its world layer (slide units) while
  app.editingTextId is set: it finds that element (the current slide's, or the master's/layout's in master view),
  sits on the element's box (position, size, rotation) and edits its text with TextBodyEditor, drawn exactly like the
  rendered text (TextBody hides that element's own text meanwhile). The canvas gives a shape without text an empty
  body before editing starts. Escape (or the canvas clearing app.editingTextId) ends editing; the shape stays selected.
-->
<script>
  import {app, editableElements, currentLayout} from "../state/app.svelte.js";
  import {findElement, resolveElement} from "../model/deck.js";
  import {stopTextEditing} from "../../canvas/commands.svelte.js";
  import {textSession} from "./session.svelte.js";
  import {refitElement} from "./commands.js";
  import {geomInsets} from "../model/text.js";
  import TextBodyEditor from "./TextBodyEditor.svelte";

  let {id} = $props();
  const el = $derived(findElement(editableElements(), id));
  const shown = $derived(el && (app.view === "master" ? el : resolveElement(el, currentLayout())));
  const start = textSession.startPoint;
  textSession.startPoint = null;
</script>

{#if shown?.text}
  <div class="text-editor" style:left="{shown.x}px" style:top="{shown.y}px" style:width="{shown.w}px" style:height="{shown.h}px"
    style:transform={shown.rot ? `rotate(${shown.rot}deg)` : null}>
    <TextBodyEditor body={el?.text} view={shown?.text} theme={app.deck.theme} inset={shown ? geomInsets(shown) : undefined} refit={() => refitElement(el)} onexit={stopTextEditing} {start} label="{el?.name ?? 'Shape'} text" />
  </div>
{/if}

<style>
  .text-editor { position: absolute; transform-origin: 50% 50%; z-index: var(--sticky-layer); }
</style>
