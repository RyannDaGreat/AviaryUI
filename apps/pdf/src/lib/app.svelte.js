/**
 * App-wide state and the actions that open, save and combine documents. Components read `app`; everything that touches
 * files or the document list goes through the functions here, so each failure is reported in one way (a message the user
 * sees, and the console).
 */
import {PdfDoc, readSource, pagesOf} from "./doc.svelte.js";
import {PasswordException} from "./pdfjs.js";
import {writePdf} from "./pdf/write.js";
import {blankPdf, imagePdf} from "./pdf/make.js";
import {pickFiles, saveFile, readFiles, derivedName, stem, isImage, zipBytes, download} from "./files.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {AnnotationMode, closePdf, loadPdf} from "./pdfjs.js";
import {renderPage} from "./render.js";

const TOAST_MS = 7000;  // how long a message stays: long enough to read a sentence
const PRINT_SCALE = 2;  // device px per point when printing: 144 dpi
const ERROR_KIND = "error";

export const app = $state({
  docs: [],
  activeId: null,
  view: "read",  // "read" | "organize"
  demos: [],
  busy: "",  // what the app is doing that takes a while ("Saving"), or ""
  toast: null,  // {id, text, kind}
  password: null,  // {name, resolve}: a file waits for its password
  dialog: null,  // "info" | "split" | "keys": the open dialog
});

/** Query. The open document, or undefined on the start screen. @returns {object|undefined} */
export const activeDoc = () => app.docs.find(d => d.id === app.activeId);

let toastTimer = 0;

/**
 * Command. Show a message at the bottom of the window.
 *
 * @param {string} text - What happened
 * @param {string} [kind] - "info" | "error"
 */
export function say(text, kind = "info") {
  clearTimeout(toastTimer);
  app.toast = {id: Math.random(), text, kind};
  if (kind !== ERROR_KIND) toastTimer = setTimeout(() => { app.toast = null; }, TOAST_MS);  // an error stays until dismissed
}

/**
 * Command. Run an action; report any failure to the user and the console instead of letting it vanish.
 *
 * @param {string} what - What was being done, for the message ("Saving")
 * @param {() => Promise<*>} action - The work
 * @returns {Promise<*>} The action's result, or undefined when it failed
 */
export async function attempt(what, action) {
  app.busy = what;
  try {
    return await action();
  } catch (error) {
    console.error(`Penguin PDF: ${what} failed:`, error);
    say(`${what} failed. ${error.message}`, ERROR_KIND);
  } finally {
    app.busy = "";
  }
}

/**
 * Command. Ask for the password of an encrypted file.
 *
 * @param {string} name - File name
 * @param {boolean} [wrong] - The last password did not work; the dialog says so
 * @returns {Promise<string|null>} The password, or null if the user gave up
 */
export const askPassword = (name, wrong = false) => new Promise(resolve => { app.password = {name, resolve, wrong}; });

/**
 * Command. Read a PDF into a source, asking for a password when it needs one.
 *
 * @param {Uint8Array} bytes - PDF file
 * @param {string} name - File name
 * @returns {Promise<object|null>} readSource() result, or null if the user gave up on the password
 */
export async function readWithPassword(bytes, name) {
  let password;
  for (;;) {
    try {
      return await readSource(bytes, name, password);
    } catch (error) {
      if (!(error instanceof PasswordException)) throw error;
      password = await askPassword(name, password !== undefined);  // a second ask means the first password failed
      if (password === null) return null;
    }
  }
}

/**
 * Command. Bytes and a name as a PDF source: a PDF as is, a picture as a one-page PDF.
 *
 * @param {{name: string, bytes: Uint8Array, type: string}} file - From files.js
 * @returns {Promise<object|null>} readSource() result with the file's name (a picture's name gets ".pdf")
 */
async function readAny(file) {
  if (isImage(file)) {
    const type = file.type || `image/${/\.jpe?g$/i.test(file.name) ? "jpeg" : "png"}`;
    return readSource(await imagePdf(file.bytes, type), `${stem(file.name)}.pdf`);
  }
  return readWithPassword(file.bytes, file.name);
}

