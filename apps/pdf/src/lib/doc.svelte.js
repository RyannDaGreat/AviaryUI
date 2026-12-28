/**
 * One open document (a tab): its source files, its editable state with undo history, its view and its selection.
 * See model.js for the data model.
 */
import {closePdf, loadPdf} from "./pdfjs.js";
import {fieldsFromPdfjs} from "./fields.js";
import {newId} from "./model.js";
import {importAnnots} from "./pdf/importAnnots.js";
import {readOutline, documentOutline} from "./outline.js";
import {readLinks} from "./links.js";

/**
 * Command. Read a PDF file into a Source: pdf.js document, form fields, outline and properties. Its markup annotations
 * move into the returned per-page lists (and out of the bytes pdf.js renders), so the user can edit them.
 *
 * @param {Uint8Array} bytes - PDF file
 * @param {string} name - File name
 * @param {string} [password] - For an encrypted file
 * @returns {Promise<{source: object, annots: object[][], warnings: string[], info: object}>} annots[i]: page i's Annots
 */
export async function readSource(bytes, name, password) {
  const id = newId("src");
  const warnings = [];
  let pdf = await loadPdf(bytes, password);
  let annots = [];
  if (!password) {  // an encrypted file stays as it is: pdf-lib cannot rewrite it, so its markup is shown but not editable
    try {
      const imported = await importAnnots(bytes, `${id}-`);
      annots = imported.pages;
      if (imported.bytes !== bytes) {
        bytes = imported.bytes;
        await closePdf(pdf);
        pdf = await loadPdf(bytes);
      }
    } catch (error) {
      warnings.push(`${name}: its notes and highlights are shown but cannot be edited (${error.message}).`);
    }
  }
  const pages = await Promise.all(Array.from({length: pdf.numPages}, (_, i) => pdf.getPage(i + 1)));
  const sizes = pages.map(page => ({w: page.view[2] - page.view[0], h: page.view[3] - page.view[1], x: page.view[0], y: page.view[1], rotate: page.rotate}));  // points, unrotated view box
  const lists = await Promise.all(pages.map(page => page.getAnnotations()));
  const fields = lists.flatMap((list, i) => fieldsFromPdfjs(list, i));
  const links = await Promise.all(lists.map(list => readLinks(pdf, list)));  // links[i]: page i's links
  const meta = (await pdf.getMetadata()).info ?? {};
  const info = {title: meta.Title ?? "", author: meta.Author ?? "", subject: meta.Subject ?? "", keywords: meta.Keywords ?? ""};
  const source = {id, name, bytes, pdf, fields, links, sizes, outline: await readOutline(pdf), encrypted: Boolean(password)};
  return {source, annots, warnings, info};
}

/**
 * Pure function. New Pages for every page of a source, with their annotations.
 *
 * @param {object} source - Source
 * @param {object[][]} annots - Per-page Annots
 * @returns {object[]} Page[]
 *
 * @example // pagesOf({id: "s1", pdf: {numPages: 2}}, [[], []]) → [{key, src: "s1", index: 0, rotate: 0, annots: []}, …]
 */
export function pagesOf(source, annots) {
  return Array.from({length: source.pdf.numPages}, (_, index) => ({key: newId("p"), src: source.id, index, rotate: 0, annots: annots[index] ?? []}));
}

export class PdfDoc {
  id = newId("doc");
  name = $state("Untitled.pdf");
  handle = null;  // FileSystemFileHandle when opened or saved through the File System Access API
  sources = new Map();
  state = $state.raw({pages: [], forms: {}, info: {title: "", author: "", subject: "", keywords: ""}});
  past = $state.raw([]);
  future = $state.raw([]);
  saved = $state.raw(null);
  dirty = $derived(this.state !== this.saved);
  view = $state({mode: "continuous", rotation: 0, fit: "width", zoom: 1, page: 0});
  selection = $state({annot: null, pageKey: null, pages: [], anchor: ""});  // the selected annotation (id + its page's key); pages: keys picked in the thumbnails
  version = $state(0);  // bumps when sources change (a merge), for caches keyed on sources
  outline = $derived.by(() => { void this.version; return documentOutline(this.sources, this.state.pages); });  // bookmarks of the pages as they are now
  find = $state({query: "", matchCase: false, wholeWord: false, hits: [], current: -1, busy: false});  // the search panel's state; see find.svelte.js
  viewer = null;  // set by the open Viewer: {goTo, zoomBy, zoomTo, fit, step, ...}; null while no viewer shows this document
  textCache = new Map();  // "src:index" → Promise<TextContent>

  /**
   * Command. Set up the document from its first source.
   * @param {{source: object, annots: object[][]}} read - readSource() result
   * @param {string} name - Tab name
   * @param {object} [handle] - File handle
   */
  constructor(read, name, handle = null) {
    this.name = name;
    this.handle = handle;
    this.sources.set(read.source.id, read.source);
    this.state = {...this.state, pages: pagesOf(read.source, read.annots), info: read.info ?? this.state.info};
    this.saved = this.state;
  }

