// The code editor's CodeMirror setup and its session. The Code tab's component is re-created on every tab switch, so
// the EditorState (text, undo history, selection) and scroll position are kept here, keyed by the cart revision, and
// handed back to the next view; a newly loaded cart (new cartRev) starts a fresh state with an empty history.
import {mount, unmount} from "svelte";
import {EditorState, Prec} from "@codemirror/state";
import {EditorView, runScopeHandlers, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, drawSelection, dropCursor, rectangularSelection, crosshairCursor} from "@codemirror/view";
import {defaultKeymap, history, historyKeymap, indentWithTab, toggleComment} from "@codemirror/commands";
import {indentOnInput, bracketMatching, indentUnit} from "@codemirror/language";
import {autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap} from "@codemirror/autocomplete";
import {search, searchKeymap, highlightSelectionMatches, getSearchQuery, openSearchPanel} from "@codemirror/search";
import {floeLua} from "./lua.js";
import {floeTheme} from "./theme.js";
import {floeCompletions, floeHover, floeSignature} from "./assist.js";
import {errorMark, setErrorMark} from "./errors.js";
import SearchBar from "./SearchBar.svelte";

const INDENT = "  ";  // carts indent with two spaces (the demo carts and the default cart do)

let listener = null;  // the mounted component's update callback (the extensions outlive components, so they call through this)
let saved = null;  // {cartRev, state, scroll}: the last view's session
let lastScroll = null;  // the live view's scroll snapshot, taken on every scroll: by the time a component is destroyed its view has left the page and reads as unscrolled

/**
 * Pure function. Counts the matches of a search query and finds which one the selection is on.
 *
 * @param {EditorState} state
 * @param {SearchQuery} query
 * @returns {{count: number, current: number}} current: 1-based index of the selected match, 0 if none
 *
 * @example // matchCount(EditorState.create({doc: "a b a"}), new SearchQuery({search: "a"})) → {count: 2, current: 0}
 */
export function matchCount(state, query) {
  if (!query.valid) return {count: 0, current: 0};
  const {from, to} = state.selection.main;
  let count = 0, current = 0;
  const cursor = query.getCursor(state);
  for (let match = cursor.next(); !match.done; match = cursor.next()) {
    count++;
    if (match.value.from === from && match.value.to === to) current = count;
  }
  return {count, current};
}

/** Query (builds a panel). CodeMirror's search panel, drawn by SearchBar.svelte as an Aviary toolbar. */
function searchPanel(view) {
  const dom = Object.assign(document.createElement("div"), {className: "floe-search"});
  dom.addEventListener("keydown", event => { if (runScopeHandlers(view, event, "search-panel")) event.preventDefault(); });  // Escape, F3, Ctrl+G in the bar, as in CodeMirror's own panel
  const panel = $state({query: getSearchQuery(view.state), ...matchCount(view.state, getSearchQuery(view.state))});
  let component = null;
  return {
    dom, top: true,
    mount() {
      component = mount(SearchBar, {target: dom, props: {view, panel}});
      dom.querySelector("[main-field]").select();  // opening the bar puts the cursor in its field, as CodeMirror's own panel does
    },
    update(update) {
      const query = getSearchQuery(update.state);
      if (!update.docChanged && !update.selectionSet && query.eq(panel.query)) return;
      Object.assign(panel, {query, ...matchCount(update.state, query)});
    },
    destroy() { if (component) unmount(component); },
  };
}

/** Every editor extension; built once so a kept EditorState still works in the next view. */
const EXTENSIONS = [
  lineNumbers(), highlightActiveLineGutter(), highlightSpecialChars(), history(), drawSelection(), dropCursor(),
  EditorState.allowMultipleSelections.of(true), indentOnInput(), indentUnit.of(INDENT), bracketMatching(), closeBrackets(),
  autocompletion({override: [floeCompletions], icons: false}), rectangularSelection(), crosshairCursor(), highlightActiveLine(),
  highlightSelectionMatches({wholeWords: true}), search({top: true, createPanel: searchPanel}),
  Prec.highest(keymap.of([{key: "Mod-Enter", run: () => true}])),  // Ctrl+Enter runs the cart (App.svelte); without this CodeMirror also inserts a line
  keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...completionKeymap, indentWithTab]),
  floeLua, floeTheme, floeHover, floeSignature, errorMark,
  EditorView.contentAttributes.of({"aria-label": "Cart code"}),
  EditorView.updateListener.of(update => listener?.(update)),
];

