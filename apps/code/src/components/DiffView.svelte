<!--
  DiffView — Monaco's diff editor: a file against its saved text, or against another file. The right side is the live
  file and stays editable. Side by side or inline follows settings.diffInline.

  Props: path {string}; other {string} "saved" or the path of the file on the left
-->
<script>
  import {onMount, untrack} from "svelte";
  import {monaco, editorFont, keepTooltipsAlive} from "../lib/editor/monaco.js";
  import {modelFor} from "../lib/editor/buffers.svelte.js";
  import {fileType} from "../lib/editor/languages.js";
  import {vfs} from "../lib/workspace.svelte.js";
  import {settings} from "../lib/settings.svelte.js";
  import {theme} from "../lib/theme.svelte.js";

  let {path, other} = $props();
  let host, diff, saved = null;

  onMount(() => {
    diff = monaco.editor.createDiffEditor(host, {
      automaticLayout: true, renderSideBySide: !settings.diffInline, originalEditable: false, ...editorFont(), fontSize: settings.fontSize,
      scrollBeyondLastLine: false, renderOverviewRuler: true, ignoreTrimWhitespace: false, enableSplitViewResizing: true, hideUnchangedRegions: {enabled: false},
    });
    return () => { diff.setModel(null); diff.dispose(); saved?.dispose(); keepTooltipsAlive(); };  // detach the models first, then give the tooltips a live editor
  });

  // The two sides: the saved text (a private model kept in step with the file) or another open file.
  $effect(() => {
    const [file, against] = [path, other];
    if (!diff) return;
    untrack(() => {
      saved?.dispose();
      saved = against === "saved" ? monaco.editor.createModel(vfs.exists(file) ? vfs.read(file) : "", fileType(file).language || "plaintext") : null;
      diff.setModel({original: saved ?? modelFor(against), modified: modelFor(file)});
    });
  });
  $effect(() => { void vfs.version; if (saved && vfs.isFile(path) && saved.getValue() !== vfs.read(path)) untrack(() => saved.setValue(vfs.read(path))); });
  $effect(() => { void [settings.diffInline, settings.fontSize, theme.family]; if (diff) diff.updateOptions({renderSideBySide: !settings.diffInline, ...editorFont(), fontSize: settings.fontSize}); });
</script>

<div class="diff" bind:this={host}></div>

<style>
  .diff { position: absolute; inset: var(--zero); }
</style>
