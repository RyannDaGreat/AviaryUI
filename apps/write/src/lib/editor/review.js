// Review: comments and track changes.
//
// Comments: a `comment` mark anchors the commented text; the thread (author, date, text, replies, resolved) lives in the
// document's `comments` attribute, so adding or deleting a comment is one undo step.
//
// Track changes: while on, typing, pasting and deleting inside a paragraph are recorded as marks instead of editing the
// text: inserted text carries an `insertion` mark, deleted text stays in place carrying a `deletion` mark. Accepting
// removes the insertion mark or the deleted text; rejecting does the opposite. Splitting or joining paragraphs is not
// tracked (the editor does those edits directly).
import {Mark, Extension} from '@tiptap/core';
import {Plugin, PluginKey} from '@tiptap/pm/state';
import {Slice, Fragment} from '@tiptap/pm/model';
import {newId} from './nodes.js';

/** A comment anchor: marks the commented text; the thread lives in the document's `comments` attribute. */
export const Comment = Mark.create({
  name: 'comment',
  inclusive: false,
  excludes: '',
  addAttributes: () => ({id: {default: null, parseHTML: element => element.dataset.comment, renderHTML: attributes => ({'data-comment': attributes.id})}}),
  parseHTML: () => [{tag: 'span[data-comment]'}],
  renderHTML: ({HTMLAttributes}) => ['span', {...HTMLAttributes, class: 'pw-comment'}, 0],
});

/** Attributes shared by both change marks. */
const changeAttributes = () => ({
  id: {default: null, parseHTML: element => element.dataset.change ?? null, renderHTML: attributes => ({'data-change': attributes.id})},
  author: {default: '', parseHTML: element => element.dataset.author ?? '', renderHTML: attributes => ({'data-author': attributes.author})},
  date: {default: '', parseHTML: element => element.dataset.date ?? '', renderHTML: attributes => ({'data-date': attributes.date})},
});

/** Text added while track changes was on. */
export const Insertion = Mark.create({
  name: 'insertion', inclusive: true, excludes: '', addAttributes: changeAttributes,
  parseHTML: () => [{tag: 'ins[data-change]'}],
  renderHTML: ({HTMLAttributes}) => ['ins', {...HTMLAttributes, class: 'pw-ins'}, 0],
});

/** Text deleted while track changes was on; it stays visible, struck through, until the change is accepted. */
export const Deletion = Mark.create({
  name: 'deletion', inclusive: false, excludes: '', addAttributes: changeAttributes,
  parseHTML: () => [{tag: 'del[data-change]'}],
  renderHTML: ({HTMLAttributes}) => ['del', {...HTMLAttributes, class: 'pw-del'}, 0],
});

export const trackKey = new PluginKey('trackChanges');
const WORD_BOUNDARY = /\s*[^\s]+\s*$|\s+$/;     // the word (with trailing space) ending at the caret, for Ctrl+Backspace
const NEXT_WORD = /^\s*[^\s]+\s*|^\s+/;         // the word starting at the caret, for Ctrl+Delete

/** Query. The author and a fresh timestamp for a change mark. */
const stamp = editor => ({author: editor.storage.trackChanges.author, date: new Date().toISOString()});

/**
 * Command. Marks [from, to) as deleted by this author. Text this author inserted is removed outright; text already
 * deleted is left alone. Returns the transaction's new `to` (positions shift when inserted text is removed).
 */
function markDeleted(tr, editor, from, to) {
  const schema = editor.schema;
  const {insertion, deletion} = schema.marks;
  const author = editor.storage.trackChanges.author;
  const ranges = [];
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isInline) return true;
    const start = Math.max(from, pos), end = Math.min(to, pos + node.nodeSize);
    const own = node.marks.find(mark => mark.type === insertion && mark.attrs.author === author);
    const gone = node.marks.some(mark => mark.type === deletion);
    if (!gone) ranges.push({start, end, own: Boolean(own)});
    return false;
  });
  const neighbour = [tr.doc.resolve(from).nodeBefore, tr.doc.resolve(to).nodeAfter].flatMap(node => node?.marks ?? [])
    .find(mark => mark.type === deletion && mark.attrs.author === author);  // a run of Backspace presses is one change, not one per letter
  const id = neighbour?.attrs.id ?? newId(), info = neighbour ? {author, date: neighbour.attrs.date} : stamp(editor);
  for (const range of ranges.reverse()) {
    if (range.own) tr.delete(range.start, range.end);
    else tr.addMark(range.start, range.end, deletion.create({id, ...info}));
  }
  return tr.mapping.map(to);
}

