// Find and replace on top of prosemirror-search: the find panel's fields become the editor's search query.
import {SearchQuery, setSearchState, getSearchState, findNext, findPrev, replaceNext, replaceAll} from 'prosemirror-search';

/**
 * Command. Sends the panel's query to the editor (highlights every match). An empty query clears the highlights.
 *
 * @param {import('@tiptap/core').Editor} editor
 * @param {{findQuery: string, replaceWith: string, matchCase: boolean, wholeWord: boolean}} fields
 */
export function applySearch(editor, fields) {
  const query = new SearchQuery({search: fields.findQuery, caseSensitive: fields.matchCase, wholeWord: fields.wholeWord, replace: fields.replaceWith});
  editor.view.dispatch(setSearchState(editor.state.tr, query));
}

/** Command. Selects the next (or previous) match, wrapping round the document end, and scrolls it into view. */
export function step(editor, direction) {
  const command = direction < 0 ? findPrev : findNext;
  command(editor.state, tr => editor.view.dispatch(tr.scrollIntoView()), editor.view);
}

/** Command. Replaces the current match and moves to the next. */
export function replaceCurrent(editor) {
  replaceNext(editor.state, tr => editor.view.dispatch(tr.scrollIntoView()), editor.view);
}

/** Command. Replaces every match in one undo step. */
export function replaceEvery(editor) {
  replaceAll(editor.state, tr => editor.view.dispatch(tr));
}

/**
 * Query. How many matches there are and which one the selection is on (1-based, 0 when the selection is on none).
 *
 * @example matchInfo(editor) // {count: 7, current: 3}
 */
export function matchInfo(editor) {
  const query = getSearchState(editor.state)?.query;
  if (!query?.valid) return {count: 0, current: 0};
  const {from, to} = editor.state.selection;
  let count = 0, current = 0, at = 0;
  for (let found = query.findNext(editor.state, at); found; found = query.findNext(editor.state, at)) {
    count++;
    if (found.from === from && found.to === to) current = count;
    at = Math.max(found.to, found.from + 1);  // an empty match must still advance
    if (at > editor.state.doc.content.size) break;
  }
  return {count, current};
}
