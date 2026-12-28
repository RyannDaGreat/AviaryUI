<!--
  Editor: CodeMirror 6 for the sketch tabs. One EditorView; each file keeps its own EditorState (so each tab has its own undo history).
  Diagnostics from the compiler show as squiggles and in the gutter. Completion: core API, libraries, words of the sketch.
-->
<script>
  import {onMount} from "svelte";
  import {EditorState} from "@codemirror/state";
  import {EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor, rectangularSelection, crosshairCursor, highlightSpecialChars} from "@codemirror/view";
  import {defaultKeymap, history, historyKeymap, indentWithTab} from "@codemirror/commands";
  import {syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput, foldGutter, foldKeymap} from "@codemirror/language";
  import {closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap} from "@codemirror/autocomplete";
  import {searchKeymap, highlightSelectionMatches} from "@codemirror/search";
  import {lintGutter, setDiagnostics, lintKeymap} from "@codemirror/lint";
  import {cpp} from "@codemirror/lang-cpp";
  import {tags} from "@lezer/highlight";
  import {sketchCompletions} from "./completion.js";

  let {files, active, diagnostics = [], onedit = () => {}, onrun = () => {}} = $props();

  let host = $state(), view;
  const states = new Map();  // file name -> EditorState
  let shown = null;

  const highlight = HighlightStyle.define([
    {tag: [tags.keyword, tags.controlKeyword, tags.modifier, tags.operatorKeyword], color: "var(--code-keyword)"},
    {tag: [tags.typeName, tags.className, tags.namespace], color: "var(--code-type)"},
    {tag: [tags.string, tags.special(tags.string)], color: "var(--code-string)"},
    {tag: [tags.number, tags.bool, tags.character], color: "var(--code-number)"},
    {tag: [tags.lineComment, tags.blockComment], color: "var(--code-comment)", fontStyle: "italic"},
    {tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "var(--code-function)"},
    {tag: [tags.processingInstruction, tags.macroName, tags.meta], color: "var(--code-preproc)"},
    {tag: [tags.standard(tags.variableName), tags.atom], color: "var(--code-constant)"},
    {tag: [tags.operator, tags.punctuation], color: "var(--code-operator)"},
  ]);

  const theme = EditorView.theme({
    "&": {height: "100%", color: "var(--text)", backgroundColor: "var(--panel)", fontSize: "var(--editor-font-size)"},
    ".cm-scroller": {fontFamily: "var(--font-code)", lineHeight: "var(--editor-line-height)", overflow: "auto"},
    ".cm-content": {caretColor: "var(--accent)"},
    ".cm-cursor": {borderLeftColor: "var(--accent)"},
    ".cm-gutters": {backgroundColor: "var(--panel)", color: "var(--muted)", border: "none", borderRight: "var(--line-width) solid var(--line)"},
    ".cm-lineNumbers .cm-gutterElement": {padding: "0 var(--space-small) 0 var(--space-medium)"},
    ".cm-activeLine": {backgroundColor: "var(--editor-active-line)"},
    ".cm-activeLineGutter": {backgroundColor: "var(--editor-active-line)", color: "var(--text)"},
    "&.cm-focused": {outline: "none"},
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {backgroundColor: "var(--selection)"},
    ".cm-selectionMatch": {backgroundColor: "var(--editor-match)"},
    ".cm-matchingBracket": {backgroundColor: "var(--editor-match)", outline: "var(--line-width) solid var(--strong-line)"},
    ".cm-tooltip": {backgroundColor: "var(--raised)", border: "var(--line-width) solid var(--strong-line)", color: "var(--text)", borderRadius: "0"},
    ".cm-tooltip-autocomplete > ul": {fontFamily: "var(--font-code)", fontSize: "var(--font-size-small)"},
    ".cm-tooltip-autocomplete ul li[aria-selected]": {backgroundColor: "var(--accent)", color: "var(--accent-contrast)"},
    ".cm-completionDetail": {color: "var(--muted)", fontStyle: "normal", marginLeft: "var(--space-medium)"},
    ".cm-completionInfo": {fontFamily: "var(--font-interface)", fontSize: "var(--font-size-small)", maxWidth: "30rem"},
    ".cm-tooltip.cm-tooltip-lint": {fontSize: "var(--font-size-small)"},
    ".cm-lintRange-error": {backgroundImage: "none", textDecoration: "underline wavy var(--color-error)", textUnderlineOffset: "0.2em"},
    ".cm-lintRange-warning": {backgroundImage: "none", textDecoration: "underline wavy var(--color-warn)", textUnderlineOffset: "0.2em"},
    ".cm-lint-marker": {width: "var(--diagnostic-dot)", height: "var(--diagnostic-dot)"},
    ".cm-foldGutter .cm-gutterElement": {cursor: "pointer", color: "var(--muted)"},
    ".cm-panels": {backgroundColor: "var(--raised)", color: "var(--text)", borderTop: "var(--line-width) solid var(--strong-line)"},
    ".cm-panels input, .cm-panels button": {fontFamily: "var(--font-interface)", fontSize: "var(--font-size-small)", color: "var(--text)", backgroundColor: "var(--panel)", border: "var(--line-width) solid var(--line)", borderRadius: "0"},
    ".cm-searchMatch": {backgroundColor: "var(--editor-match)"},
  });

  /** Query. A fresh EditorState for a file. */
  function makeState(file) {
    return EditorState.create({doc: file.text, extensions: [
      lineNumbers(), highlightActiveLineGutter(), highlightSpecialChars(), history(), foldGutter(), drawSelection(), dropCursor(), EditorState.allowMultipleSelections.of(true),
      indentOnInput(), bracketMatching(), closeBrackets(), rectangularSelection(), crosshairCursor(), highlightActiveLine(), highlightSelectionMatches(), lintGutter(),
      autocompletion({override: [sketchCompletions], icons: false}),
      keymap.of([{key: "Mod-Enter", run: () => { onrun(); return true; }}, ...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, ...lintKeymap, indentWithTab]),
      cpp(), syntaxHighlighting(highlight), theme,
      EditorView.updateListener.of(update => { if (update.docChanged) onedit(shown, update.state.doc.toString()); }),
    ]});
  }

  /** Command. Shows file `name` in the view, remembering the state of the one shown before. */
  function show(name) {
    if (!view) return;
    if (shown) states.set(shown, view.state);
    const file = files.find(f => f.name === name);
    if (!file) return;
    if (!states.has(name)) states.set(name, makeState(file));
    shown = name;
    view.setState(states.get(name));
    pushDiagnostics();
  }

  /** Command. Sends the compiler's diagnostics for the shown file to the editor. */
  function pushDiagnostics() {
    if (!view || !shown) return;
    const doc = view.state.doc;
    const marks = diagnostics.filter(d => d.file === shown && d.line >= 1 && d.line <= doc.lines).map(d => {
      const line = doc.line(d.line);
      const from = Math.min(line.to, line.from + Math.max(0, (d.col ?? 1) - 1));
      const word = /^[\w]+/.exec(doc.sliceString(from, line.to));
      return {from, to: word ? from + word[0].length : Math.max(from + 1, Math.min(line.to, from + 1)), severity: d.severity === "error" ? "error" : d.severity === "warning" ? "warning" : "info", message: d.message};
    });
    view.dispatch(setDiagnostics(view.state, marks));
  }

  /** Command. Replaces the text of a file from outside (open, demo): drops its state so it is rebuilt. */
  export function reset() {
    states.clear();
    shown = null;
    show(active);
  }
  /** Command. Keeps a file's editor state (undo history) when its tab is renamed. */
  export function rename(oldName, newName) {
    if (shown === oldName) shown = newName;
    if (states.has(oldName)) { states.set(newName, states.get(oldName)); states.delete(oldName); }
  }
  /** Command. Moves the cursor to a line of the shown file and focuses the editor. */
  export function goto(line, col = 1) {
    const doc = view.state.doc;
    const ln = doc.line(Math.min(Math.max(line, 1), doc.lines));
    view.dispatch({selection: {anchor: Math.min(ln.to, ln.from + col - 1)}, scrollIntoView: true});
    view.focus();
  }
  /** Command. Focuses the editor. */
  export const focus = () => view?.focus();

  onMount(() => {
    view = new EditorView({parent: host, state: EditorState.create({doc: ""})});
    show(active);
    return () => view.destroy();
  });

  $effect(() => { void active; show(active); });
  $effect(() => { void diagnostics; pushDiagnostics(); });
  $effect(() => { void files.length; for (const name of [...states.keys()]) if (!files.some(f => f.name === name)) states.delete(name); });
</script>

<div class="editor" bind:this={host}></div>

<style>
  .editor { height: var(--full); min-height: var(--zero); overflow: hidden; background: var(--panel); }
</style>
