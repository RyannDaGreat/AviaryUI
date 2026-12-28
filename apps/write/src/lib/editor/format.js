// Paragraph formatting stored on paragraphs and headings: named style, line spacing, space before and after, indents,
// drop cap and page break before. Also small caps, a character style.
import {Extension, Mark} from '@tiptap/core';
import {PARAGRAPH_STYLES} from '../doc/styles.js';

const BLOCKS = ['paragraph', 'heading'];
const INDENT_STEP = 0.5;  // inches per Increase Indent press, as in common word processors

/**
 * Pure function. Parses a CSS length in inches or points from an element's inline style into inches, else null.
 *
 * @example inches('0.5in') // 0.5
 * @example inches('36pt') // 0.5
 * @example inches('') // null
 */
export function inches(value) {
  const match = /^(-?[\d.]+)(in|pt|px)$/.exec(value ?? '');
  if (!match) return null;
  return Number(match[1]) / {in: 1, pt: 72, px: 96}[match[2]];
}

/** An attribute stored as a number and rendered as one inline style property. */
const styleAttr = (property, unit, read) => ({
  default: null,
  parseHTML: element => read(element.style[property]),
  renderHTML: attributes => attributes[property] == null ? {} : {style: `${toKebab(property)}: ${attributes[property]}${unit}`},
});
/** Pure function. A camelCase name as a CSS property name. @example toKebab('lineHeight') // 'line-height' */
const toKebab = name => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

export const ParagraphFormat = Extension.create({
  name: 'paragraphFormat',
  addGlobalAttributes() {
    return [
      {types: BLOCKS, attributes: {
        lineHeight: styleAttr('lineHeight', '', value => value ? Number(value) || null : null),
        marginTop: styleAttr('marginTop', 'pt', value => value ? Math.round(inches(value) * 72 * 10) / 10 : null),
        marginBottom: styleAttr('marginBottom', 'pt', value => value ? Math.round(inches(value) * 72 * 10) / 10 : null),
        marginLeft: styleAttr('marginLeft', 'in', inches),
        textIndent: styleAttr('textIndent', 'in', inches),
        pageBreakBefore: {default: false, parseHTML: element => element.style.breakBefore === 'page', renderHTML: attributes => attributes.pageBreakBefore ? {'data-break-before': ''} : {}},
      }},
      {types: ['paragraph'], attributes: {
        pstyle: {default: null, parseHTML: element => element.dataset.pstyle ?? /\bps-(\w+)/.exec(element.className)?.[1] ?? null, renderHTML: attributes => attributes.pstyle ? {'data-pstyle': attributes.pstyle, class: `ps-${attributes.pstyle}`} : {}},
        dropCap: {default: false, parseHTML: element => element.hasAttribute('data-drop-cap'), renderHTML: attributes => attributes.dropCap ? {'data-drop-cap': ''} : {}},
      }},
    ];
  },
  addCommands() {
    return {
      /** Applies a named paragraph style (see PARAGRAPH_STYLES) to the selected blocks. */
      setParagraphStyle: id => ({chain, state}) => {
        const style = PARAGRAPH_STYLES.find(entry => entry.id === id);
        if (!style) throw new Error(`Unknown paragraph style "${id}"`);
        const inQuote = state.selection.$from.node(1)?.type.name === 'blockquote';
        let run = chain().focus();
        if (style.node !== 'blockquote' && inQuote) run = run.lift('blockquote');
        if (style.node === 'heading') return run.setNode('heading', style.attrs).run();
        if (style.node === 'codeBlock') return run.setNode('codeBlock').run();
        if (style.node === 'blockquote') return run.setNode('paragraph').updateAttributes('paragraph', {pstyle: null}).wrapIn('blockquote').run();
        return run.setNode('paragraph').updateAttributes('paragraph', style.attrs).run();
      },
      /** Sets line spacing (a multiple, or null for the style's) on the selected blocks. */
      setParagraphLineHeight: value => ({commands}) => BLOCKS.map(type => commands.updateAttributes(type, {lineHeight: value})).some(Boolean),
      /** Sets space before and after, in points (null keeps the style's). */
      setParagraphSpacing: ({before, after}) => ({commands}) => BLOCKS.map(type => commands.updateAttributes(type, {
        ...(before !== undefined && {marginTop: before}), ...(after !== undefined && {marginBottom: after})})).some(Boolean),
      /** Indents the selected blocks by one step, or nests list items. */
      indentBlock: () => ({editor, commands, tr}) => {
        if (editor.isActive('listItem') || editor.isActive('taskItem')) return commands.sinkListItem(editor.isActive('taskItem') ? 'taskItem' : 'listItem');
        return shiftIndent(tr, INDENT_STEP);
      },
      /** Removes one indent step, or lifts list items. */
      outdentBlock: () => ({editor, commands, tr}) => {
        if (editor.isActive('listItem') || editor.isActive('taskItem')) return commands.liftListItem(editor.isActive('taskItem') ? 'taskItem' : 'listItem');
        return shiftIndent(tr, -INDENT_STEP);
      },
      /** Removes every character format and turns the selected blocks back into plain paragraphs. */
      clearFormatting: () => ({chain}) => chain().unsetAllMarks().clearNodes().run(),
      toggleDropCap: () => ({editor, commands}) => commands.updateAttributes('paragraph', {dropCap: !editor.getAttributes('paragraph').dropCap}),
      togglePageBreakBefore: () => ({editor, commands}) => {
        const type = editor.isActive('heading') ? 'heading' : 'paragraph';
        return commands.updateAttributes(type, {pageBreakBefore: !editor.getAttributes(type).pageBreakBefore});
      },
    };
  },
  addKeyboardShortcuts() {
    const style = id => () => this.editor.commands.setParagraphStyle(id);
    return {
      'Mod-Alt-0': style('normal'), 'Mod-Alt-1': style('h1'), 'Mod-Alt-2': style('h2'), 'Mod-Alt-3': style('h3'), 'Mod-Alt-4': style('h4'),
      'Mod-m': () => this.editor.commands.indentBlock(), 'Mod-Shift-m': () => this.editor.commands.outdentBlock(),
      'Mod-Space': () => this.editor.commands.clearFormatting(),  // the page's key map gets Mod+Space first; the app's key list skips keys pressed inside the page
    };
  },
});

/**
 * Command. Moves the left indent of the selected blocks by `delta` inches, never below zero. Edits the command's own
 * transaction `tr` (the chain dispatches it); dispatching a second one from the editor state made the chain fail with
 * "Applying a mismatched transaction". Returns whether any block changed.
 */
function shiftIndent(tr, delta) {
  const {from, to} = tr.selection;
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (!BLOCKS.includes(node.type.name)) return true;
    const next = Math.max(0, Math.round(((node.attrs.marginLeft ?? 0) + delta) * 100) / 100);
    tr.setNodeMarkup(pos, null, {...node.attrs, marginLeft: next || null});
    return false;
  });
  return tr.docChanged;
}

/** Small capitals, a character style. */
export const SmallCaps = Mark.create({
  name: 'smallCaps',
  parseHTML: () => [{style: 'font-variant=small-caps'}, {tag: 'span.small-caps'}],
  renderHTML: () => ['span', {class: 'small-caps'}, 0],
  addCommands() { return {toggleSmallCaps: () => ({commands}) => commands.toggleMark(this.name)}; },
});