  /** Command. Make `next` the state and remember the old one for undo. @param {object} next - DocState @param {object} [from] - The state the edit started from (a drag previews states before it commits) */
  commit(next, from = this.state) {
    if (next === from) return;
    this.past = [...this.past, from];
    this.future = [];
    this.state = next;
  }

  /** Command. Show `next` without a history entry (live drags); a later commit(…, from) records the edit once. @param {object} next - DocState */
  preview(next) { this.state = next; }

  /** Command. Step back one edit. */
  undo() {
    if (!this.past.length) return;
    this.future = [this.state, ...this.future];
    this.state = this.past.at(-1);
    this.past = this.past.slice(0, -1);
    this.dropStaleSelection();
  }

  /** Command. Step forward one undone edit. */
  redo() {
    if (!this.future.length) return;
    this.past = [...this.past, this.state];
    this.state = this.future[0];
    this.future = this.future.slice(1);
    this.dropStaleSelection();
  }

  /** Command. Forget a selected annotation or pages that the current state no longer has. */
  dropStaleSelection() {
    const page = this.state.pages.find(p => p.key === this.selection.pageKey);
    if (!page?.annots.some(a => a.id === this.selection.annot)) Object.assign(this.selection, {annot: null, pageKey: null});
    const keys = new Set(this.state.pages.map(p => p.key));
    this.selection.pages = this.selection.pages.filter(key => keys.has(key));
  }

  /**
   * Pure function. The state with one page's fields replaced by fn(page).
   * @param {object} state - DocState
   * @param {string} key - Page key
   * @param {(page: object) => object} fn - New page from the old
   * @returns {object} DocState
   */
  static withPage(state, key, fn) {
    return {...state, pages: state.pages.map(p => p.key === key ? fn(p) : p)};
  }

  /** Command. Add an annotation to a page and select it. @param {string} key - Page key @param {object} annot - Annot */
  addAnnot(key, annot) {
    this.commit(PdfDoc.withPage(this.state, key, p => ({...p, annots: [...p.annots, annot]})));
    Object.assign(this.selection, {annot: annot.id, pageKey: key});
  }

  /** Command. Replace an annotation by fn(annot). @param {string} key - Page key @param {string} id - Annot id @param {(a: object) => object} fn @param {boolean} [live] - preview only */
  updateAnnot(key, id, fn, live = false) {
    const next = PdfDoc.withPage(this.state, key, p => ({...p, annots: p.annots.map(a => a.id === id ? {...fn(a), modified: new Date().toISOString()} : a)}));
    live ? this.preview(next) : this.commit(next);
  }

  /** Command. Delete an annotation. @param {string} key - Page key @param {string} id - Annot id */
  removeAnnot(key, id) {
    this.commit(PdfDoc.withPage(this.state, key, p => ({...p, annots: p.annots.filter(a => a.id !== id)})));
    if (this.selection.annot === id) Object.assign(this.selection, {annot: null, pageKey: null});
  }

  /** Command. Replace the page list (reorder, rotate, delete, insert). @param {object[]} pages - Page[] */
  setPages(pages) { this.commit({...this.state, pages}); this.dropStaleSelection(); }

  /** Command. Set one form field's value. @param {string} src - Source id @param {string} name - Field name @param {*} value - FieldValue */
  setField(src, name, value) {
    const forms = {...this.state.forms, [src]: {...this.state.forms[src], [name]: value}};
    this.commit({...this.state, forms});
  }

  /** Query. A field's current value: the user's, else the file's. @param {string} src @param {object} field - FieldInfo */
  fieldValue(src, field) {
    const mine = this.state.forms[src]?.[field.name];
    return mine === undefined ? field.value : mine;
  }

  /** Command. Add a source file (merge, image or blank page) without changing the pages. @param {{source, annots}} read @returns {object[]} its Pages */
  addSource(read) {
    this.sources.set(read.source.id, read.source);
    this.version += 1;
    return pagesOf(read.source, read.annots);
  }

  /** Query. A page's pdf.js page proxy. @param {object} page - Page @returns {Promise<object>} */
  pdfPage(page) { return this.sources.get(page.src).pdf.getPage(page.index + 1); }

  /** Query. A page's text content (cached). @param {object} page - Page @returns {Promise<object>} */
  textOf(page) {
    const id = `${page.src}:${page.index}`;
    if (!this.textCache.has(id)) this.textCache.set(id, this.pdfPage(page).then(p => p.getTextContent()));
    return this.textCache.get(id);
  }

  /** Command. Mark the current state as saved. @param {string} [name] @param {object} [handle] */
  markSaved(name, handle) {
    this.saved = this.state;
    if (name) this.name = name;
    if (handle) this.handle = handle;
  }

  /** Command. Free every pdf.js document. */
  destroy() { for (const source of this.sources.values()) closePdf(source.pdf); }
}
