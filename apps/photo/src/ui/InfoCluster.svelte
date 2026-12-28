<!-- InfoCluster: the document's size and the pointer's position in it, in fixed-width readouts at the photo's bottom-right corner. -->
<script>
  import {app, activeEditor} from "../state/app.svelte.js";

  let editor = $derived(activeEditor());
  let at = $derived(app.cursor.inside ? `${Math.floor(app.cursor.x)}, ${Math.floor(app.cursor.y)}` : "—");
  let selection = $derived(editor?.doc.selection ? "Selection" : null);
</script>

<div class="theme-toolbar framed" role="status" aria-label="Document information">
  {#if selection}<span class="bar-readout joined-control sq-3" title="A selection is active">{selection}</span>{/if}
  <span class="bar-readout joined-control sq-4" aria-label="Pointer position" title="Pointer (px)">{editor ? at : "—"}</span>
  <span class="bar-readout joined-control sq-4" aria-label="Document size" title="Document size (px)">{editor ? `${editor.doc.width} × ${editor.doc.height}` : "—"}</span>
</div>
