// Questions the interface asks the editor: what is the caret in, which formats are on. One snapshot per transaction.
import {paragraphStyleId, FONTS, styleSet} from '../doc/styles.js';

/**
 * Text size of each paragraph style as a multiple of the style set's body size. SEMANTIC BINDING: block-type-sizes (the
 * same numbers are in app.css, in docx-export.js HEADING_SCALE, and the manifest's list).
 */
const STYLE_SCALE = {normal: 1, title: 2.8, subtitle: 1.35, h1: 2, h2: 1.5, h3: 1.22, h4: 1, quote: 1, code: 0.85, caption: 0.85, small: 0.8};
const HEADING_STYLES = new Set(['title', 'subtitle', 'h1', 'h2', 'h3', 'h4']);  // set in the style set's heading font

/**
 * Pure function. The font and size (points) text has at the caret: a text-style mark wins, else the paragraph style's.
 *
 * @example effectiveFont({body: FONTS[0].css, heading: FONTS[6].css, size: 11}, 'h1', {}) // {fontLabel: 'Playfair Display', size: 22}
 * @example effectiveFont({body: FONTS[0].css, heading: FONTS[0].css, size: 11}, 'normal', {fontSize: '14pt'}) // {fontLabel: 'Source Serif', size: 14}
 */
export function effectiveFont(set, styleId, textStyle) {
  const css = textStyle.fontFamily ?? (styleId === 'code' ? FONTS.find(font => font.label === 'JetBrains Mono').css : HEADING_STYLES.has(styleId) ? set.heading : set.body);
  const marked = /^([\d.]+)pt$/.exec(textStyle.fontSize ?? '');
  return {fontLabel: FONTS.find(font => font.css === css)?.label ?? null, size: marked ? Number(marked[1]) : Math.round(set.size * (STYLE_SCALE[styleId] ?? 1) * 10) / 10};
}

/**
 * Query. Everything the toolbar, menus and commands need to know about the editor right now.
 *
 * Returns an object: {ready, hasSelection, marks: {bold, italic, …}, align, list, styleId, fontLabel, size, color,
 * highlight, link, inTable, imageSelected, picture, canUndo, canRedo, changes (count)}. Before the editor exists, every
 * flag is false.
 */
export function readContext(editor) {
  if (!editor?.view?.dom?.isConnected) return {ready: false, marks: {}, size: 11, align: 'left', styleId: 'normal'};
  const {state} = editor;
  const {selection} = state;
  const $from = selection.$from;
  const block = $from.parent;
  const topNode = $from.depth >= 1 ? $from.node(1) : block;
  const inQuote = topNode?.type.name === 'blockquote';
  const marks = Object.fromEntries(['bold', 'italic', 'underline', 'strike', 'code', 'subscript', 'superscript', 'smallCaps'].map(name => [name, editor.isActive(name)]));
  const text = editor.getAttributes('textStyle');
  const list = editor.isActive('taskList') ? 'task' : editor.isActive('bulletList') ? 'bullet' : editor.isActive('orderedList') ? 'ordered' : null;
  const picture = selection.node?.type.name === 'image' ? selection.node.attrs : null;
  const styleId = paragraphStyleId(block, inQuote);
  const {fontLabel, size} = effectiveFont(styleSet(state.doc.attrs.styleSet), styleId, text);
  return {
    ready: true,
    hasSelection: !selection.empty,
    marks,
    align: editor.getAttributes('paragraph').textAlign ?? editor.getAttributes('heading').textAlign ?? 'left',
    list,
    styleId,
    fontLabel,
    size,
    color: text.color ?? null,
    highlight: editor.getAttributes('highlight').color ?? null,
    link: editor.isActive('link') ? editor.getAttributes('link').href : null,
    inTable: editor.isActive('table'),
    picture,
    inComment: editor.isActive('comment'),
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
    lineHeight: editor.getAttributes('paragraph').lineHeight ?? editor.getAttributes('heading').lineHeight ?? null,
  };
}

/**
 * Pure function. Word and character counts of a text.
 *
 * @example countText('Two  words\nand a third') // {words: 5, characters: 22, charactersNoSpaces: 17}
 * @example countText('') // {words: 0, characters: 0, charactersNoSpaces: 0}
 */
export function countText(text) {
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
  return {words, characters: text.length, charactersNoSpaces: text.replace(/\s/g, '').length};
}

/**
 * Query. Statistics of the document, or of the selection when `selectionOnly`: counts, paragraphs, reading time.
 *
 * @example documentStats(editor) // {words: 1204, characters: 7102, charactersNoSpaces: 5890, paragraphs: 38, minutes: 5}
 */
export function documentStats(editor, selectionOnly = false) {
  const {doc, selection} = editor.state;
  const text = selectionOnly ? doc.textBetween(selection.from, selection.to, '\n', ' ') : doc.textBetween(0, doc.content.size, '\n', ' ');
  let paragraphs = 0;
  doc.descendants(node => { if (node.isTextblock && node.textContent.trim()) paragraphs++; });
  const counts = countText(text);
  return {...counts, paragraphs: selectionOnly ? null : paragraphs, minutes: Math.max(1, Math.round(counts.words / READING_WORDS_PER_MINUTE))};
}
const READING_WORDS_PER_MINUTE = 230;  // the usual silent-reading speed for adult readers of prose
