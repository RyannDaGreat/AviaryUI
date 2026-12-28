// The document node carries the whole document's settings as attributes, so page setup, headers, footers, comments
// and the style set are saved with the content and undo like any other edit (ProseMirror's DocAttrStep).
import Document from '@tiptap/extension-document';
import {DEFAULT_PAGE} from '../doc/page.js';

/** Settings of a new document. */
export const DEFAULT_DOC_ATTRS = {
  title: 'Untitled document',
  author: '',
  page: DEFAULT_PAGE,
  header: {left: '', center: '', right: ''},
  footer: {left: '', center: '{page}', right: ''},
  differentFirst: false,   // no header or footer on the first page (a title page or a letter)
  styleSet: 'classic',
  comments: [],            // [{id, author, date, text, resolved, replies: [{author, date, text}]}]
  language: 'en',
};

/** Document node with the settings attributes (none is rendered to HTML; the page view reads them). */
export const PaperDocument = Document.extend({
  addAttributes() {
    return Object.fromEntries(Object.entries(DEFAULT_DOC_ATTRS).map(([name, value]) => [name, {default: value, rendered: false}]));
  },
});

/**
 * Command. Sets one document setting as an undoable step.
 *
 * @param {import('@tiptap/core').Editor} editor
 * @param {string} name - Attribute, e.g. 'page'
 * @param {any} value - New value (replace whole objects, never mutate the old one)
 *
 * @example setDocAttr(editor, 'styleSet', 'modern')
 */
export function setDocAttr(editor, name, value) {
  editor.view.dispatch(editor.state.tr.setDocAttribute(name, value));
}

/**
 * Query. One document setting, with the default filled in for files that lack it.
 *
 * @example docAttr(editor, 'page').orientation // 'portrait'
 */
export function docAttr(editor, name) {
  return editor?.state.doc.attrs[name] ?? DEFAULT_DOC_ATTRS[name];
}
