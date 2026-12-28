// Every action of the app, registered once. The menus, the format bar, the command palette, the shortcut bar and the
// keyboard all read this list, so a command's key, label and availability never disagree.
//
// Context (`c`): what readContext(editor) returns plus {track, find, review, outline, focusMode, view, spellcheck, mode,
// family, dirty}. A command's `enabled(c)` and `state(c)` read it.
import {NodeSelection} from '@tiptap/pm/state';
import {createRegistry} from '../aviary/javascript/commands.js';
import {ui, getEditor, getPageView, notify, openDialog} from './state.svelte.js';
import {PARAGRAPH_STYLES, STYLE_SETS, FONTS, FONT_SIZES, LINE_SPACINGS} from './doc/styles.js';
import {PAPER_SIZES, MARGIN_PRESETS, DEFAULT_PAGE} from './doc/page.js';
import {setDocAttr, docAttr} from './editor/document.js';
import {pickAndInsertImage, formatDate} from './editor/insert.js';
import {resolveChanges, changesInSelection, collectChanges} from './editor/review.js';
import {step} from './editor/find.js';
import {readContext} from './editor/query.js';
import {newDocument, openFile, saveFile, exportAs, printDocument, openDemo} from './files/actions.js';
import {DEMOS} from './demos/index.js';

export const commands = createRegistry();

const FAMILIES = ['nocturne', 'whiteboard', 'graphite', 'tide', 'sandstone', 'loam'];
const ZOOM_STEP = 1.1;  // one zoom command changes the scale by this factor (10%)
const FOOTNOTE_FOCUS_DELAY_MS = 150;  // the page layout needs a pass before the new footnote's text box exists at the page foot
const TABLE_STYLES = [['grid', 'Grid'], ['plain', 'Plain'], ['striped', 'Striped'], ['accent', 'Accent header']];
const ALIGN_ICONS = {left: 'mdi:format-align-left', center: 'mdi:format-align-center', right: 'mdi:format-align-right'};
const WRAPS = [['block', 'On its own line', 'mdi:image-size-select-large'], ['inline', 'In line with text', 'mdi:format-text-wrapping-overflow'], ['left', 'Left, text wraps', 'mdi:format-float-left'], ['right', 'Right, text wraps', 'mdi:format-float-right']];

/** Query. The editor, which every command needs; throws when none exists yet (a command ran before the page loaded). */
const editor = () => {
  const instance = getEditor();
  if (!instance) throw new Error('The editor is not ready yet');
  return instance;
};
/** Command. A chain that keeps the editor focused: toolbar clicks must not steal the caret. */
const chain = () => editor().chain().focus();
/** Command. Changes attributes of the selected picture and keeps it selected (a plain updateAttributes drops the node selection). Returns whether a picture was selected. */
const updatePicture = attrs => editor().chain().command(({tr, state}) => {
  const {selection} = state;
  if (selection.node?.type.name !== 'image') return false;
  tr.setNodeMarkup(selection.from, null, {...selection.node.attrs, ...attrs});
  tr.setSelection(NodeSelection.create(tr.doc, selection.from));
  return true;
}).run();
/** Command. Zooms by a factor about the middle of the desk. */
const zoomBy = factor => getPageView().zoomTo(ui.zoom * factor);

