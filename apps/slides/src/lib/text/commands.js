/**
 * Text formatting commands, used by the Home tab, the Format pane's Text section and keyboard shortcuts.
 *
 * What a command formats (as presentation programs do):
 * - while editing: the selection; at a caret inside a word, that word; at a caret elsewhere, the text typed next;
 * - with text shapes selected but not being edited: their whole text.
 * Paragraph commands format the paragraphs the selection touches (the caret's paragraph); body commands the whole
 * text body. Each command is one undo step.
 */
import {app, edit, selectedElements, currentLayout, editableElements} from "../state/app.svelte.js";
import {resolveElement, findElement} from "../model/deck.js";
import {isTyping} from "../../aviary/javascript/commands.js";
import {textSession} from "./session.svelte.js";
import {measureHeight} from "./richtext.js";
import {orderRange, isCollapsed, wholeRange, wordRange, applyRunPatch, applyParagraphPatch, setStyle, rangeRuns, commonStyle,
  commonParagraph, effectiveRun, styleAt, stepSize, changeCase, mapRangeText, MAX_LEVEL, DEFAULT_LINE_HEIGHT} from "../model/text.js";

/**
 * Query. An element as drawn: a slide placeholder merged with its layout's (geometry, text defaults); master and
 * layout elements as they are.
 *
 * @param {object} el
 * @returns {object}
 */
function resolved(el) {
  return app.view === "master" ? el : resolveElement(el, currentLayout());
}

/**
 * Command (run inside an edit). Make a "resize" autofit element's height fit its text.
 *
 * @param {object} el - live element
 */
export function refitElement(el) {
  const r = resolved(el);
  if (r.text?.autofit === "resize") el.h = measureHeight(r.text, r.w, app.deck.theme);
}

/**
 * Command. Give focus back to the open editor after a command from the ribbon. Deferred: a kit Dropdown focuses its
 * trigger right after calling onchange.
 * A text field (the Format pane's) keeps focus, so arrow keys can keep stepping its value.
 */
function refocus() {
  queueMicrotask(() => { if (!isTyping(document.activeElement)) textSession.editor?.focus(); });  // a Format pane field keeps its focus
}

/**
 * Query. What text commands act on now: [{body, view(), range, refit(), editing}] (see the module comment).
 *
 * @returns {object[]}
 */
export function textTargets() {
  const editor = textSession.editor;
  if (editor) {
    if (!editor.body() || !editor.view() || !textSession.selection) return [];  // its element is going away
    return [{body: editor.body(), view: editor.view, range: orderRange(editor.selection()), refit: editor.refit, editing: true}];
  }
  if (app.view !== "normal" && app.view !== "master") return [];
  return selectedElements().filter(el => el.text).map(el => ({body: el.text, view: () => resolved(el).text, range: wholeRange(el.text.paragraphs), refit: () => refitElement(el), editing: false}));
}

/** Query. Whether any text can be formatted now (editing, or text shapes selected). @returns {boolean} */
export function hasTextTarget() {
  return textTargets().length > 0;
}

/**
 * Query. The effective run styles the toolbar reflects: the selected runs, or at a caret the style typing would take.
 *
 * @param {object[]} targets
 * @returns {object[]}
 */
function shownStyles(targets) {
  return targets.flatMap(t => {
    const defaults = t.view().defaults;
    if (t.editing && isCollapsed(t.range)) return [effectiveRun(textSession.pending ?? styleAt(t.body.paragraphs[t.range.start.p].runs, t.range.start.o), defaults)];
    return rangeRuns(t.body.paragraphs, t.range).map(r => effectiveRun(r, defaults));
  });
}

/**
 * Query. The text state the toolbar shows: run style (undefined = mixed), paragraph and body values, or null when
 * there is no text to format.
 *
 * @returns {{style: object, align: string|undefined, list: string|null|undefined, lineHeight: number|undefined,
 *   spaceBefore: number|undefined, spaceAfter: number|undefined, vAlign, autofit, columns, wrap, padding}|null}
 */
export function textState() {
  const targets = textTargets();
  if (!targets.length) return null;
  const para = (key, fallback) => shared(targets.map(t => commonParagraph(t.body.paragraphs, t.range, key, fallback)));
  const body = (key, fallback) => shared(targets.map(t => t.view()[key] ?? fallback));
  return {
    style: commonStyle(shownStyles(targets), {}),
    align: para("align", "left"), list: para("list", null), lineHeight: para("lineHeight", DEFAULT_LINE_HEIGHT),
    spaceBefore: para("spaceBefore", 0), spaceAfter: para("spaceAfter", undefined),
    vAlign: body("vAlign", "top"), autofit: body("autofit", "none"), columns: body("columns", 1), wrap: body("wrap", true),
    padding: shared(targets.map(t => JSON.stringify(t.view().padding ?? [0, 0, 0, 0]))),
  };
}

/**
 * Pure function. The one value all items share, or undefined when they differ (a mixed selection).
 *
 * @example shared([2, 2]) // 2
 * @example shared([2, 3]) // undefined
 */
export function shared(values) {
  return values.every(v => v === values[0]) ? values[0] : undefined;
}

/**
 * Command. Restyle runs: `patch(style, defaults)` returns a run's new style. While editing at a caret inside a word the
 * word is restyled; at a caret elsewhere the style is kept for the next typed text.
 *
 * @param {string} label - undo label
 * @param {(style: object, defaults: object) => object} patch
 */
