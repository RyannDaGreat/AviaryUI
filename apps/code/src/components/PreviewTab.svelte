<!--
  PreviewTab — the live preview tab of an HTML page: the workspace's files (unsaved edits included) rendered in a
  sandboxed frame. It rebuilds as you type. Console messages go to the Output panel.

  Props: path {string} the page shown first
-->
<script>
  import {untrack} from "svelte";
  import PreviewPane from "../lib/preview/PreviewPane.svelte";
  import {snapshotWithBuffers, edits} from "../lib/editor/buffers.svelte.js";
  import {vfs} from "../lib/workspace.svelte.js";
  import {openFile} from "../lib/layout.svelte.js";
  import {ui, addOutput} from "../lib/ui.svelte.js";

  let {path} = $props();
  let entry = $state(untrack(() => path));  // the page shown first; the pane then follows its own links
  const files = $derived.by(() => { void edits.count; void vfs.version; return snapshotWithBuffers(); });

  /** Command. A link or a console message pointed at a workspace file: open it, at the position if there is one. */
  function openAt(file, position) {
    if (position) ui.reveal = {path: file, line: position.line, column: position.column, length: 0, nonce: Date.now()};
    openFile(file);
  }
</script>

<div class="tab"><PreviewPane {files} bind:entry stacked onconsole={addOutput} onopenfile={openAt} /></div>

<style>
  .tab { position: absolute; inset: var(--zero); display: flex; flex-direction: column; }
</style>
