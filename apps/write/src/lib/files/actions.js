// What the File menu does: new, open, save, export, demos, autosave. Everything that touches the user's computer goes
// through files.js (File System Access API, or a file input and a download link where that is missing).
import {ask} from '../../aviary/javascript/ask.svelte.js';
import {ui, layout, getEditor, getPageView, notify} from '../state.svelte.js';
import {TYPES, pickFile, saveBlob, fileNameFor} from '../doc/files.js';
import {blankDocument, serialize, parse, loadDocument} from '../doc/documents.js';
import {demoById} from '../demos/index.js';

const AUTOSAVE_KEY = 'penguin-write:autosave';
const AUTOSAVE_DELAY_MS = 1200;  // after the last edit: frequent enough to lose little, rare enough not to stall typing
const OPEN_TYPES = [TYPES.pwrite, TYPES.docx, TYPES.html, TYPES.markdown, TYPES.text];

let fileHandle = null;  // the file the document was opened from or last saved to (File System Access API), else null

/** Query. The file name without its extension. @example stem('Quarterly report.docx') // 'Quarterly report' */
export const stem = name => name.replace(/\.[^.]+$/, '');

/** Command. Asks before throwing away unsaved edits; resolves true when it is fine to replace the document. */
async function confirmDiscard() {
  if (!ui.dirty) return true;
  return await ask('Unsaved changes', `"${getEditor().state.doc.attrs.title}" has changes that are not saved. Replace it anyway?`,
    [{value: 'cancel', label: 'Keep editing'}, {value: 'discard', label: 'Replace'}]) === 'discard';
}

/** Command. Puts a document into the editor and resets the file state (name, handle, dirty flag). */
export function showDocument(json, fileName = null, handle = null) {
  loadDocument(getEditor(), json);
  fileHandle = handle;
  ui.fileName = fileName;
  ui.dirty = false;
  ui.start = false;
  ui.currentPage = 1;
  getEditor().commands.focus('start');
}

/** Command. A new blank document. */
export async function newDocument() {
  if (!await confirmDiscard()) return;
  showDocument(blankDocument());
}

/** Command. Opens a demo document by id. */
export async function openDemo(id) {
  if (!await confirmDiscard()) return;
  const demo = demoById(id);
  showDocument(demo.build());
}

/**
 * Command. Reads a file the user picked into document JSON by its extension; throws a readable error for other types.
 *
 * @param {File} file
 */
async function readAny(file) {
  const schema = getEditor().schema, extension = file.name.split('.').pop().toLowerCase(), title = stem(file.name);
  if (extension === 'pwrite') return parse(await file.text());
  const {docxToDoc, htmlFileToDoc, markdownToDoc, textToDoc} = await import('./import.js');  // loaded when a foreign file is opened: mammoth and marked are large
  if (extension === 'docx') return docxToDoc(schema, await file.arrayBuffer(), title);
  if (['html', 'htm'].includes(extension)) return htmlFileToDoc(schema, await file.text(), title);
  if (['md', 'markdown'].includes(extension)) return markdownToDoc(schema, await file.text(), title);
  if (extension === 'txt') return textToDoc(schema, await file.text(), title);
  throw new Error(`Cannot open "${file.name}": Penguin Write opens .pwrite, .docx, .html, .md and .txt files`);
}

/** Command. Opens a file from the user's computer. Reports an unreadable file in the readout and does not change the document. */
export async function openFile() {
  const picked = await pickFile(OPEN_TYPES);
  if (!picked) return;
  if (!await confirmDiscard()) return;
  let json;
  try { json = await readAny(picked.file); }
  catch (error) { notify(`Could not open ${picked.file.name}: ${error.message}`, 'error'); throw error; }
  const native = picked.file.name.toLowerCase().endsWith('.pwrite');
  showDocument(json, native ? picked.file.name : null, native ? picked.handle : null);
  notify(`Opened ${picked.file.name}`);
}