/**
 * Command. Open files in new tabs.
 *
 * @param {{name: string, bytes: Uint8Array, type: string, handle?: object|null}[]} files - From files.js
 * @param {((doc: object) => void)|null} [prepare] - Runs on each document before it is shown (so it starts at the view asked for)
 * @returns {Promise<object|undefined>} The last document opened
 */
export async function openFiles(files, prepare = null) {
  let last;
  for (const file of files) {
    const doc = await attempt(`Opening ${file.name}`, async () => {
      const read = await readAny(file);
      if (!read) return null;
      read.warnings.forEach(text => say(text, ERROR_KIND));
      const doc = new PdfDoc(read, read.source.name, isImage(file) ? null : file.handle ?? null);
      prepare?.(doc);
      app.docs.push(doc);
      return doc;
    });
    if (doc) last = doc;
  }
  if (last) {
    app.activeId = last.id;
    app.view = "read";
  }
  return last;
}

/** Command (asks the user). Open: pick files and open them. */
export async function openDialog() {
  openFiles(await pickFiles());
}

/**
 * Command (fetches a file the site ships). Open one of the built-in demo documents.
 *
 * @param {string} id - Demo id (an entry of demos/index.json)
 * @param {((doc: object) => void)|null} [prepare] - See openFiles
 * @returns {Promise<object|undefined>}
 */
export async function openDemo(id, prepare = null) {
  const demo = app.demos.find(d => d.id === id);
  if (!demo) throw new Error(`There is no demo called "${id}".`);
  const existing = app.docs.find(d => d.demo === id);
  if (existing) { app.activeId = existing.id; app.view = "read"; return existing; }
  const response = await fetch(new URL(`demos/${demo.file}`, document.baseURI));
  if (!response.ok) throw new Error(`The demo file ${demo.file} did not load (${response.status}).`);
  const doc = await openFiles([{name: demo.file, bytes: new Uint8Array(await response.arrayBuffer()), type: "application/pdf"}], prepare);
  if (doc) doc.demo = id;
  return doc;
}

/** Command. Load the list of demos the site ships. */
export async function loadDemos() {
  const response = await fetch(new URL("demos/index.json", document.baseURI));
  if (!response.ok) throw new Error(`The demo list did not load (${response.status}).`);
  app.demos = await response.json();
}

/**
 * Command (may ask the user). Close a tab, asking first when it has unsaved changes.
 *
 * @param {string} id - Document id
 */
export async function closeDoc(id) {
  const doc = app.docs.find(d => d.id === id);
  if (!doc) return;
  if (doc.dirty) {
    const choice = await ask("Unsaved changes", `"${doc.name}" has changes that are not saved.`, [{value: "cancel", label: "Keep open"}, {value: "discard", label: "Close without saving"}, {value: "save", label: "Save and close"}]);
    if (choice === null || choice === "cancel") return;
    if (choice === "save" && !(await saveDoc(doc))) return;
  }
  const index = app.docs.indexOf(doc);
  app.docs.splice(index, 1);
  doc.destroy();
  if (app.activeId === id) app.activeId = app.docs[Math.min(index, app.docs.length - 1)]?.id ?? null;
}

/**
 * Command (builds and writes the file). Save a document.
 *
 * @param {object} doc - PdfDoc
 * @param {{as?: boolean, flatten?: boolean}} [options] - as: always ask where to save; flatten: bake form fields into the pages
 * @returns {Promise<boolean>} Whether the file was written
 */
export async function saveDoc(doc, {as = false, flatten = false} = {}) {
  const saved = await attempt("Saving", async () => {
    const {bytes, warnings} = await writePdf(doc.state, doc.sources, {flatten});
    const where = await saveFile(bytes, doc.name, doc.handle, as);
    if (!where) return false;
    doc.markSaved(where.name, where.handle);
    say(warnings.length ? `Saved "${where.name}", but ${warnings.join(" ")}` : `Saved "${where.name}".`, warnings.length ? ERROR_KIND : "info");
    return true;
  });
  return Boolean(saved);
}