/** Command. Inserts text or a slice at `pos` carrying an insertion mark (reusing the id of the insertion it extends). */
function insertTracked(tr, editor, pos, content) {
  const {insertion, deletion} = editor.schema.marks;
  const before = tr.doc.resolve(pos).marks().find(mark => mark.type === insertion && mark.attrs.author === editor.storage.trackChanges.author);
  const mark = before ?? insertion.create({id: newId(), ...stamp(editor)});
  const size = tr.doc.content.size;
  if (typeof content === 'string') tr.insertText(content, pos); else tr.insert(pos, content);
  const end = pos + (tr.doc.content.size - size);
  tr.removeMark(pos, end, deletion).addMark(pos, end, mark);
  return end;
}

/** Command. The key plugin: routes typing, paste, cut and deletion keys into tracked edits while tracking is on. */
function trackPlugin(editor) {
  const on = () => editor.storage.trackChanges.on;
  /** Command. Deletes (as a tracked change) the character or word before or after an empty selection. */
  const deleteAround = (view, direction, byWord) => {
    const {selection} = view.state;
    const tr = view.state.tr;
    if (!selection.empty) {
      const end = markDeleted(tr, editor, selection.from, selection.to);
      view.dispatch(tr.setSelection(selection.constructor.near(tr.doc.resolve(direction < 0 ? tr.mapping.map(selection.from) : end))).scrollIntoView());
      return true;
    }
    const $head = selection.$head;
    const text = $head.parent.textContent, offset = $head.parentOffset;
    if (direction < 0 ? offset === 0 : offset === text.length) return false;  // a paragraph edge: the editor joins blocks itself
    const span = byWord ? (direction < 0 ? WORD_BOUNDARY.exec(text.slice(0, offset))?.[0].length : NEXT_WORD.exec(text.slice(offset))?.[0].length) ?? 1 : 1;
    const from = direction < 0 ? selection.from - span : selection.from, to = direction < 0 ? selection.from : selection.from + span;
    markDeleted(tr, editor, from, to);
    const caret = direction < 0 ? tr.mapping.map(from) : tr.mapping.map(to);
    view.dispatch(tr.setSelection(selection.constructor.near(tr.doc.resolve(caret))).scrollIntoView());
    return true;
  };
  return new Plugin({
    key: trackKey,
    props: {
      handleTextInput(view, from, to, text) {
        if (!on()) return false;
        const tr = view.state.tr;
        let at = to;
        if (from !== to) at = markDeleted(tr, editor, from, to);
        const end = insertTracked(tr, editor, at, text);
        view.dispatch(tr.setSelection(view.state.selection.constructor.near(tr.doc.resolve(end))).scrollIntoView());
        return true;
      },
      handleKeyDown(view, event) {
        if (!on() || event.isComposing) return false;
        const byWord = event.ctrlKey || event.metaKey;
        if (event.key === 'Backspace') return deleteAround(view, -1, byWord);
        if (event.key === 'Delete') return deleteAround(view, 1, byWord);
        return false;
      },
      handlePaste(view, event, slice) {
        if (!on()) return false;
        const {from, to} = view.state.selection;
        const tr = view.state.tr;
        const at = from === to ? to : markDeleted(tr, editor, from, to);
        const inline = new Slice(Fragment.from(slice.content.firstChild?.isTextblock && slice.content.childCount === 1 ? slice.content.firstChild.content : slice.content), 0, 0);
        const end = insertTracked(tr, editor, at, inline.content);
        view.dispatch(tr.setSelection(view.state.selection.constructor.near(tr.doc.resolve(end))).scrollIntoView());
        return true;
      },
      handleDOMEvents: {
        cut(view, event) {
          if (!on() || view.state.selection.empty) return false;
          event.preventDefault();
          const {from, to} = view.state.selection;
          const {dom, text} = view.serializeForClipboard(view.state.selection.content());
          event.clipboardData.setData('text/html', dom.innerHTML);
          event.clipboardData.setData('text/plain', text);
          const tr = view.state.tr;
          markDeleted(tr, editor, from, to);
          view.dispatch(tr);
          return true;
        },
      },
    },
  });
}

/** The track-changes extension: `storage.trackChanges.on` switches it; `author` names who edits. */
export const TrackChanges = Extension.create({
  name: 'trackChanges',
  addStorage: () => ({on: false, author: 'You'}),
  addProseMirrorPlugins() { return [trackPlugin(this.editor)]; },
});

/**
 * Pure function. The tracked changes of a document, in order: adjacent text with the same mark id is one change.
 *
 * Returns:
 *   {id, type: 'insertion'|'deletion', author, date, from, to, text}[]
 *
 * @example // "Hello <ins>big </ins>world" → [{id: 'a1', type: 'insertion', author: 'You', from: 7, to: 11, text: 'big ', date: '…'}]
 */