/** Command. Opens an already chosen File (drag and drop). */
export async function openDropped(file) {
  if (!await confirmDiscard()) return;
  let json;
  try { json = await readAny(file); }
  catch (error) { notify(`Could not open ${file.name}: ${error.message}`, 'error'); throw error; }
  showDocument(json);
  notify(`Opened ${file.name}`);
}

/**
 * Command. Saves the document as a .pwrite file: back to the same file when known, else asks where (or downloads).
 *
 * @param {boolean} asNew - Always ask where (Save As)
 */
export async function saveFile(asNew = false) {
  const editor = getEditor();
  const title = editor.state.doc.attrs.title;
  const blob = new Blob([serialize(editor.getJSON())], {type: 'application/json'});
  const saved = await saveBlob(blob, {name: fileNameFor(title, 'pwrite'), type: TYPES.pwrite, handle: asNew ? null : fileHandle});
  if (!saved) return;
  fileHandle = saved.handle;
  ui.fileName = saved.name;
  ui.dirty = false;
  notify(`Saved ${saved.name}`);
}

/** Query. Page numbers of the headings, by their order in the document, as the pagination engine last measured them. */
function headingPages() {
  const sorted = [...layout.current.headings].sort((a, b) => a.pos - b.pos);
  return new Map(sorted.map((heading, index) => [index, heading.page + 1]));
}

/** Command. Exports to Word, HTML, Markdown or plain text ("docx", "html", "markdown", "text"). */
export async function exportAs(kind) {
  const editor = getEditor();
  const title = editor.state.doc.attrs.title;
  const attrs = editor.state.doc.attrs;
  const jobs = {  // each loads its converter on use: docx and turndown are large
    docx: async () => ({blob: await (await import('./docx-export.js')).docToDocx(editor.getJSON(), {headingPages: headingPages()}), extension: 'docx', type: TYPES.docx}),
    html: async () => ({blob: new Blob([(await import('./export.js')).exportHtml(editor.getHTML(), attrs)], {type: 'text/html'}), extension: 'html', type: TYPES.html}),
    markdown: async () => ({blob: new Blob([(await import('./export.js')).exportMarkdown(editor.getHTML())], {type: 'text/markdown'}), extension: 'md', type: TYPES.markdown}),
    text: async () => ({blob: new Blob([(await import('./export.js')).exportText(editor.state.doc)], {type: 'text/plain'}), extension: 'txt', type: TYPES.text}),
  };
  let job;
  try { job = await jobs[kind](); }
  catch (error) { notify(`Export failed: ${error.message}`, 'error'); throw error; }
  const saved = await saveBlob(job.blob, {name: fileNameFor(title, job.extension), type: job.type});
  if (saved) notify(`Exported ${saved.name}`);
}

/** Command. Prints through the browser's print dialog, where "Save as PDF" makes a PDF at true page size. */
export function printDocument() { return getPageView().print(); }

let autosaveTimer = null;

/**
 * Command. Keeps a copy of the document in this browser a moment after the last edit (call after every change); it is
 * restored on the next visit. Reports a failed save (storage full, blocked) in the readout; it never fails silently.
 */
export function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    const editor = getEditor();
    if (!editor) return;
    try { localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({doc: editor.getJSON(), fileName: ui.fileName})); }
    catch (error) { notify(`Could not keep a copy in this browser: ${error.message}`, 'error'); }
  }, AUTOSAVE_DELAY_MS);
}

/** Query. The document kept by autosave, or null (nothing kept, or the browser blocks storage). */
export function readAutosave() {
  let raw;
  try { raw = localStorage.getItem(AUTOSAVE_KEY); }
  catch { return null; }  // storage blocked (private window): there is nothing to restore
  if (!raw) return null;
  const saved = JSON.parse(raw);
  return saved?.doc?.type === 'doc' ? saved : null;
}
