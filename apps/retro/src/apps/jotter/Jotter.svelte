<!--
  Jotter: the plain-text editor (ScribbleText on Pebble). New / Open / Save / Save As on the virtual disk, undo and
  redo, cut / copy / paste, find and replace, time stamp, word wrap, fonts, a status bar with line and column.
-->
<script>
  import {untrack, tick} from "svelte";
  import {Document} from "../shared/document.svelte.js";
  import {initHistory, record, undo, redo} from "../shared/history.js";
  import {copyText, pasteText} from "../shared/clipboard.js";
  import {findNext, replaceAll, lineCol} from "./find.js";

  let {os, win} = $props();

  const MERGE_MS = 1000;  // typing within this long of the last keystroke joins the same undo step
  const SIZES = {small: "var(--small)", normal: "var(--normal)", large: "var(--large)"};

  let area = $state();
  let text = $state("");
  let history = $state(initHistory({text: "", start: 0, end: 0}));
  let lastEdit = 0;
  let wrap = $state(true);
  let mono = $state(false);
  let size = $state("normal");
  let statusBar = $state(untrack(() => os.skin !== "floe95"));
  let caret = $state({line: 1, col: 1});
  let finder = $state(null);  // null | "find" | "replace"
  let query = $state(""), replacement = $state(""), matchCase = $state(false);
  let findField = $state();

  const doc = untrack(() => new Document({os, win, types: ["text", "page", "tune"], ext: "txt", dir: "/Documents",
    read: data => reset(data), write: () => text, blank: () => reset("")}));

  /** Command. Replaces the whole text and starts a fresh undo history. */
  function reset(data) {
    text = data;
    history = initHistory({text: data, start: 0, end: 0});
    tick().then(() => area?.setSelectionRange(0, 0));
  }

  untrack(() => { if (win.args.path) doc.load(win.args.path); });

  /** Command. After each edit in the text box: record an undo step and mark the document changed. */
  function edited() {
    const now = performance.now();
    history = record(history, {text, start: area.selectionStart, end: area.selectionEnd}, now - lastEdit < MERGE_MS);
    lastEdit = now;
    doc.markDirty();
    updateCaret();
  }

  /** Command. Sets the text from a command (paste, replace, undo), keeping the selection where given. */
  async function setText(next, start, end = start, step = true) {
    text = next;
    if (step) { history = record(history, {text, start, end}); lastEdit = 0; doc.markDirty(); }
    await tick();
    area.focus();
    area.setSelectionRange(start, end);
    updateCaret();
  }

  /** Command. Undo or redo one step. */
  function travel(direction) {
    history = direction < 0 ? undo(history) : redo(history);
    lastEdit = 0;
    const {text: past, start, end} = history.present;
    setText(past, start, end, false);
    doc.markDirty();
  }

  /** Command. Replaces the selection with a string (Paste, Time/Date). */
  function insert(value) {
    const {selectionStart: start, selectionEnd: end} = area;
    setText(text.slice(0, start) + value + text.slice(end), start + value.length);
  }

  /** Command. Copies (and with cut, removes) the selection, using the real clipboard. */
  async function copy(cut = false) {
    const {selectionStart: start, selectionEnd: end} = area;
    if (start === end) return;
    if (!await copyText(os, win, text.slice(start, end))) return;
    if (cut) setText(text.slice(0, start) + text.slice(end), start);
  }

  /** Command. Pastes the real clipboard's text. */
  async function paste() {
    const pasted = await pasteText(os, win);
    if (pasted !== null) insert(pasted);
  }

  /** Command. Deletes the selection. */
  function clear() {
    const {selectionStart: start, selectionEnd: end} = area;
    if (start !== end) setText(text.slice(0, start) + text.slice(end), start);
  }

  /** Command. Inserts the time and date, as the period editors did with F5. */
  function stamp() {
    const now = os.now;
    insert(`${now.toLocaleTimeString([], {hour: "numeric", minute: "2-digit"})} ${now.toLocaleDateString()}`);
  }

  /** Command. Opens the find (or replace) bar with the selection as the query. */
  async function openFinder(kind) {
    const selected = area ? text.slice(area.selectionStart, area.selectionEnd) : "";
    if (selected && !selected.includes("\n")) query = selected;
    finder = kind;
    await tick();
    findField?.select();
  }

  /** Command. Selects the next match; beeps with a message when there is none. */
  function next(backwards = false) {
    if (!query) return openFinder("find");
    const from = backwards ? area.selectionStart : area.selectionEnd;
    const at = findNext(text, query, from, {matchCase, backwards});
    if (at < 0) return os.alert({title: os.appName(win.appId), message: `Cannot find "${query}"`, icon: "info", owner: win});
    area.focus();
    area.setSelectionRange(at, at + query.length);
    updateCaret();
  }

  /** Command. Replaces the selected match and finds the next. */
  function replaceOne() {
    const selected = text.slice(area.selectionStart, area.selectionEnd);
    const same = matchCase ? selected === query : selected.toLowerCase() === query.toLowerCase();
    if (same && query) {
      const start = area.selectionStart;
      setText(text.slice(0, start) + replacement + text.slice(area.selectionEnd), start + replacement.length).then(() => next());
    } else next();
  }

  /** Command. Replaces every match and says how many. */
  function replaceEvery() {
    const result = replaceAll(text, query, replacement, {matchCase});
    if (result.count) setText(result.text, 0);
    os.alert({title: os.appName(win.appId), message: `Replaced ${result.count} occurrence${result.count === 1 ? "" : "s"}.`, icon: "info", owner: win});
  }

  /** Command. Updates the status bar's line and column. */
  function updateCaret() {
    if (area) caret = lineCol(text, area.selectionStart);
  }

  $effect(() => {
    const canUndo = history.past.length > 0, canRedo = history.future.length > 0;
    os.setMenus(win, [
      {label: "&File", items: [
        {label: "&New", shortcut: "Ctrl+N", action: () => doc.newDoc()},
        {label: "&Open...", shortcut: "Ctrl+O", action: () => doc.open()},
        {label: "&Save", shortcut: "Ctrl+S", action: () => doc.save()},
        {label: "Save &As...", action: () => doc.saveAs()},
        {sep: true},
        {label: "E&xit", action: () => os.close(win.id)},
      ]},
      {label: "&Edit", items: [
        {label: "&Undo", shortcut: "Ctrl+Z", disabled: !canUndo, action: () => travel(-1)},
        {label: "&Redo", shortcut: "Ctrl+Y", disabled: !canRedo, action: () => travel(1)},
        {sep: true},
        {label: "Cu&t", shortcut: "Ctrl+X", native: true, action: () => copy(true)},
        {label: "&Copy", shortcut: "Ctrl+C", native: true, action: () => copy()},
        {label: "&Paste", shortcut: "Ctrl+V", native: true, action: paste},
        {label: "De&lete", shortcut: "Del", native: true, action: clear},
        {sep: true},
        {label: "Select &All", shortcut: "Ctrl+A", action: () => { area.focus(); area.select(); }},
        {label: "Time/&Date", shortcut: "F5", action: stamp},
      ]},
      {label: "&Search", items: [
        {label: "&Find...", shortcut: "Ctrl+F", action: () => openFinder("find")},
        {label: "Find &Next", shortcut: "F3", action: () => next()},
        {label: "Find &Previous", shortcut: "Shift+F3", action: () => next(true)},
        {label: "&Replace...", shortcut: "Ctrl+H", action: () => openFinder("replace")},
      ]},
      {label: "F&ormat", items: [
        {label: "&Word Wrap", checked: wrap, action: () => wrap = !wrap},
        {sep: true},
        {label: "&System Font", radio: true, checked: !mono, action: () => mono = false},
        {label: "&Fixed Font", radio: true, checked: mono, action: () => mono = true},
        {sep: true},
        ...Object.keys(SIZES).map(key => ({label: key[0].toUpperCase() + key.slice(1), radio: true, checked: size === key, action: () => size = key})),
      ]},
      {label: "&View", items: [{label: "&Status Bar", checked: statusBar, action: () => statusBar = !statusBar}]},
      {label: "&Help", items: [{label: `&About ${os.appName(win.appId)}`, action: () => os.alert({title: `About ${os.appName(win.appId)}`, owner: win,
        message: `${os.appName(win.appId)} for ${os.def.name}\nA small editor for notes, letters and tunes.\n\n${text.length} characters, ${text.split(/\s+/).filter(Boolean).length} words.`})}]},
    ]);
  });

  $effect(() => { tick().then(() => area?.focus()); });