/** Pure function. A new editor state for some code, with an empty history. @example freshState("x = 1").doc.lines // 1 */
export const freshState = code => EditorState.create({doc: code, extensions: EXTENSIONS});

/**
 * Command. Makes the editor view in a parent element: the kept session if it belongs to this cart and still holds its
 * code, else a fresh state. Updates go to onUpdate.
 *
 * @param {HTMLElement} parent
 * @param {{cartRev: number, code: string, onUpdate: (update) => void}} options
 * @returns {EditorView}
 */
export function createView(parent, {cartRev, code, onUpdate}) {
  listener = onUpdate;
  const keep = saved && saved.cartRev === cartRev && saved.state.doc.toString() === code;
  const view = new EditorView({parent, state: keep ? saved.state : freshState(code)});
  lastScroll = keep ? saved.scroll : null;
  view.scrollDOM.addEventListener("scroll", () => { if (view.scrollDOM.isConnected) lastScroll = view.scrollSnapshot(); }, {passive: true});
  if (keep) scrollWhenSized(view, saved.scroll);
  return view;
}

/**
 * Command. Scrolls a view to a scroll snapshot as soon as its scroller has a height. A pane laid out by SplitPane starts
 * at zero size (it measures its own width first), and a scroll position set on a zero-height scroller is lost.
 *
 * @param {EditorView} view
 * @param {StateEffect} snapshot - from view.scrollSnapshot()
 */
function scrollWhenSized(view, snapshot) {
  if (view.scrollDOM.clientHeight) { view.dispatch({effects: snapshot}); return; }
  const observer = new ResizeObserver(() => {
    if (!view.scrollDOM.clientHeight) return;
    observer.disconnect();
    view.dispatch({effects: snapshot});
  });
  observer.observe(view.scrollDOM);
}

/** Command. Keeps a view's session for the next view of the same cart, then destroys the view. */
export function closeView(view, cartRev) {
  saved = {cartRev, state: view.state, scroll: lastScroll ?? view.scrollSnapshot()};
  listener = null;
  view.destroy();
}

/** Command. Replaces the document with a new cart's code, forgets the undo history and the error mark, scrolls to the top left. */
export function resetView(view, code) {
  view.setState(freshState(code));
  view.scrollDOM.scrollTo(0, 0);
  lastScroll = null;
}

/** The user event of a text change that came from the cart (an undo outside the editor), not from typing. */
export const FROM_CART = "set.cart";

/** Command. Replaces the text (an undo outside the editor changed the cart's code); the change is undoable here too. */
export function replaceText(view, code) {
  view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: code}, userEvent: FROM_CART});
}

/** Command. Moves the view into another host element (the help pane opened or closed), keeping its scroll position. */
export function moveView(view, host) {
  if (view.dom.parentNode === host) return;
  const scroll = lastScroll ?? view.scrollSnapshot();
  host.append(view.dom);
  view.requestMeasure();
  scrollWhenSized(view, scroll);
}

/** Command. Selects a line's text (after its indentation), scrolls it to the middle and focuses the editor. */
export function gotoLine(view, number) {
  const line = view.state.doc.line(Math.min(Math.max(1, number), view.state.doc.lines));
  const start = line.from + /^\s*/.exec(line.text)[0].length;
  view.dispatch({selection: {anchor: start, head: line.to}, effects: EditorView.scrollIntoView(line.from, {y: "center"})});
  view.focus();
}

/** Command. Marks the error line, or clears the mark (null). */
export function markError(view, error) {
  view.dispatch({effects: setErrorMark.of(error)});
}

/** Command. Inserts text at the cursor (replacing the selection), focuses the editor. */
export function insertText(view, text) {
  const {from, to} = view.state.selection.main;
  view.dispatch({changes: {from, to, insert: text}, selection: {anchor: from + text.length}, scrollIntoView: true, userEvent: "input"});
  view.focus();
}

/** Command. Comments or uncomments the selected lines (Ctrl+/). */
export function commentLines(view) { toggleComment(view); view.focus(); }

/** Command. Opens the find bar. */
export function openFind(view) { openSearchPanel(view); }

/**
 * Query. The API-style name under or just before the cursor (for the help pane's highlight), or "".
 *
 * @param {EditorState} state
 * @returns {string}
 */
export function wordAtCursor(state) {
  const head = state.selection.main.head;
  const range = state.wordAt(head) ?? state.wordAt(Math.max(0, head - 1));
  return range ? state.sliceDoc(range.from, range.to) : "";
}
