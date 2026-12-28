<!--
  Organize: every page as a large tile, filling the desk. Drag tiles to reorder, select with click, Ctrl and Shift; the
  page actions are in the dock at the bottom. Double-click a page to read it.
-->
<script>
  import PageTiles from "./PageTiles.svelte";
  import {app} from "../lib/app.svelte.js";

  let {doc} = $props();

  /** Command. Open a page in the reader (double-click). @param {number} index - Page position @param {boolean} [double] - Only a double click opens */
  function open(index, double = false) {
    if (!double) return;
    doc.view.page = index;
    app.view = "read";
  }
</script>

<div class="organize" data-scroll><PageTiles {doc} large onopen={open} /></div>

<style>
  .organize { position: absolute; inset: var(--zero); overflow: auto; background: var(--desk); padding-bottom: var(--organize-clear); }  /* the last row scrolls clear of the dock */
</style>
