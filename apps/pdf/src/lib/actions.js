/**
 * Actions on the open document that both buttons and keyboard commands run, so each exists once.
 */
import {ui} from "./ui.svelte.js";
import {markSelectedText} from "./pageApi.js";
import {rotatePages, removePages, duplicatePages, positionsOf} from "./pageOps.js";
import {MODES} from "./layout.js";
import {app, say, insertBlank, savePartsOf} from "./app.svelte.js";

const MARKUP = new Set(["highlight", "underline", "strikeout"]);
export const MIN_PAGES = 1;  // a PDF has at least one page: the file format has no empty document

/**
 * Command. Pick a tool. A marking tool picked while text is selected marks that text at once.
 *
 * @param {object} doc - PdfDoc
 * @param {string} id - TOOLS id
 */
export function chooseTool(doc, id) {
  ui.tool = id;
  ui.popover = null;
  Object.assign(doc.selection, {annot: null, pageKey: null});
  if (MARKUP.has(id)) markSelectedText(id);
}

/**
 * Command. Delete what is selected: the annotation, or in Organize the selected pages.
 *
 * @param {object} doc - PdfDoc
 * @returns {boolean} Whether anything was deleted
 */
export function deleteSelection(doc) {
  if (app.view === "organize" && doc.selection.pages.length) {
    if (doc.selection.pages.length >= doc.state.pages.length) {
      say("A PDF needs at least one page. Keep one page.", "error");
      return false;
    }
    doc.setPages(removePages(doc.state.pages, doc.selection.pages));
    return true;
  }
  if (doc.selection.annot) {
    doc.removeAnnot(doc.selection.pageKey, doc.selection.annot);
    ui.popover = null;
    return true;
  }
  return false;
}

/**
 * Command. Turn the selected pages (or the current page) clockwise or back.
 *
 * @param {object} doc - PdfDoc
 * @param {number} degrees - 90 or -90
 */
export function rotateSelected(doc, degrees) {
  const keys = doc.selection.pages.length ? doc.selection.pages : [doc.state.pages[doc.view.page].key];
  doc.setPages(rotatePages(doc.state.pages, keys, degrees));
}

/**
 * Command. Copy the selected pages next to the originals.
 *
 * @param {object} doc - PdfDoc
 */
export function duplicateSelected(doc) {
  if (doc.selection.pages.length) doc.setPages(duplicatePages(doc.state.pages, doc.selection.pages));
}

/**
 * Command. Add a blank page after the last selected page (or at the end).
 *
 * @param {object} doc - PdfDoc
 */
export function addBlankAfterSelection(doc) {
  const last = positionsOf(doc.state.pages, doc.selection.pages).at(-1);
  insertBlank(doc, last === undefined ? doc.state.pages.length : last + 1);
}

/**
 * Command. Save the selected pages as their own file.
 *
 * @param {object} doc - PdfDoc
 */
export function extractSelected(doc) {
  const indices = positionsOf(doc.state.pages, doc.selection.pages);
  if (!indices.length) { say("Select the pages to extract first.", "error"); return; }
  savePartsOf(doc, [{name: `pages ${indices.map(i => i + 1).join(",")}`.slice(0, 40), indices}]);
}

/**
 * Command. Show the next layout mode.
 *
 * @param {object} doc - PdfDoc
 */
export function cycleMode(doc) {
  const at = MODES.findIndex(m => m.value === doc.view.mode);
  doc.view.mode = MODES[(at + 1) % MODES.length].value;
}

/**
 * Command. Follow a link of a page: go to the page it names (where that page is now in the document), or open its web address.
 *
 * @param {object} doc - PdfDoc
 * @param {string} src - Source id of the page the link is on
 * @param {{page: number|null, url: string|null}} link - See links.js
 */
export function followLink(doc, src, link) {
  if (link.url) {
    window.open(link.url, "_blank", "noopener,noreferrer");
    return;
  }
  const position = doc.state.pages.findIndex(page => page.src === src && page.index === link.page);
  if (position < 0) say("That link points at a page that is no longer in this document.");
  else doc.viewer?.goTo(position);
}
