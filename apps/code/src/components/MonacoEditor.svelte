<!--
  MonacoEditor — the code editor of one editor group. It keeps one Monaco editor and swaps the model when the group's
  tab changes (each file's cursor, selection and scroll position are remembered per group). Settings, the colour theme
  and the font follow the app live.

  Props: groupId {number}; path {string} the open file; focused {boolean} whether the group has focus.
-->
<script module>
  import {monaco} from "../lib/editor/monaco.js";
  import {openFile} from "../lib/layout.svelte.js";
  import {ui} from "../lib/ui.svelte.js";

  const viewStates = new Map();  // "<group>|<path>" -> saved view state (cursor, selection, scroll, folds)

  // F12 and "peek" on a symbol defined in another file: Monaco asks the app to show that file.
  monaco.editor.registerEditorOpener({
    openCodeEditor(_source, resource, selection) {
      ui.reveal = selection ? {path: resource.path, line: selection.startLineNumber ?? selection.lineNumber, column: selection.startColumn ?? selection.column, length: 0, nonce: Date.now()} : null;
      openFile(resource.path);
      return true;
    },
  });
</script>

<script>
  import {onMount, untrack} from "svelte";
  import {modelFor} from "../lib/editor/buffers.svelte.js";
  import {vfs} from "../lib/workspace.svelte.js";
  import {registerEditor} from "../lib/editor/editors.js";
  import {editorFont, keepTooltipsAlive, applyBracketColors} from "../lib/editor/monaco.js";
  import {readTokens, theme} from "../lib/theme.svelte.js";
  import {settings} from "../lib/settings.svelte.js";
  import {layout} from "../lib/layout.svelte.js";

  let {groupId, path, focused = false} = $props();
  let host, editor, shownPath = "";

  /** Query. The editor options that come from settings and tokens. */
  function liveOptions() {
    const {"--editor-scrollbar-width": barWidth, "--editor-scrollbar-height": barHeight, "--editor-padding": padding} = readTokens(["--editor-scrollbar-width", "--editor-scrollbar-height", "--editor-padding"]);
    return {
      ...editorFont(), fontSize: settings.fontSize, tabSize: settings.tabSize, wordWrap: settings.wordWrap ? "on" : "off",
      minimap: {enabled: settings.minimap, renderCharacters: false, showSlider: "mouseover"},
      renderWhitespace: settings.whitespace ? "all" : "selection", stickyScroll: {enabled: settings.stickyScroll},
      bracketPairColorization: {enabled: settings.bracketColors}, lineNumbers: settings.lineNumbers ? "on" : "off",
      padding: {top: parseFloat(padding), bottom: parseFloat(padding)},
      scrollbar: {verticalScrollbarSize: parseFloat(barWidth), horizontalScrollbarSize: parseFloat(barHeight), useShadows: false},
    };
  }

  /** Command. Show a file's model in the editor, restoring where the user was in it. */
  function show(file) {
    if (shownPath) viewStates.set(`${groupId}|${shownPath}`, editor.saveViewState());
    shownPath = file;
    editor.setModel(modelFor(file));
    applyBracketColors(settings.bracketColors);
    const state = viewStates.get(`${groupId}|${file}`);
    if (state) editor.restoreViewState(state);
  }

  onMount(() => {
    editor = monaco.editor.create(host, {
      model: null, automaticLayout: true, ...liveOptions(), smoothScrolling: true, cursorSmoothCaretAnimation: "on", cursorBlinking: "smooth",
      scrollBeyondLastLine: false, fontLigatures: true, guides: {bracketPairs: true, indentation: true}, "semanticHighlighting.enabled": true,
      renderLineHighlight: "line", roundedSelection: false, mouseWheelZoom: false, fixedOverflowWidgets: true, contextmenu: true,
      quickSuggestions: {other: true, comments: false, strings: true}, suggest: {showWords: true, preview: true}, folding: true, overviewRulerBorder: false,
      accessibilitySupport: "off", ariaLabel: "Code editor",
    });
    const unregister = registerEditor(groupId, editor);
    const subscriptions = [
      editor.onDidFocusEditorText(() => { layout.activeGroup = groupId; }),
      editor.onDidChangeCursorSelection(() => {
        if (layout.activeGroup !== groupId) return;
        const selections = editor.getSelections() ?? [], {positionLineNumber: line, positionColumn: column} = editor.getSelection();
        ui.cursor = {line, column, selections: selections.length, selected: selections.reduce((sum, range) => sum + editor.getModel().getValueLengthInRange(range), 0)};
      }),
    ];
    show(path);
    return () => {
      viewStates.set(`${groupId}|${shownPath}`, editor.saveViewState());
      subscriptions.forEach(item => item.dispose());
      unregister();
      editor.dispose();
      keepTooltipsAlive();
    };
  });

  // The tab changed to another file, or its model was disposed (another workspace opened with a file at the same path: the
  // editor stays mounted, its model is gone, and the new model has to be shown). A path the new workspace lacks is skipped: the layout replaces that tab next.
  $effect(() => { const file = path; void vfs.version; if (editor && vfs.isFile(file) && (file !== shownPath || editor.getModel() === null)) untrack(() => show(file)); });

  // Settings and tokens (theme changes re-read the font and bar sizes).
  $effect(() => { void [settings.fontSize, settings.tabSize, settings.wordWrap, settings.minimap, settings.whitespace, settings.stickyScroll, settings.bracketColors, settings.lineNumbers, theme.family, theme.mode]; if (editor) { editor.updateOptions(liveOptions()); applyBracketColors(settings.bracketColors); } });

  // A search result or a go-to-definition asked for a position in this file.
  $effect(() => {
    const request = ui.reveal;
    if (!editor || !request || request.path !== path || (layout.activeGroup !== groupId)) return;
    untrack(() => {
      const range = {startLineNumber: request.line, startColumn: request.column, endLineNumber: request.line, endColumn: request.column + request.length};
      editor.setSelection(range);
      editor.revealRangeInCenter(range);
      editor.focus();
      ui.reveal = null;
    });
  });

  // The group took focus from a click elsewhere (tab bar, palette): put the cursor back in the text.
  $effect(() => { if (focused && editor && document.activeElement === document.body) untrack(() => editor.focus()); });
</script>

<div class="editor" bind:this={host}></div>

<style>
  .editor { position: absolute; inset: var(--zero); }
</style>