export function formatRuns(label, patch) {
  const targets = textTargets();
  if (!targets.length) return;
  const first = targets[0];
  if (first.editing && isCollapsed(first.range)) {
    const word = wordRange(first.body.paragraphs, first.range.start);
    if (!word) {
      const {start} = first.range;
      textSession.pending = patch(textSession.pending ?? styleAt(first.body.paragraphs[start.p].runs, start.o), first.view().defaults);
      refocus();
      return;
    }
    first.range = word;
  }
  textSession.editor?.endTyping();  // typing so far is its own undo step
  edit(label, () => {
    for (const t of targets) {
      const defaults = t.view().defaults;
      t.body.paragraphs = applyRunPatch(t.body.paragraphs, t.range, style => patch(style, defaults));
      t.refit();
    }
  });
  refocus();
}

/**
 * Command. Restyle the paragraphs the targets touch: `patch(paragraph)` returns the new paragraph.
 *
 * @param {string} label
 * @param {(p: object) => object} patch
 */
export function formatParagraphs(label, patch) {
  const targets = textTargets();
  if (!targets.length) return;
  textSession.editor?.endTyping();
  edit(label, () => {
    for (const t of targets) { t.body.paragraphs = applyParagraphPatch(t.body.paragraphs, t.range, patch); t.refit(); }
  });
  refocus();
}

/**
 * Command. Set a text body key (vAlign, autofit, padding, columns, wrap) on every target body.
 *
 * @param {string} label
 * @param {string} key
 * @param {any} value - undefined removes the key (a placeholder then follows its layout again)
 */
export function setBodyKey(label, key, value) {
  const targets = textTargets();
  if (!targets.length) return;
  textSession.editor?.endTyping();
  edit(label, () => {
    for (const t of targets) {
      if (value === undefined) delete t.body[key]; else t.body[key] = value;
      t.refit();
    }
  });
  refocus();
}

/**
 * Pure function. A patch that turns a boolean style on or off. Off removes the key unless the defaults turn it on
 * (a bold title made regular stores b: false).
 *
 * @example toggleTo("b", false)({b: true}, {b: true}) // {b: false}
 * @example toggleTo("b", false)({b: true}, {}) // {}
 */
export function toggleTo(key, on) {
  return (style, defaults) => setStyle(key, on ? true : defaults[key] ? false : undefined)(style);
}

/** Command. Toggle a boolean run style (b, i, u, s, caps) on the targets. @param {string} key @param {string} label */
export function toggleStyle(key, label) {
  const state = textState();
  if (!state) return;
  formatRuns(label, toggleTo(key, !state.style[key]));
}

/** Command. Set a run style key (font, size, color, highlight, spacing); null/undefined removes it. */
export function setRunStyle(key, value, label) {
  formatRuns(label, style => setStyle(key, value ?? undefined)(style));
}

/** Command. Toggle superscript ("sup") or subscript ("sub"). @param {"sup"|"sub"} kind */
export function toggleBaseline(kind) {
  const state = textState();
  if (!state) return;
  formatRuns(kind === "sup" ? "Superscript" : "Subscript", style => setStyle("baseline", state.style.baseline === kind ? undefined : kind)(style));
}

/** Command. Grow (dir 1) or shrink (dir -1) every run's size to the next size of the size menu. */
export function stepFontSize(dir) {
  formatRuns(dir > 0 ? "Grow font" : "Shrink font", (style, defaults) => ({...style, size: stepSize(style.size ?? defaults.size, dir)}));
}

/** Command. Remove all character formatting (links stay). */
export function clearFormatting() {
  formatRuns("Clear formatting", style => style.link ? {link: style.link} : {});
}

/**
 * Command. Change the case of the targets' text (the word at a caret).
 *
 * @param {"sentence"|"lower"|"upper"|"title"|"toggle"} mode
 */
export function changeTextCase(mode) {
  const targets = textTargets();
  if (!targets.length) return;
  for (const t of targets) if (t.editing && isCollapsed(t.range)) t.range = wordRange(t.body.paragraphs, t.range.start) ?? t.range;
  textSession.editor?.endTyping();
  edit("Change case", () => {
    for (const t of targets) { t.body.paragraphs = mapRangeText(t.body.paragraphs, t.range, (text, before) => changeCase(text, mode, before)); t.refit(); }
  });
  refocus();
}

/** Command. Align the paragraphs. @param {"left"|"center"|"right"|"justify"} align */
export function setAlign(align) {
  formatParagraphs("Align", p => ({...p, align}));
}

/** Command. Turn a list kind on for the paragraphs, or off when they all have it. @param {"bullet"|"number"} kind */
export function toggleList(kind) {
  const state = textState();
  if (!state) return;
  const on = state.list !== kind;
  formatParagraphs(kind === "bullet" ? "Bullets" : "Numbering", p => ({...p, list: on ? kind : null}));
}

/** Command. Increase (1) or decrease (-1) the list level (0 … MAX_LEVEL, the deck format's range). */
export function changeLevel(dir) {
  formatParagraphs(dir > 0 ? "Increase level" : "Decrease level", p => ({...p, level: Math.max(0, Math.min(MAX_LEVEL, (p.level ?? 0) + dir))}));
}

/** Command. Set a paragraph key (lineHeight, spaceBefore, spaceAfter). */
export function setParagraphKey(key, value, label) {
  formatParagraphs(label, p => ({...p, [key]: value}));
}

/**
 * Command. Undo or redo while editing text: the editor stays open on the same element when it still exists.
 *
 * @param {() => void} step - undo or redo
 */
export function stepHistory(step) {
  const id = app.editingTextId;
  step();
  if (id && findElement(editableElements(), id)?.text) { app.selection = [id]; app.editingTextId = id; }
}