</script>

<div class="jotter">
  {#if finder}
    <!-- svelte-ignore a11y_no_static_element_interactions (Enter finds, Escape closes; the fields and buttons are the controls) -->
    <div class="finder" onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); next(); findField?.focus(); } if (event.key === "Escape") { event.stopPropagation(); finder = null; area.focus(); } }}>
      <label class="row"><span class="label">Find:</span><input class="r-field" bind:this={findField} bind:value={query} aria-label="Find what" /></label>
      {#if finder === "replace"}<label class="row"><span class="label">Replace:</span><input class="r-field" bind:value={replacement} aria-label="Replace with" /></label>{/if}
      <div class="row buttons">
        <label class="r-check"><input type="checkbox" bind:checked={matchCase} />Match case</label>
        <span class="fill"></span>
        <button type="button" class="r-btn" onclick={() => next()}>Find Next</button>
        {#if finder === "replace"}
          <button type="button" class="r-btn" onclick={replaceOne}>Replace</button>
          <button type="button" class="r-btn" onclick={replaceEvery}>Replace All</button>
        {/if}
        <button type="button" class="r-btn" onclick={() => { finder = null; area.focus(); }}>Close</button>
      </div>
    </div>
  {/if}
  <textarea class={["r-field", "text", {mono}]} style="font-size:{SIZES[size]}" wrap={wrap ? "soft" : "off"} spellcheck="false"
    aria-label="Text" bind:this={area} bind:value={text} oninput={edited} onkeyup={updateCaret} onclick={updateCaret}></textarea>
  {#if statusBar}<div class="r-statusbar"><span class="r-status">{doc.dirty ? "Modified" : "Saved"}</span><span class="r-status caret">Ln {caret.line}, Col {caret.col}</span></div>{/if}
</div>

<style>
  .jotter {
    --small: 0.9em; --normal: 1em; --large: 1.35em; --gap: 4px; --label-w: 56px; --caret-w: 110px;
    display: flex; flex-direction: column; height: 100%; background: var(--r-face);
  }
  .text { flex: 1; min-height: 0; width: 100%; line-height: 1.3; white-space: pre-wrap; }
  .text[wrap="off"] { white-space: pre; overflow-x: auto; }
  .text.mono { font-family: var(--r-font-mono); }
  .finder { display: flex; flex-direction: column; gap: var(--gap); padding: var(--gap); flex: none; }
  .row { display: flex; align-items: center; gap: var(--gap); }
  .row .r-field { flex: 1; min-width: 0; }
  .label { width: var(--label-w); }
  .fill { flex: 1; }
  .caret { flex: none; width: var(--caret-w); }
</style>
