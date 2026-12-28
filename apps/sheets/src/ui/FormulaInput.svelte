<!--
  FormulaInput: the text input for a cell's contents, used twice: in the formula bar (variant "bar") and over the active
  cell (variant "cell"; also the page's keyboard focus while nothing is edited). Both show app.edit.text, so they stay
  the same. Draws the references of a formula in their own colours, completes function names, and shows the
  function's signature with the current argument in bold.
-->
<script>
  import {tick} from "svelte";
  import {coloredRefs} from "../lib/ref-colors.js";
  import {cycleAbsolute, refInsertionPoint} from "../lib/formula-ref.js";
  import {suggestFunctions, activeCall, signatureParts, wordAtCaret, FUNCTION_DOCS} from "../lib/function-docs.js";

  const POPUP_GAP = 2;  // px between the field and its completion list

  /**
   * app: the Controller. variant: "bar" or "cell". onidlekey(event): called for a key while nothing is edited (the grid's
   * navigation and shortcuts). oncommit(move): called after Enter or Tab commits. style: font and size for the cell variant.
   */
  let {app, variant, onidlekey = () => {}, oncommit = () => {}, style = "", ariaLabel = "Cell contents", placeholder = ""} = $props();

  let field = $state();
  let mirror = $state();
  let popup = $state(null);  // {top, left, items, signature} for the completion list and the signature tip
  let choice = $state(0);
  let dismissed = $state("");  // the word whose list the user closed with Escape

  const edit = $derived(app.edit);
  const idleText = $derived(variant === "bar" ? (void app.wb.version, void app.selection, app.editText(app.selection.active.r, app.selection.active.c)) : "");
  const shown = $derived(edit ? edit.text : idleText);
  const refs = $derived(edit ? coloredRefs(edit.text) : []);
  const pieces = $derived(spans(shown, refs));
  const mine = $derived(edit && (variant === "cell" || edit.from === "bar"));  // the input that has the caret while editing

  /**
   * Pure function. The text cut into spans: reference text carries its colour, the rest none.
   *
   * @param {string} text
   * @param {Array<{start: number, end: number, color: string}>} refs
   * @returns {Array<{text: string, color?: string}>}
   *
   * @example spans("=A1+2", [{start: 1, end: 3, color: "#3b82f6"}]) // [{text: "="}, {text: "A1", color: "#3b82f6"}, {text: "+2"}]
   */
  function spans(text, refs) {
    const out = [];
    let at = 0;
    for (const ref of refs) {
      if (ref.start > at) out.push({text: text.slice(at, ref.start)});
      out.push({text: text.slice(ref.start, ref.end), color: ref.color});
      at = ref.end;
    }
    if (at < text.length) out.push({text: text.slice(at)});
    return out;
  }

  /** Command. Put the keyboard focus here (a caller moves it back to the grid after a command). */
  export function focus() { field?.focus({preventScroll: true}); }

  /** Command. Move the caret (after a reference was pointed at, or an absolute toggle). */
  function placeCaret(start, end = start) {
    tick().then(() => { if (field) { field.setSelectionRange(start, end); trackScroll(); } });
  }

  $effect(() => {  // the controller asked for a caret position (a reference was inserted)
    void edit?.caretNonce;
    if (edit && mine && edit.mode === "point") placeCaret(edit.caret);
  });

  $effect(() => { if (edit && mine && document.activeElement !== field) field?.focus({preventScroll: true}); });  // the edit began elsewhere (the bar's pencil, F2): the caret comes here

  /** Command. Keep the coloured copy of the text aligned with the field's own horizontal scroll (the bar scrolls sideways). */
  function trackScroll() {
    if (mirror && field) mirror.style.transform = `translate(${-field.scrollLeft}px, ${-field.scrollTop}px)`;
  }

  /**
   * Pure function. The completion list as people want it: the exact name, then the names that start with the typed text
   * shortest first (SUM before SUMIF before SUBSTITUTE), then the rest; the engine's internal HF.* names are left out.
   *
   * @param {Array<{name: string}>} records - from suggestFunctions
   * @param {string} typed
   * @returns {Array<{name: string}>}
   *
   * @example rankSuggestions([{name: "SUBSTITUTE"}, {name: "SUM"}, {name: "HF.ADD"}], "su").map(r => r.name) // ["SUM", "SUBSTITUTE"]
   */
  function rankSuggestions(records, typed) {
    const wanted = typed.toUpperCase(), rank = r => (r.name === wanted ? 0 : r.name.startsWith(wanted) ? 1 : 2);
    return records.filter(r => !r.name.startsWith("HF.")).sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? a.name.length - b.name.length : 0));
  }

  /** Command. Work out the completion list and signature tip for the text and caret. */
  async function updateHints() {
    if (!edit || !mine || edit.text[0] !== "=") { popup = null; return; }
    const caret = field.selectionStart, call = activeCall(edit.text, caret), word = wordAtCaret(edit.text, caret);
    edit.caret = caret;  // arrow keys and clicks move the caret without typing; point mode inserts references at it
    const items = word && word.word !== dismissed ? rankSuggestions(suggestFunctions(word.word), word.word) : [];
    const signature = call && FUNCTION_DOCS[call.name.toUpperCase()] ? signatureParts(FUNCTION_DOCS[call.name.toUpperCase()].sig, call.argIndex) : null;
    if (!items.length && !signature) { popup = null; return; }
    choice = 0;
    await tick();
    const box = field.getBoundingClientRect();
    popup = {left: box.left, top: box.bottom + POPUP_GAP, items, signature, above: box.top, width: box.width};
  }

  /** Command. Take the highlighted suggestion: the typed word becomes the function name and an opening bracket. */
  function accept(item) {
    const word = wordAtCaret(edit.text, field.selectionStart);
    const text = edit.text.slice(0, word.start) + item.name + "(" + edit.text.slice(word.end);
    const caret = word.start + item.name.length + 1;
    app.setEditText(text, caret);
    popup = null;
    placeCaret(caret);
  }

  /** Command. A keystroke changed the text. */
  function oninput(event) {
    if (!edit) return;
    app.setEditText(event.target.value, event.target.selectionStart);
    dismissed = "";
    updateHints();
  }

  /** Query. Whether arrow keys should point at cells now: a formula being typed (not edited by caret) right after an operator. */
  const pointing = () => edit.text[0] === "=" && edit.mode !== "edit" && refInsertionPoint(edit.text, field.selectionStart) || (edit.mode === "point" && edit.point !== null);

  /** Command (async). Keys while editing. */
  async function editKey(event) {
    const key = event.key, list = popup?.items ?? [];
    if (list.length && (key === "ArrowDown" || key === "ArrowUp")) {
      event.preventDefault();
      choice = (choice + (key === "ArrowDown" ? 1 : list.length - 1)) % list.length;
      return;
    }
    if (list.length && key === "Tab") { event.preventDefault(); accept(list[choice]); return; }
    if (key === "Escape") {
      event.preventDefault(); event.stopPropagation();
      if (list.length) { dismissed = wordAtCaret(edit.text, field.selectionStart)?.word ?? ""; popup = null; } else { app.cancelEdit(); oncommit(null); }
      return;
    }
    if (key === "Enter" && event.altKey) {  // a new line inside the cell
      event.preventDefault();
      const at = field.selectionStart, text = edit.text.slice(0, at) + "\n" + edit.text.slice(field.selectionEnd);
      app.setEditText(text, at + 1); placeCaret(at + 1);
      return;
    }
    if (key === "Enter" || key === "Tab") {
      event.preventDefault();
      const move = key === "Enter" ? {dr: event.shiftKey ? -1 : 1, dc: 0} : {dr: 0, dc: event.shiftKey ? -1 : 1};
      if (await app.commitEdit()) { app.move(move.dr, move.dc, {within: true}); oncommit(move); }
      return;
    }
    if (key === "F2") { event.preventDefault(); edit.mode = edit.mode === "edit" ? "enter" : "edit"; return; }
    if (key === "F4") {
      event.preventDefault();
      const next = cycleAbsolute(edit.text, field.selectionStart);
      app.setEditText(next.formula, next.caret); placeCaret(next.selStart, next.selEnd);
      return;
    }
    const arrow = {ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]}[key];
    if (arrow && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (pointing()) { event.preventDefault(); app.pointMove(arrow[0], arrow[1], event.shiftKey); return; }
      if (edit.mode === "enter" && edit.from === "cell" && edit.text[0] !== "=" && !event.shiftKey) {  // typing replaces the cell; an arrow ends the entry and moves on
        event.preventDefault();
        if (await app.commitEdit()) { app.move(arrow[0], arrow[1]); oncommit({dr: arrow[0], dc: arrow[1]}); }
        return;
      }
      if (edit.mode === "enter") edit.mode = "edit";
    }
  }

  /** Command. Keys: while editing the editing keys, else the grid's. */
  function onkeydown(event) {
    if (event.isComposing) return;
    if (edit) { if (mine) editKey(event); else if (variant === "cell") event.preventDefault(); return; }
    if (variant === "bar") return;  // the bar starts an edit by its own click or typing
    onidlekey(event);
  }

  /** Command. Typing or a click in the bar begins an edit of the active cell, caret where the click was. */
  function barFocus() {
    if (variant !== "bar" || edit) return;
    app.startEdit("edit", undefined, "bar");
  }

  function onkeyup() { if (edit && mine) updateHints(); }
  function onclick() { if (edit && mine) { updateHints(); if (edit.mode === "point") edit.point = null; } }
  function onblur() { popup = null; }

  const listStyle = $derived(popup ? `left:${popup.left}px;top:${popup.top}px;min-width:${Math.max(popup.width, 0)}px` : "");