/**
 * Command (reads files). Add the pages of files to a document: at its end, or before a page.
 *
 * @param {object} doc - PdfDoc
 * @param {{name: string, bytes: Uint8Array, type: string}[]} files - From files.js
 * @param {number} [at] - Insert before this page index (default: the end)
 * @returns {Promise<number>} Pages added
 */
export async function addFilesToDoc(doc, files, at = doc.state.pages.length) {
  const added = await attempt("Adding pages", async () => {
    const pages = [];
    for (const file of files) {
      const read = await readAny(file);
      if (!read) continue;
      read.warnings.forEach(text => say(text, ERROR_KIND));
      pages.push(...doc.addSource(read));
    }
    if (pages.length) doc.setPages([...doc.state.pages.slice(0, at), ...pages, ...doc.state.pages.slice(at)]);
    return pages.length;
  });
  return added ?? 0;
}

/**
 * Command (asks the user). Pick files and add their pages to a document.
 *
 * @param {object} doc - PdfDoc
 * @param {number} [at] - Insert before this page index (default: the end)
 */
export async function mergeDialog(doc, at) {
  const files = await pickFiles();
  if (files.length) {
    const n = await addFilesToDoc(doc, files, at);
    if (n) say(`Added ${n} page${n === 1 ? "" : "s"}.`);
  }
}

/**
 * Command. Insert a blank page, sized like the page it follows.
 *
 * @param {object} doc - PdfDoc
 * @param {number} at - Insert before this page index
 */
export async function insertBlank(doc, at) {
  await attempt("Adding a blank page", async () => {
    const near = doc.state.pages[Math.max(0, at - 1)];
    const size = near ? doc.sources.get(near.src).sizes[near.index] : null;
    const rotated = near && (near.rotate % 180 !== 0);
    const dims = size ? (rotated ? [size.h, size.w] : [size.w, size.h]) : undefined;
    const pages = doc.addSource(await readSource(await blankPdf(dims), "Blank page.pdf"));
    doc.setPages([...doc.state.pages.slice(0, at), ...pages, ...doc.state.pages.slice(at)]);
  });
}

/**
 * Command (builds files). Save some pages of a document as new files. One file: saved like Save As. Several: one zip.
 *
 * @param {object} doc - PdfDoc
 * @param {{name: string, indices: number[]}[]} parts - The files to make: a name suffix and the page positions each holds
 * @returns {Promise<void>}
 */
export async function savePartsOf(doc, parts) {
  await attempt("Saving pages", async () => {
    const built = [];
    for (const part of parts) {
      const pages = part.indices.map(i => doc.state.pages[i]);
      const {bytes, warnings} = await writePdf({...doc.state, pages}, doc.sources);
      warnings.forEach(text => say(text, ERROR_KIND));
      built.push({name: derivedName(doc.name, part.name), bytes});
    }
    if (built.length === 1) {
      const where = await saveFile(built[0].bytes, built[0].name, null, true);
      if (where) say(`Saved "${where.name}".`);
    } else {
      download(zipBytes(built), derivedName(doc.name, "split", "zip"), "application/zip");
      say(`Saved ${built.length} files in one zip.`);
    }
  });
}

/**
 * Command (builds the file, renders every page). Print a document: the saved PDF is rendered page by page into images in
 * the print sheet, so paper shows exactly what a saved file shows, annotations and filled forms included.
 *
 * @param {object} doc - PdfDoc
 */
export async function printDoc(doc) {
  await attempt("Preparing to print", async () => {
    const {bytes} = await writePdf(doc.state, doc.sources);
    const pdf = await loadPdf(bytes);
    const sheet = document.getElementById("print-sheet");
    sheet.replaceChildren();
    for (let n = 1; n <= pdf.numPages; n++) {
      app.busy = `Preparing to print: page ${n} of ${pdf.numPages}`;
      const page = await pdf.getPage(n);
      const canvas = document.createElement("canvas");
      await renderPage(page, canvas, {scale: PRINT_SCALE, rotate: 0, mode: AnnotationMode.ENABLE}).promise;
      const image = new Image();
      image.src = canvas.toDataURL("image/png");
      await image.decode();
      sheet.append(image);
    }
    await closePdf(pdf);
    window.print();
  });
}
