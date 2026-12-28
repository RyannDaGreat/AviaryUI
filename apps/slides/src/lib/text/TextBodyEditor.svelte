<!--
  TextBodyEditor — edits one text body in place, drawn exactly like TextBody (same renderer and CSS). Reusable: the
  canvas's TextEditor wraps it for shapes; a table cell editor can wrap it too. It fills its parent box (place the
  parent over the text's box, in slide units).

  The model is the source of truth: every edit (typing, Enter, Shift+Enter, Backspace, Delete, paste, cut) is caught
  in beforeinput, applied to the paragraphs with model/text.js, and the body is redrawn with the caret restored by
  model position. Typing is one undo step per pause (a gesture). IME composition is left to the browser and applied
  when it ends.

  Props:
    body      the live text body to edit (its paragraphs are replaced on each edit)
    view      the body as drawn (e.g. placeholder defaults merged in); default body
    theme     deck theme
    refit     Command run inside an edit: make the box fit the text ("resize" autofit); default nothing
    onexit    called when editing should end (Escape)
    start     where the caret starts: {clientX, clientY} (a double-click), "all", or null (the end)
    inset     extra text inset [t, r, b, l] in slide units (geomInsets of the shape); default none
    label     accessible name
-->
<script>
  import {onMount, untrack} from "svelte";
  import {edit, beginGesture, endGesture} from "../state/app.svelte.js";
  import {boxCss, contentCss, orderRange, isCollapsed, comparePos, wholeRange, paragraphText, styleAt, insertText, insertPlain,
    splitParagraph, deleteAt, deleteRange, rangeText} from "../model/text.js";
  import {renderBody, fitScale, clearFit, readSelection, selectRange, domToPos, posFromPoint, parseBody} from "./richtext.js";
  import {textSession} from "./session.svelte.js";

  let {body, view = body, theme, refit = () => {}, onexit = () => {}, start = null, inset = [0, 0, 0, 0], label = "Text"} = $props();
  let box = $state(), content = $state();
  let composing = null;  // the range a running IME composition replaces
  let pauseTimer;
  const PAUSE_MS = 1000;  // a pause this long in typing ends one undo step, so undo takes back a burst of typing
  const FIT_TOLERANCE = 0.5;  // slide units: a "resize" box within this of its text's height already fits (sub-pixel layout)

  /** Query. The selection, kept inside the body (paragraphs may have changed under it, e.g. after undo). */
  function clampedSelection() {
    const ps = body.paragraphs;
    const clamp = pos => {
      const p = Math.min(Math.max(0, pos.p), ps.length - 1);
      return {p, o: Math.min(Math.max(0, pos.o), paragraphText(ps[p]).length)};
    };
    const sel = textSession.selection ?? {anchor: wholeRange(ps).end, focus: wholeRange(ps).end};
    return {anchor: clamp(sel.anchor), focus: clamp(sel.focus)};
  }

  /** Command. Redraw the body, fit it, and put the caret back. */
  function draw() {
    renderBody(content, view, theme, {editable: true});
    fit();
    textSession.selection = clampedSelection();
    if (document.activeElement === content) selectRange(content, textSession.selection);
  }

  /** Command. Shrink-to-fit, or grow/shrink a "resize" box to its text (part of the typing undo step). */
  function fit() {
    if (view.autofit === "shrink") fitScale(box, content); else clearFit(content);
    if (view.autofit !== "resize") return;
    const style = getComputedStyle(box);
    const needed = content.offsetHeight + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    if (Math.abs(needed - box.clientHeight) > FIT_TOLERANCE) edit("Fit text", () => refit());
  }

  $effect(() => {  // redraw whenever the body (or theme) changes: typing, a formatting command, undo
    if (!view) return;  // the element went away (the editor is being removed)
    JSON.stringify(view);
    JSON.stringify(theme);
    if (!composing) untrack(draw);
  });

  /** Command. Focus the editor and restore its selection (after a ribbon command took focus). */
  function focus() {
    if (document.activeElement === content) return;  // still focused: the live selection is current
    content.focus({preventScroll: true});
    selectRange(content, clampedSelection());
  }

  /** Command. Keep the selection as focus leaves (selectionchange may not have reported the last change yet). */
  function blur() {
    const sel = readSelection(content);
    if (sel) textSession.selection = sel;
  }

  /** Command. End the open typing step. */
  function endTyping() {
    if (!pauseTimer) return;
    clearTimeout(pauseTimer);
    pauseTimer = null;
    endGesture();
  }

  /**
   * Command. Apply an edit result {paragraphs, caret} as part of the typing undo step.
   *
   * @param {{paragraphs: object[], caret: {p: number, o: number}}} result
   */
  function apply({paragraphs, caret}) {
    beginGesture("Typing");
    textSession.selection = {anchor: caret, focus: caret};
    textSession.pending = null;
    body.paragraphs = paragraphs;
    clearTimeout(pauseTimer);
    pauseTimer = setTimeout(endTyping, PAUSE_MS);
  }

  /** Query. The current range: the live document selection, or the kept one. */
  function currentRange() {
    return orderRange(readSelection(content) ?? clampedSelection());
  }

  /** Query. The style new text takes: a pending style, the selection's first character's, or the caret's left neighbour's. */
  function typingStyle(range) {
    if (textSession.pending) return textSession.pending;
    const runs = body.paragraphs[range.start.p].runs;
    return styleAt(runs, isCollapsed(range) ? range.start.o : range.start.o + 1);
  }

  /** Query. The model range of a beforeinput event's first target range, or null. */
  function targetRange(event) {
    const target = event.getTargetRanges?.()[0];
    if (!target) return null;
    const a = domToPos(content, target.startContainer, target.startOffset), b = domToPos(content, target.endContainer, target.endOffset);
    return a && b ? orderRange({anchor: a, focus: b}) : null;
  }

  /** Command. Insert text at the selection (Tab, typing from outside). @param {string} text */
  function insert(text) {
    const range = currentRange();
    apply(insertText(body.paragraphs, range, text, typingStyle(range)));
  }

  const DELETES = {deleteContentBackward: [-1, false], deleteContentForward: [1, false], deleteWordBackward: [-1, true], deleteWordForward: [1, true]};

  /** Command. Every edit the browser would make goes through the model instead. @param {InputEvent} event */
  function beforeinput(event) {
    if (event.isComposing || event.inputType === "insertCompositionText") return;
    event.preventDefault();
    const type = event.inputType, ps = body.paragraphs;
    const range = currentRange();
    if (type === "insertText" || type === "insertReplacementText") {
      const at = type === "insertReplacementText" ? targetRange(event) ?? range : range;
      apply(insertText(ps, at, event.data ?? event.dataTransfer?.getData("text/plain") ?? "", typingStyle(at)));
    } else if (type === "insertParagraph") apply(splitParagraph(ps, range));
    else if (type === "insertLineBreak") apply(insertText(ps, range, "\n", typingStyle(range)));
    else if (type === "insertFromPaste" || type === "insertFromDrop" || type === "insertFromYank") {
      apply(insertPlain(ps, range, event.dataTransfer?.getData("text/plain") ?? event.data ?? "", typingStyle(range)));
    } else if (DELETES[type]) apply(deleteAt(ps, range, ...DELETES[type]));
    else if (type.startsWith("delete")) apply(deleteRange(ps, targetRange(event) ?? range));
    // history* and format* inputs come from keys the shortcut registry handles (Ctrl+Z, Ctrl+B…): nothing to do here
  }

  /**
   * Command. The browser changed the text itself, without a beforeinput (document.execCommand, some spell checkers):
   * read the text back into the model. The caret moves by what the browser added to its paragraph.
   *
   * @param {InputEvent} event
   */
  function input(event) {
    if (composing || event.isComposing) return;
    const before = orderRange(clampedSelection()).start;
    const paragraphs = parseBody(content, body.paragraphs);
    const same = paragraphs.length === body.paragraphs.length;
    const grown = same ? paragraphText(paragraphs[before.p]).length - paragraphText(body.paragraphs[before.p]).length : 0;
    apply({paragraphs, caret: same ? {p: before.p, o: Math.max(0, before.o + grown)} : wholeRange(paragraphs).end});
  }

  /** Command. Paste as plain text in the current style. @param {ClipboardEvent} event */
  function paste(event) {
    event.preventDefault();
    const range = currentRange();
    apply(insertPlain(body.paragraphs, range, event.clipboardData.getData("text/plain"), typingStyle(range)));
  }

  /** Command. Copy the selection as plain text (list markers are not copied). @param {ClipboardEvent} event */
  function copy(event) {
    const range = currentRange();
    event.preventDefault();
    if (!isCollapsed(range)) event.clipboardData.setData("text/plain", rangeText(body.paragraphs, range));
  }

  /** Command. Cut: copy, then delete the selection. @param {ClipboardEvent} event */
  function cut(event) {
    copy(event);
    const range = currentRange();
    if (!isCollapsed(range)) apply(deleteRange(body.paragraphs, range));
  }

  /** Command. Keep the model selection in step with the caret; moving the caret drops a pending style. */
  function selectionChanged() {
    if (composing) return;
    const sel = readSelection(content);
    const old = textSession.selection;
    if (!sel || (old && comparePos(sel.anchor, old.anchor) === 0 && comparePos(sel.focus, old.focus) === 0)) return;
    textSession.selection = sel;
    textSession.pending = null;
  }

  onMount(() => {
    const token = Symbol("editor");  // textSession proxies the handle, so identity is checked by this token
    const handle = {token, body: () => body, view: () => view, selection: () => readSelection(content) ?? clampedSelection(), refit: () => refit(), focus, exit: () => onexit(), insert, endTyping};
    textSession.editor = handle;
    textSession.pending = null;
    const ps = body.paragraphs;
    const point = start && typeof start === "object" ? posFromPoint(content, start.clientX, start.clientY) : null;
    textSession.selection = start === "all" ? {anchor: wholeRange(ps).start, focus: wholeRange(ps).end} : point ? {anchor: point, focus: point} : {anchor: wholeRange(ps).end, focus: wholeRange(ps).end};
    focus();
    document.addEventListener("selectionchange", selectionChanged);
    const observer = new ResizeObserver(() => fit());  // the box was resized (handles, autofit): shrink-to-fit again
    observer.observe(box);
    document.fonts.ready.then(() => box && fit());  // bundled fonts load async and change text widths
    return () => {
      observer.disconnect();
      document.removeEventListener("selectionchange", selectionChanged);
      endTyping();
      if (textSession.editor?.token === token) Object.assign(textSession, {editor: null, selection: null, pending: null});
    };
  });
</script>

<!-- The editor stops pointer events reaching the canvas, so clicks place the caret instead of dragging the shape. -->
<div class="tb-box tb-editor" bind:this={box} style={boxCss(view, inset)} role="presentation" onpointerdown={event => event.stopPropagation()} ondblclick={event => event.stopPropagation()}>
  <div class="tb-content" bind:this={content} style={contentCss(view)} contenteditable="true" role="textbox" tabindex="0" aria-multiline="true" aria-label={label} spellcheck="true"
    onbeforeinput={beforeinput} oninput={input} onblur={blur} onpaste={paste} oncopy={copy} oncut={cut}
    oncompositionstart={() => composing = currentRange()}
    oncompositionend={event => { const range = composing; composing = null; draw(); apply(insertText(body.paragraphs, range, event.data ?? "", typingStyle(range))); }}></div>
</div>