export function collectChanges(doc) {
  const changes = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return true;
    for (const mark of node.marks) {
      if (mark.type.name !== 'insertion' && mark.type.name !== 'deletion') continue;
      const last = changes.findLast(change => change.id === mark.attrs.id && change.type === mark.type.name);
      if (last && last.to === pos) { last.to = pos + node.nodeSize; last.text += node.text; }
      else changes.push({id: mark.attrs.id, type: mark.type.name, author: mark.attrs.author, date: mark.attrs.date, from: pos, to: pos + node.nodeSize, text: node.text});
    }
    return false;
  });
  return changes.sort((a, b) => a.from - b.from);
}

/**
 * Command. Accepts or rejects changes (those given, as {from, to, type}), last first so positions stay valid.
 * Accepting an insertion or rejecting a deletion removes the mark; the other two delete the text.
 *
 * @param {import('@tiptap/core').Editor} editor
 * @param {object[]} changes - Entries of collectChanges
 * @param {boolean} accept - true: accept; false: reject
 */
export function resolveChanges(editor, changes, accept) {
  const {insertion, deletion} = editor.schema.marks;
  const tr = editor.state.tr;
  for (const change of [...changes].sort((a, b) => b.from - a.from)) {
    const keepsText = (change.type === 'insertion') === accept;
    if (keepsText) tr.removeMark(change.from, change.to, change.type === 'insertion' ? insertion : deletion);
    else tr.delete(change.from, change.to);
  }
  if (tr.docChanged || tr.steps.length) editor.view.dispatch(tr);
}

/** Query. The changes inside the selection, or every change when nothing is selected. */
export function changesInSelection(editor) {
  const {from, to, empty} = editor.state.selection;
  const all = collectChanges(editor.state.doc);
  return empty ? all : all.filter(change => change.to > from && change.from < to);
}

/**
 * Pure function. The comment threads with the text they are anchored to and their place, in document order.
 *
 * @example // [{id: 'c1', author: 'Ana', text: 'Check this', replies: [], resolved: false, quote: 'the date', from: 14, to: 22}]
 */
export function collectComments(doc) {
  const anchors = new Map();
  doc.descendants((node, pos) => {
    if (!node.isText) return true;
    for (const mark of node.marks.filter(item => item.type.name === 'comment')) {
      const anchor = anchors.get(mark.attrs.id);
      if (anchor) { anchor.to = pos + node.nodeSize; anchor.quote += node.text; }
      else anchors.set(mark.attrs.id, {from: pos, to: pos + node.nodeSize, quote: node.text});
    }
    return false;
  });
  return (doc.attrs.comments ?? []).filter(thread => anchors.has(thread.id)).map(thread => ({...thread, ...anchors.get(thread.id)})).sort((a, b) => a.from - b.from);
}

/**
 * Command. Adds a comment on the selection (the mark and the thread, one undo step). Returns the new id, or null when
 * nothing is selected.
 */
export function addComment(editor, text, author) {
  const {from, to, empty} = editor.state.selection;
  if (empty) return null;
  const id = newId();
  const thread = {id, author, date: new Date().toISOString(), text, resolved: false, replies: []};
  const tr = editor.state.tr.addMark(from, to, editor.schema.marks.comment.create({id}))
    .setDocAttribute('comments', [...(editor.state.doc.attrs.comments ?? []), thread]);
  editor.view.dispatch(tr);
  return id;
}

/** Command. Changes one thread through `update(thread) → thread` (reply, resolve, edit): one undo step. */
export function updateComment(editor, id, update) {
  const comments = (editor.state.doc.attrs.comments ?? []).map(thread => thread.id === id ? update(thread) : thread);
  editor.view.dispatch(editor.state.tr.setDocAttribute('comments', comments));
}

/** Command. Deletes a comment: its mark everywhere and its thread. */
export function deleteComment(editor, id) {
  const tr = editor.state.tr;
  editor.state.doc.descendants((node, pos) => {
    const mark = node.isText && node.marks.find(item => item.type.name === 'comment' && item.attrs.id === id);
    if (mark) tr.removeMark(pos, pos + node.nodeSize, mark);
    return true;
  });
  tr.setDocAttribute('comments', (editor.state.doc.attrs.comments ?? []).filter(thread => thread.id !== id));
  editor.view.dispatch(tr);
}

/** Command. The review extensions for the editor. */
export function reviewExtensions() {
  return [Comment, Insertion, Deletion, TrackChanges];
}