/** Command. Registers every command. Call once. Returns the function that removes them (HMR cleanup). */
export function registerCommands() {
  const list = [];
  /** Adds one command to the list. `typing: true` makes its keys work inside text fields too (app-level actions). */
  const add = (id, label, group, run, extra = {}) => list.push({id, label, group, run, ...extra});
  const app = {typing: true};  // an app-level shortcut: works with the caret in the page, the find box or a title field

  // ---- File ----
  add('file.new', 'New document', 'File', newDocument, {keys: ['Mod', 'Alt', 'N'], icon: 'mdi:file-plus-outline', hint: false, ...app});
  add('file.open', 'Open file…', 'File', openFile, {keys: ['Mod', 'O'], icon: 'mdi:folder-open-outline', hint: false, ...app});
  add('file.save', 'Save', 'File', () => saveFile(false), {keys: ['Mod', 'S'], icon: 'mdi:content-save-outline', hint: 'Save', ...app});
  add('file.saveAs', 'Save as…', 'File', () => saveFile(true), {keys: ['Mod', 'Shift', 'S'], icon: 'mdi:content-save-edit-outline', hint: false, ...app});
  add('file.start', 'Start screen', 'File', () => { ui.start = true; }, {icon: 'mdi:view-grid-outline'});
  add('file.exportDocx', 'Export as Word (.docx)', 'File', () => exportAs('docx'), {icon: 'mdi:file-word-outline'});
  add('file.print', 'Print or save as PDF…', 'File', printDocument, {keys: ['Mod', 'P'], icon: 'mdi:printer-outline', hint: 'Print / PDF', ...app});
  add('file.exportHtml', 'Export as web page (.html)', 'File', () => exportAs('html'), {icon: 'mdi:language-html5'});
  add('file.exportMarkdown', 'Export as Markdown (.md)', 'File', () => exportAs('markdown'), {icon: 'mdi:language-markdown-outline'});
  add('file.exportText', 'Export as plain text (.txt)', 'File', () => exportAs('text'), {icon: 'mdi:file-document-outline'});
  for (const demo of DEMOS) add(`demo.${demo.id}`, `Open demo: ${demo.title}`, 'Demos', () => openDemo(demo.id), {icon: demo.icon});

  // ---- Edit ----
  add('edit.undo', 'Undo', 'Edit', () => chain().undo().run(), {keys: ['Mod', 'Z'], icon: 'mdi:undo', enabled: c => c.canUndo, hint: 'Undo'});
  add('edit.redo', 'Redo', 'Edit', () => chain().redo().run(), {keys: ['Mod', 'Shift', 'Z'], aliases: [['Mod', 'Y']], icon: 'mdi:redo', enabled: c => c.canRedo, hint: false});
  add('edit.find', 'Find…', 'Edit', () => { ui.find = true; ui.replace = false; }, {keys: ['Mod', 'F'], icon: 'mdi:magnify', hint: 'Find', ...app});
  add('edit.replace', 'Find and replace…', 'Edit', () => { ui.find = true; ui.replace = true; }, {keys: ['Mod', 'H'], icon: 'mdi:find-replace', hint: false, ...app});
  add('edit.findNext', 'Find next', 'Edit', () => step(editor(), 1), {keys: ['Mod', 'G'], icon: 'mdi:arrow-down', enabled: c => c.find, hint: false, ...app});
  add('edit.findPrev', 'Find previous', 'Edit', () => step(editor(), -1), {keys: ['Mod', 'Shift', 'G'], icon: 'mdi:arrow-up', enabled: c => c.find, hint: false, ...app});
  add('edit.clear', 'Clear formatting', 'Edit', () => chain().clearFormatting().run(), {keys: ['Mod', 'Space'], icon: 'mdi:format-clear', hint: false});
  add('edit.spellcheck', 'Spell check', 'Edit', () => { ui.spellcheck = !ui.spellcheck; }, {icon: 'mdi:spellcheck', state: () => ui.spellcheck});

  // ---- Format: characters ----
  const mark = (id, label, name, toggle, icon, keys) => add(`format.${id}`, label, 'Format', () => chain()[toggle]().run(), {icon, keys, state: c => Boolean(c.marks?.[name]), hint: c => c.hasSelection && keys && ['bold', 'italic', 'underline'].includes(id) ? label : false});
  mark('bold', 'Bold', 'bold', 'toggleBold', 'mdi:format-bold', ['Mod', 'B']);
  mark('italic', 'Italic', 'italic', 'toggleItalic', 'mdi:format-italic', ['Mod', 'I']);
  mark('underline', 'Underline', 'underline', 'toggleUnderline', 'mdi:format-underline', ['Mod', 'U']);
  mark('strike', 'Strikethrough', 'strike', 'toggleStrike', 'mdi:format-strikethrough', ['Mod', 'Shift', 'X']);
  mark('subscript', 'Subscript', 'subscript', 'toggleSubscript', 'mdi:format-subscript', ['Mod', ',']);
  mark('superscript', 'Superscript', 'superscript', 'toggleSuperscript', 'mdi:format-superscript', ['Mod', '.']);
  mark('smallCaps', 'Small capitals', 'smallCaps', 'toggleSmallCaps', 'mdi:format-letter-case-lower');
  mark('code', 'Inline code', 'code', 'toggleCode', 'mdi:code-tags', ['Mod', 'E']);
  add('format.highlight', 'Highlight', 'Format', () => chain().toggleHighlight({color: '#fff176'}).run(), {icon: 'mdi:format-color-highlight', keys: ['Mod', 'Shift', 'H'], hint: false});
  add('format.sizeUp', 'Larger text', 'Format', () => stepSize(1), {icon: 'mdi:format-font-size-increase'});
  add('format.sizeDown', 'Smaller text', 'Format', () => stepSize(-1), {icon: 'mdi:format-font-size-decrease'});

  // ---- Paragraph ----
  for (const [name, label, icon] of [['left', 'Align left', 'mdi:format-align-left'], ['center', 'Align centre', 'mdi:format-align-center'], ['right', 'Align right', 'mdi:format-align-right'], ['justify', 'Justify', 'mdi:format-align-justify']]) {
    add(`para.align.${name}`, label, 'Paragraph', () => chain().setTextAlign(name).run(), {icon, keys: ['Mod', 'Shift', {left: 'L', center: 'E', right: 'R', justify: 'J'}[name]], state: c => c.align === name, hint: false});
  }
  add('para.bullets', 'Bulleted list', 'Paragraph', () => chain().toggleBulletList().run(), {icon: 'mdi:format-list-bulleted', keys: ['Mod', 'Shift', '8'], state: c => c.list === 'bullet', hint: false});
  add('para.numbers', 'Numbered list', 'Paragraph', () => chain().toggleOrderedList().run(), {icon: 'mdi:format-list-numbered', keys: ['Mod', 'Shift', '7'], state: c => c.list === 'ordered', hint: false});
  add('para.tasks', 'Checklist', 'Paragraph', () => chain().toggleTaskList().run(), {icon: 'mdi:format-list-checks', keys: ['Mod', 'Shift', '9'], state: c => c.list === 'task', hint: false});
  add('para.indent', 'Increase indent', 'Paragraph', () => chain().indentBlock().run(), {icon: 'mdi:format-indent-increase', keys: ['Mod', 'M'], hint: false});
  add('para.outdent', 'Decrease indent', 'Paragraph', () => chain().outdentBlock().run(), {icon: 'mdi:format-indent-decrease', keys: ['Mod', 'Shift', 'M'], hint: false});
  add('para.dropCap', 'Drop cap', 'Paragraph', () => chain().toggleDropCap().run(), {icon: 'mdi:format-letter-starts-with'});
  add('para.pageBreakBefore', 'Start on a new page', 'Paragraph', () => chain().togglePageBreakBefore().run(), {icon: 'mdi:page-previous-outline'});
  for (const spacing of LINE_SPACINGS) add(`para.line.${spacing}`, `Line spacing ${spacing}`, 'Paragraph', () => chain().setParagraphLineHeight(spacing).run(), {icon: 'mdi:format-line-spacing', state: c => c.lineHeight === spacing});
  add('para.line.auto', 'Line spacing from the style', 'Paragraph', () => chain().setParagraphLineHeight(null).run(), {icon: 'mdi:format-line-spacing', state: c => c.lineHeight == null});
  add('para.spaceBefore', 'Add space before paragraph', 'Paragraph', () => chain().setParagraphSpacing({before: 12}).run(), {icon: 'mdi:format-vertical-align-top'});
  add('para.spaceAfter', 'Add space after paragraph', 'Paragraph', () => chain().setParagraphSpacing({after: 12}).run(), {icon: 'mdi:format-vertical-align-bottom'});
  add('para.spaceReset', 'Remove paragraph spacing', 'Paragraph', () => chain().setParagraphSpacing({before: null, after: null}).run(), {icon: 'mdi:format-vertical-align-center'});
  for (const style of PARAGRAPH_STYLES) {
    add(`style.${style.id}`, `Style: ${style.label}`, 'Styles', () => chain().setParagraphStyle(style.id).run(), {icon: styleIcon(style.id), keys: style.shortcut?.split('+').map(key => key === 'Ctrl' ? 'Mod' : key), state: c => c.styleId === style.id, hint: false});
  }
  for (const set of STYLE_SETS) add(`styleSet.${set.id}`, `Style set: ${set.label}`, 'Styles', () => setDocAttr(editor(), 'styleSet', set.id), {icon: 'mdi:palette-swatch-outline', state: () => docAttr(getEditor(), 'styleSet') === set.id});
  for (const font of FONTS) add(`font.${font.label}`, `Font: ${font.label}`, 'Format', () => chain().setFontFamily(font.css).run(), {icon: 'mdi:format-font', palette: false});
  for (const size of FONT_SIZES) add(`size.${size}`, `Text size ${size}`, 'Format', () => chain().setFontSize(`${size}pt`).run(), {icon: 'mdi:format-size', palette: false});

  // ---- Insert ----
  add('insert.link', 'Link…', 'Insert', () => openLinkDialog(), {keys: ['Mod', 'Alt', 'K'], icon: 'mdi:link-variant', ...app, state: c => Boolean(c.link), hint: c => c.hasSelection || c.link ? 'Link' : false});
  add('insert.unlink', 'Remove link', 'Insert', () => chain().extendMarkRange('link').unsetLink().run(), {icon: 'mdi:link-variant-off', enabled: c => Boolean(c.link)});
  add('insert.image', 'Picture from file…', 'Insert', () => pickAndInsertImage(editor()), {icon: 'mdi:image-plus-outline'});
  add('insert.table', 'Table…', 'Insert', () => openDialog('table'), {icon: 'mdi:table-plus'});
  add('insert.footnote', 'Footnote', 'Insert', insertFootnote, {keys: ['Mod', 'Alt', 'F'], icon: 'mdi:format-superscript', hint: false});
  add('insert.toc', 'Table of contents', 'Insert', () => chain().insertTableOfContents().run(), {icon: 'mdi:format-list-text'});
  add('insert.pageBreak', 'Page break', 'Insert', () => chain().setPageBreak().run(), {keys: ['Mod', 'Enter'], icon: 'mdi:page-next-outline', hint: false});
  add('insert.rule', 'Horizontal line', 'Insert', () => chain().setHorizontalRule().run(), {icon: 'mdi:minus'});
  add('insert.codeBlock', 'Code block', 'Insert', () => chain().toggleCodeBlock().run(), {icon: 'mdi:code-braces-box'});
  add('insert.quote', 'Block quote', 'Insert', () => chain().setParagraphStyle('quote').run(), {icon: 'mdi:format-quote-close', keys: ['Mod', 'Shift', 'B'], hint: false});
  add('insert.date', 'Today’s date', 'Insert', () => chain().insertContent(formatDate(new Date())).run(), {icon: 'mdi:calendar-today'});
  add('insert.comment', 'Comment…', 'Insert', () => openDialog('comment'), {keys: ['Mod', 'Alt', 'M'], icon: 'mdi:comment-plus-outline', enabled: c => c.hasSelection, ...app, hint: 'Comment'});

  // ---- Table ----
  const table = (id, label, run, icon) => add(`table.${id}`, label, 'Table', () => chain()[run]().run(), {icon, enabled: c => c.inTable, hint: false});
  table('rowBefore', 'Insert row above', 'addRowBefore', 'mdi:table-row-plus-before');
  table('rowAfter', 'Insert row below', 'addRowAfter', 'mdi:table-row-plus-after');
  table('colBefore', 'Insert column left', 'addColumnBefore', 'mdi:table-column-plus-before');
  table('colAfter', 'Insert column right', 'addColumnAfter', 'mdi:table-column-plus-after');
  table('deleteRow', 'Delete row', 'deleteRow', 'mdi:table-row-remove');
  table('deleteColumn', 'Delete column', 'deleteColumn', 'mdi:table-column-remove');
  table('merge', 'Merge cells', 'mergeCells', 'mdi:table-merge-cells');
  table('split', 'Split cell', 'splitCell', 'mdi:table-split-cell');
  table('headerRow', 'Header row on or off', 'toggleHeaderRow', 'mdi:table-headers-eye');
  table('delete', 'Delete table', 'deleteTable', 'mdi:table-remove');
  for (const [id, label] of TABLE_STYLES) add(`table.style.${id}`, `Table style: ${label}`, 'Table', () => chain().updateAttributes('table', {tstyle: id}).run(), {icon: 'mdi:table-large', enabled: c => c.inTable});
  add('table.nextCell', 'Next table cell', 'Table', () => {}, {native: true, keys: ['Tab'], hint: 'Next cell', enabled: c => c.inTable, palette: false});  // the table plugin handles Tab; this row only teaches it in the shortcut bar
  add('list.indent', 'Indent list item', 'Paragraph', () => {}, {native: true, keys: ['Tab'], hint: 'Indent', enabled: c => Boolean(c.list) && !c.inTable, palette: false});
  add('table.shade', 'Shade cell yellow', 'Table', () => chain().setCellAttribute('background', '#fff6c8').run(), {icon: 'mdi:format-color-fill', enabled: c => c.inTable});
  add('table.unshade', 'Remove cell shading', 'Table', () => chain().setCellAttribute('background', null).run(), {icon: 'mdi:format-color-marker-cancel', enabled: c => c.inTable});

  // ---- Picture ----
  for (const [id, label, icon] of WRAPS) add(`picture.wrap.${id}`, `Picture: ${label}`, 'Picture', () => updatePicture({wrap: id}), {icon, enabled: c => Boolean(c.picture), state: c => c.picture?.wrap === id});
  for (const side of ['left', 'center', 'right']) add(`picture.align.${side}`, `Picture: align ${side === 'center' ? 'centre' : side}`, 'Picture', () => updatePicture({align: side}), {icon: ALIGN_ICONS[side], enabled: c => Boolean(c.picture), state: c => c.picture?.align === side});
  add('picture.alt', 'Picture description…', 'Picture', () => openDialog('imagealt', {alt: editor().state.selection.node?.attrs.alt ?? ''}), {icon: 'mdi:text-box-outline', keys: ['Mod', 'Alt', 'P'], hint: 'Describe picture', enabled: c => Boolean(c.picture), ...app});
  add('picture.delete', 'Delete picture', 'Picture', () => chain().deleteSelection().run(), {icon: 'mdi:image-remove-outline', enabled: c => Boolean(c.picture)});

  // ---- Page ----
  add('page.setup', 'Page setup…', 'Page', () => openDialog('pagesetup'), {icon: 'mdi:file-cog-outline'});
  add('page.orientation', 'Switch portrait and landscape', 'Page', () => {
    const page = docAttr(editor(), 'page');
    setDocAttr(editor(), 'page', {...page, orientation: page.orientation === 'portrait' ? 'landscape' : 'portrait'});
  }, {icon: 'mdi:phone-rotate-landscape'});
  for (const paper of PAPER_SIZES) add(`page.paper.${paper.id}`, `Paper: ${paper.label}`, 'Page', () => setDocAttr(editor(), 'page', {...docAttr(editor(), 'page'), size: paper.id, width: paper.width, height: paper.height}), {icon: 'mdi:file-outline'});
  for (const preset of MARGIN_PRESETS) add(`page.margins.${preset.id}`, `Margins: ${preset.label}`, 'Page', () => setDocAttr(editor(), 'page', {...docAttr(editor(), 'page'), margins: {...preset.margins}}), {icon: 'mdi:border-all-variant'});
  add('page.reset', 'Reset page to Letter', 'Page', () => setDocAttr(editor(), 'page', {...DEFAULT_PAGE}), {icon: 'mdi:restore'});

  // ---- Review ----
  add('review.track', 'Track changes', 'Review', () => { ui.track = !ui.track; editor().storage.trackChanges.on = ui.track; if (ui.track) ui.review = true; }, {keys: ['Mod', 'Alt', 'T'], icon: 'mdi:file-document-edit-outline', state: () => ui.track, ...app, hint: 'Track changes'});
  add('review.accept', 'Accept changes in selection', 'Review', () => resolveChanges(editor(), changesInSelection(editor()), true), {icon: 'mdi:check', keys: ['Mod', 'Alt', 'A'], hint: 'Accept change', enabled: c => c.changes > 0, ...app});
  add('review.reject', 'Reject changes in selection', 'Review', () => resolveChanges(editor(), changesInSelection(editor()), false), {icon: 'mdi:close', keys: ['Mod', 'Alt', 'J'], hint: 'Reject change', enabled: c => c.changes > 0, ...app});
  add('review.acceptAll', 'Accept all changes', 'Review', () => resolveChanges(editor(), collectChanges(editor().state.doc), true), {icon: 'mdi:check-all', enabled: c => c.changes > 0});
  add('review.rejectAll', 'Reject all changes', 'Review', () => resolveChanges(editor(), collectChanges(editor().state.doc), false), {icon: 'mdi:close-box-multiple-outline', enabled: c => c.changes > 0});
  add('review.nextChange', 'Go to next change', 'Review', goToNextChange, {icon: 'mdi:arrow-right-bold-outline', enabled: c => c.changes > 0});
  add('review.stats', 'Word count…', 'Review', () => openDialog('stats'), {keys: ['Mod', 'Alt', 'C'], icon: 'mdi:counter', ...app, hint: false});

  // ---- View ----
  add('view.outline', 'Outline', 'View', () => { ui.outline = !ui.outline; }, {keys: ['Mod', 'Alt', 'O'], icon: 'mdi:format-list-bulleted-square', state: () => ui.outline, hint: false, ...app});
  add('view.review', 'Comments and changes', 'View', () => { ui.review = !ui.review; }, {keys: ['Mod', 'Alt', 'R'], icon: 'mdi:comment-text-multiple-outline', state: () => ui.review, ...app, hint: false});
  add('view.draft', 'Draft view (one long page)', 'View', () => { ui.view = ui.view === 'draft' ? 'print' : 'draft'; }, {keys: ['Mod', 'Alt', 'V'], icon: 'mdi:text-long', state: () => ui.view === 'draft', ...app, hint: false});
  add('view.zoomIn', 'Zoom in', 'View', () => zoomBy(ZOOM_STEP), {icon: 'mdi:magnify-plus-outline'});
  add('view.zoomOut', 'Zoom out', 'View', () => zoomBy(1 / ZOOM_STEP), {icon: 'mdi:magnify-minus-outline'});
  add('view.zoom100', 'Zoom to 100%', 'View', () => getPageView().zoomTo(1), {icon: 'mdi:numeric-1-box-outline'});
  add('view.zoomWidth', 'Fit page width', 'View', () => getPageView().fit('width'), {icon: 'mdi:arrow-expand-horizontal'});
  add('view.zoomPage', 'Fit whole page', 'View', () => getPageView().fit('page'), {icon: 'mdi:fit-to-page-outline'});
  add('view.zoomWheel', 'Zoom the page', 'View', () => {}, {native: true, keys: ['Ctrl', 'Wheel'], hint: false});
  add('view.focus', 'Focus mode', 'View', () => { ui.focusMode = !ui.focusMode; }, {keys: ['Mod', 'Shift', 'F'], icon: 'mdi:image-filter-center-focus', state: () => ui.focusMode, ...app, hint: 'Focus'});
  add('view.mode', 'Light or dark mode', 'View', () => { ui.mode = ui.mode === 'dark' ? 'light' : 'dark'; }, {keys: ['Mod', 'Alt', 'D'], icon: 'mdi:theme-light-dark', state: () => ui.mode === 'dark' ? 'Dark' : 'Light', ...app, hint: false});
  for (const family of FAMILIES) add(`view.family.${family}`, `Colours: ${family[0].toUpperCase()}${family.slice(1)}`, 'View', () => { ui.family = family; }, {icon: 'mdi:palette-outline', state: () => ui.family === family});
  add('help.shortcuts', 'Keyboard shortcuts', 'Help', () => openDialog('shortcuts'), {keys: ['?'], icon: 'mdi:keyboard-outline', hint: 'Shortcuts'});

  return commands.register(...list);
}

