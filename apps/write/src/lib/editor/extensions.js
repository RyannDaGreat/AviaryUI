// The editor's schema and behaviour: every Tiptap extension the word processor uses, in one list.
import StarterKit from '@tiptap/starter-kit';
import {TextStyleKit} from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Strike from '@tiptap/extension-strike';
import CodeBlock from '@tiptap/extension-code-block';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import {TaskList, TaskItem} from '@tiptap/extension-list';
import {TableKit} from '@tiptap/extension-table';
import {Extension} from '@tiptap/core';
import {PaperDocument} from './document.js';
import {ParagraphFormat, SmallCaps} from './format.js';
import {PageBreak, Footnote, TableOfContents, Picture, Search} from './nodes.js';
import {Pagination} from './pagination.js';
import {ImageFiles} from './insert.js';
import {reviewExtensions} from './review.js';

/**
 * Strikethrough on Mod+Shift+X. Tiptap's own key for it is Mod+Shift+S, which is the app's Save as; the page's key map runs
 * before the app's key list, so it would eat Save as and toggle strikethrough instead.
 */
const StrikeOnX = Strike.extend({addKeyboardShortcuts: () => ({'Mod-Shift-x': ({editor}) => editor.commands.toggleStrike()})});

/**
 * Code block without Tiptap's Mod+Alt+C, which is the app's Word count (the page's key map would turn the paragraph into
 * code instead). The block stays reachable from the Style list and the Insert menu. Backspace, Enter and arrow exits stay.
 */
const CodeBlockNoKey = CodeBlock.extend({
  addKeyboardShortcuts() {
    const {'Mod-Alt-c': _taken, ...rest} = this.parent?.() ?? {};
    return rest;
  },
});

/** List markers: bullets and numbering styles, stored on the list. */
const ListStyle = Extension.create({
  name: 'listStyle',
  addGlobalAttributes: () => [{types: ['bulletList', 'orderedList'], attributes: {
    listStyle: {default: null, parseHTML: element => element.style.listStyleType || null, renderHTML: attributes => attributes.listStyle ? {style: `list-style-type: ${attributes.listStyle}`} : {}},
  }}],
});

/** Table and cell styling: a table style preset and cell shading. */
const TableStyle = Extension.create({
  name: 'tableStyle',
  addGlobalAttributes: () => [
    {types: ['table'], attributes: {tstyle: {default: 'grid', parseHTML: element => element.dataset.tstyle ?? 'grid', renderHTML: attributes => ({'data-tstyle': attributes.tstyle})}}},
    {types: ['tableCell', 'tableHeader'], attributes: {
      background: {default: null, parseHTML: element => element.style.backgroundColor || null, renderHTML: attributes => attributes.background ? {style: `background-color: ${attributes.background}`} : {}},
      verticalAlign: {default: null, parseHTML: element => element.style.verticalAlign || null, renderHTML: attributes => attributes.verticalAlign ? {style: `vertical-align: ${attributes.verticalAlign}`} : {}},
    }},
  ],
});

/**
 * Command. The full extension list.
 *
 * Args:
 *   pagination: options for the Pagination extension ({geometry, footnoteHeight, footnoteSeparator, onLayout})
 */
export function buildExtensions(pagination) {
  return [
    StarterKit.configure({
      document: false,
      strike: false,
      codeBlock: false,
      heading: {levels: [1, 2, 3, 4]},
      link: {openOnClick: false, autolink: true, defaultProtocol: 'https', HTMLAttributes: {rel: 'noopener noreferrer', target: '_blank'}},
      undoRedo: {depth: 500},
    }),
    StrikeOnX,
    CodeBlockNoKey,
    PaperDocument,
    TextStyleKit.configure({lineHeight: false}),  // line spacing is a paragraph setting here (format.js), not a character one
    Highlight.configure({multicolor: true}),
    TextAlign.configure({types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right', 'justify']}),
    Subscript,
    Superscript,
    SmallCaps,
    TaskList,
    TaskItem.configure({nested: true}),
    TableKit.configure({table: {resizable: true, lastColumnResizable: false, cellMinWidth: 40}}),
    TableStyle,
    ListStyle,
    ParagraphFormat,
    PageBreak,
    Footnote,
    TableOfContents,
    Picture,
    Search,
    ImageFiles,
    ...reviewExtensions(),
    Pagination.configure(pagination),
  ];
}
