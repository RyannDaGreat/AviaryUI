<!--
  MarkdownTab — the rendered view of a Markdown file; it follows the file's unsaved text. Code blocks are coloured by
  the editor's own highlighter.

  Props: path {string}
-->
<script>
  import MarkdownPreview from "../lib/markdown/MarkdownPreview.svelte";
  import {monaco} from "../lib/editor/monaco.js";
  import {currentText, snapshotWithBuffers, edits} from "../lib/editor/buffers.svelte.js";
  import {vfs} from "../lib/workspace.svelte.js";
  import {openFile} from "../lib/layout.svelte.js";
  import {settings} from "../lib/settings.svelte.js";
  import {theme} from "../lib/theme.svelte.js";

  let {path} = $props();
  const text = $derived.by(() => { void edits.count; void vfs.version; return vfs.isFile(path) ? currentText(path) : ""; });
  const files = $derived.by(() => { void edits.count; void vfs.version; return snapshotWithBuffers(); });

  /** Command. Syntax-coloured HTML of a code block, in the editor's colours (re-run when the colour theme changes). */
  const highlight = (code, language) => { void theme.mode; void theme.family; return monaco.editor.colorize(code, language || "plaintext", {tabSize: settings.tabSize}); };
</script>

<div class="tab"><MarkdownPreview {text} {path} {files} {highlight} onnavigate={file => openFile(file)} /></div>

<style>
  .tab { position: absolute; inset: var(--zero); display: flex; flex-direction: column; }
</style>