/** Pure function. The icon for a paragraph style. @example styleIcon('h2') // 'mdi:format-header-2' */
function styleIcon(id) {
  return {h1: 'mdi:format-header-1', h2: 'mdi:format-header-2', h3: 'mdi:format-header-3', h4: 'mdi:format-header-4', normal: 'mdi:format-paragraph', title: 'mdi:format-title', subtitle: 'mdi:format-text-variant-outline', quote: 'mdi:format-quote-close', code: 'mdi:code-braces', caption: 'mdi:image-text', small: 'mdi:format-font-size-decrease'}[id];
}

/** Command. Changes the text size at the selection to the next size in the menu list (up or down). */
function stepSize(direction) {
  const current = readContext(editor()).size;
  const next = direction > 0 ? FONT_SIZES.find(size => size > current) ?? FONT_SIZES.at(-1) : [...FONT_SIZES].reverse().find(size => size < current) ?? FONT_SIZES[0];
  chain().setFontSize(`${next}pt`).run();
}

/** Command. Opens the link dialog on the selected text and the current link, if any. */
function openLinkDialog() {
  const e = editor();
  const {from, to} = e.state.selection;
  openDialog('link', {href: e.getAttributes('link').href ?? '', text: e.state.doc.textBetween(from, to, ' '), existing: e.isActive('link')});
}