</script>

<div class={["formula-input", variant, {editing: !!edit, idle: !edit}]} {style}>
  <div class="clip" aria-hidden="true"><div class="mirror" bind:this={mirror}>{#each pieces as piece}<span style:color={piece.color}>{piece.text}</span>{/each}{"\n"}</div></div>
  <textarea bind:this={field} class="field" rows="1" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label={ariaLabel} {placeholder}
    value={shown} {oninput} {onkeydown} {onkeyup} {onclick} {onblur} onfocus={barFocus} onscroll={trackScroll}></textarea>
  {#if popup}
    <div class="popup" style={listStyle} role="listbox" aria-label="Function suggestions">
      {#if popup.signature}
        <div class="tip">{#each popup.signature as part}<span class={{current: part.current}}>{part.text}</span>{/each}</div>
      {/if}
      {#each popup.items as item, index (item.name)}
        <!-- svelte-ignore a11y_click_events_have_key_events (keys are handled by the input: Up, Down, Tab) -->
        <div class={["suggestion", {chosen: index === choice}]} role="option" tabindex="-1" aria-selected={index === choice} onpointerdown={event => { event.preventDefault(); accept(item); }}>
          <span class="name">{item.name}</span><span class="desc">{item.desc}</span>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .formula-input { position: relative; display: block; min-width: var(--zero); height: var(--full); font-family: var(--font-code); }
  .clip { position: absolute; inset: var(--zero); overflow: hidden; pointer-events: none; }
  .mirror, .field { margin: var(--zero); padding: var(--zero) var(--text-inset); font: inherit; line-height: var(--formula-line, var(--toolbar-step)); letter-spacing: inherit; white-space: pre; border: var(--zero); }
  .mirror { color: var(--text); }
  .field { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); resize: none; overflow: hidden; background: transparent; outline: none; color: transparent; -webkit-text-fill-color: transparent; caret-color: var(--text); }
  .field::selection { background: var(--selection); }
  .field::placeholder { -webkit-text-fill-color: var(--muted); }

  /* The cell variant sits over the active cell: always mounted so it can hold the keyboard focus; invisible until an edit starts. */
  .cell { font-family: inherit; }
  .cell.idle { opacity: var(--zero); }
  .cell .mirror, .cell .field { white-space: pre-wrap; overflow-wrap: anywhere; line-height: var(--cell-line, 1.25); padding: var(--zero) var(--cell-pad, var(--text-inset)); }
  .cell.editing { background: var(--cell-bg, var(--panel)); box-shadow: var(--zero) var(--zero) var(--zero) var(--cell-frame, var(--line-width)) var(--accent); }  /* the selection frame's width: the editor wears the same frame */
  .cell.editing .mirror { color: var(--cell-ink, var(--text)); }
  .cell .field { -webkit-text-fill-color: transparent; }

  .popup { --popup-rows: 8; position: fixed; z-index: var(--overlay-z-index); background: var(--raised); border: var(--line-width) solid var(--strong-line); font-family: var(--font-interface); font-size: var(--font-size-small); color: var(--text); max-height: calc(var(--popup-rows) * var(--toolbar-height) / 2 + var(--toolbar-height)); overflow: auto; }
  .tip { display: flex; align-items: center; padding: var(--zero) var(--text-inset); min-height: var(--toolbar-step); font-family: var(--font-code); color: var(--muted); white-space: pre; }
  .tip .current { color: var(--accent); font-weight: bold; }
  .tip + .suggestion { border-top: var(--line-width) solid var(--line); }
  .suggestion { display: flex; align-items: center; gap: var(--space-medium); height: calc(var(--toolbar-height) / 2); padding: var(--zero) var(--text-inset); cursor: pointer; white-space: nowrap; }
  .suggestion .name { font-family: var(--font-code); }
  .suggestion .desc { color: var(--muted); overflow: hidden; text-overflow: ellipsis; }
  .suggestion.chosen { background: var(--accent); color: var(--accent-contrast); }
  .suggestion.chosen .desc { color: inherit; }
</style>
