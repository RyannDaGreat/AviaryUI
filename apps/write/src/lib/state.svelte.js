// App-wide reactive state. The Tiptap editor itself is not reactive (a proxied editor breaks ProseMirror); components
// read `ed.tick`, which every transaction bumps, and then ask the editor what they need.

/** Reactive editor signals: tick changes on every transaction, ready once the editor exists. */
export const ed = $state({tick: 0, ready: false});

/** The page layout the pagination engine measured last (replaced whole, so it is not deeply proxied). */
export const layout = $state({current: {pages: [{footnotes: []}], headings: [], paged: true}});

/** Interface state that is not part of the document. */
export const ui = $state({
  family: 'nocturne',     // colour family of the interface (data-family)
  mode: 'light',          // 'light' or 'dark' (data-theme)
  start: false,           // the start screen (document gallery) is showing
  outline: false,         // outline pane open (slides over the left of the desk)
  outlineTab: 'headings', // 'headings' or 'pages'
  review: false,          // comments and changes pane open (right of the desk)
  find: false,            // find and replace panel open
  replace: false,         // the panel's replace row shown
  findQuery: '', replaceWith: '', matchCase: false, wholeWord: false,
  zoom: 1,                // page zoom factor
  zoomMode: 'custom',     // 'custom' (zoom is a number), 'width' (fit the page width) or 'page' (fit the whole page)
  view: 'print',          // 'print' (pages) or 'draft' (one continuous column)
  spellcheck: true,
  track: false,           // track changes on
  author: 'You',
  fileName: null,         // name of the file on disk, null before the first save
  dirty: false,           // edited since the last save or open
  currentPage: 1,         // the page holding the caret
  focusMode: false,       // chrome hidden entirely until the pointer visits an edge
  receded: false,         // the chrome is faded because the user is typing
  dialog: null,           // name of the open dialog ('pagesetup', 'link', 'table', …)
  dialogProps: null,      // what that dialog needs ({text, href} for the link dialog)
  paletteOpen: false,
  activeComment: null,    // id of the comment thread the user is looking at
  notice: '',             // a short message in the corner readout (saved, exported, errors)
  noticeKind: 'info',     // 'info' or 'error'
});

let editor = null;
let pageView = null;

/** Command. Registers the editor instance (PageView, once). */
export function setEditor(instance) { editor = instance; ed.ready = Boolean(instance); }

/** Query. The editor instance, or null before it mounts. */
export function getEditor() { return editor; }

/** Command. Registers the page view (its zoom, print and reveal functions). */
export function setPageView(instance) { pageView = instance; }

/** Query. The page view component instance. */
export function getPageView() { return pageView; }

const NOTICE_MS = 4000;  // long enough to read a file name
const ERROR_NOTICE_MS = 9000;  // an error needs reading twice

/**
 * Command. Shows a short message in the corner readout for a few seconds.
 *
 * @param {string} text - Message, e.g. "Saved report.pwrite"
 * @param {'info'|'error'} kind - Errors stay longer and are marked
 */
export function notify(text, kind = 'info') {
  ui.notice = text;
  ui.noticeKind = kind;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => { ui.notice = ''; }, kind === 'error' ? ERROR_NOTICE_MS : NOTICE_MS);
}

/** Command. Opens a dialog by name, with the props it needs. */
export function openDialog(name, props = null) { ui.dialog = name; ui.dialogProps = props; }