/** Command. Inserts a footnote at the caret and moves the caret into its text at the foot of the page. */
function insertFootnote() {
  const e = editor();
  e.chain().focus().insertFootnote('').run();
  const id = e.storage.footnote.last;
  setTimeout(() => document.querySelector(`[data-footnote-text="${id}"]`)?.focus(), FOOTNOTE_FOCUS_DELAY_MS);
}

/** Command. Moves the selection to the next tracked change after it (wrapping to the first). */
function goToNextChange() {
  const e = editor();
  const changes = collectChanges(e.state.doc);
  const next = changes.find(change => change.from > e.state.selection.to) ?? changes[0];
  if (next) e.chain().focus().setTextSelection({from: next.from, to: next.to}).scrollIntoView().run();
  else notify('There are no tracked changes');
}

/**
 * Pure function. A shortcut as plain text for a menu row ("Ctrl+Shift+S", or "⌘⇧S" on a Mac is left to key caps).
 *
 * @example shortcutText(['Mod', 'Shift', 'S'], false) // 'Ctrl+Shift+S'
 * @example shortcutText(['Mod', 'Shift', 'S'], true) // '⌘⇧S'
 * @example shortcutText(undefined) // ''
 */
export function shortcutText(keys, mac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '')) {
  if (!keys) return '';
  const names = {Mod: mac ? '⌘' : 'Ctrl', Shift: mac ? '⇧' : 'Shift', Alt: mac ? '⌥' : 'Alt', Enter: 'Enter', Space: 'Space'};
  return keys.map(key => names[key] ?? key).join(mac ? '' : '+');
}

/**
 * Query. A button tooltip for a command: its label, then its key when it has one.
 *
 * @example tip('edit.undo') // 'Undo · Ctrl+Z'
 * @example tip('view.zoomWheel') // 'Zoom the page · Ctrl+Wheel'
 */
export function tip(id) {
  const command = commands.get(id);
  return command.keys ? `${command.label} · ${shortcutText(command.keys)}` : command.label;
}
