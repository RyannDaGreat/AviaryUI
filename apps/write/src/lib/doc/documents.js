// Loading and serializing documents in the app's own format (.pwrite: JSON of the ProseMirror document, whose
// attributes hold the page setup, header, footer, comments and style set).
import {EditorState} from '@tiptap/pm/state';
import {DEFAULT_DOC_ATTRS} from '../editor/document.js';

export const FORMAT = 'penguin-write';
export const FORMAT_VERSION = 1;

/**
 * Pure function. A blank document: one empty paragraph and default settings, with a title.
 *
 * @example blankDocument('Notes').attrs.title // 'Notes'
 * @example blankDocument().content // [{type: 'paragraph'}]
 */
export function blankDocument(title = DEFAULT_DOC_ATTRS.title) {
  return {type: 'doc', attrs: {...DEFAULT_DOC_ATTRS, title}, content: [{type: 'paragraph'}]};
}

/**
 * Pure function. The .pwrite file text for a document JSON.
 *
 * @example JSON.parse(serialize(blankDocument())).format // 'penguin-write'
 */
export function serialize(doc) {
  return JSON.stringify({format: FORMAT, version: FORMAT_VERSION, doc}, null, 1);
}

/**
 * Pure function. The document JSON in a .pwrite file's text. Throws a readable error for anything else.
 *
 * @example parse(serialize(blankDocument('A'))).attrs.title // 'A'
 * @example parse('{"x":1}') // throws Error('Not a Penguin Write file (no "format": "penguin-write")')
 */
export function parse(text) {
  const data = JSON.parse(text);
  if (data?.format !== FORMAT) throw new Error(`Not a Penguin Write file (no "format": "${FORMAT}")`);
  if (data.version > FORMAT_VERSION) throw new Error(`This file is from a newer Penguin Write (format ${data.version}); this one reads up to ${FORMAT_VERSION}`);
  if (data.doc?.type !== 'doc') throw new Error('The file has no document');
  return data.doc;
}

/**
 * Command. Replaces the editor's document with a new one and starts a fresh undo history (opening a file is not an
 * edit to undo). Missing settings take their defaults.
 *
 * @param {import('@tiptap/core').Editor} editor
 * @param {object} json - ProseMirror document JSON
 */
export function loadDocument(editor, json) {
  const filled = {...json, attrs: {...DEFAULT_DOC_ATTRS, ...json.attrs}};
  const doc = editor.schema.nodeFromJSON(filled);
  doc.check();
  const state = EditorState.create({schema: editor.schema, doc, plugins: editor.state.plugins});
  editor.view.updateState(state);
  editor.emit('transaction', {editor, transaction: state.tr});  // listeners (toolbar, counts) refresh
  editor.view.dom.dispatchEvent(new CustomEvent('pw-relayout'));
  editor.view.dom.closest('.canvas')?.scrollTo({top: 0});
}
