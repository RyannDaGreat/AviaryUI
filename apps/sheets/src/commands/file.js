/**
 * Files: new, open, save, export, and the built-in demos. Saving and opening use the File System Access API where the browser
 * has it and a download and a file picker where it does not (files.js), so it works on plain http and in every browser.
 */
import {ask} from "../aviary/javascript/ask.svelte.js";
import {saveFile, openFile, loadAnyFile, docToJson, exportXlsxBytes, sheetToCsv, OPEN_EXTENSIONS, baseName} from "../lib/files.js";
import {emptyDoc} from "../lib/doc.js";
import {DEMOS} from "../demos/index.js";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Command (async). Ask what to do with unsaved changes; returns whether to go on (true when there are none). */
async function confirmDiscard(app, action) {
  if (!app.wb.dirty) return true;
  const choice = await ask("Unsaved changes", `Your changes to "${app.wb.title}" are not saved. ${action}?`, [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Discard changes"}]);
  return choice === "discard";
}

/** Command. Replace the open workbook by a document. */
export function loadDoc(app, doc, name = "") {
  app.wb.load(doc);
  app.afterLoad(name);
}

/** Command (async). A new empty workbook. */
export async function newWorkbook(app) {
  if (!(await confirmDiscard(app, "Start a new workbook anyway"))) return;
  app.fileHandle = null;
  loadDoc(app, emptyDoc());
}

/** Command (async). Open a file from the computer: .psheet, .xlsx, .csv, .tsv, .xls, .ods. */
export async function openWorkbook(app) {
  const file = await openFile({accept: OPEN_EXTENSIONS, description: "Spreadsheets"});
  if (!file) return;
  await openFileData(app, file);
}

/** Command (async). Open file contents the user picked or dropped. */
export async function openFileData(app, file) {
  if (!(await confirmDiscard(app, `Open "${file.name}" anyway`))) return;
  app.busy = `Opening ${file.name}`;
  try {
    const doc = await loadAnyFile(file);
    app.fileHandle = file.name.toLowerCase().endsWith(".psheet") ? file.handle ?? null : null;
    loadDoc(app, doc, file.name);
    app.notify(`Opened ${file.name}`);
  } finally { app.busy = ""; }
}

/** Command (async). Save as .psheet: to the same file again, or (as, or the first time) to a place the user picks. */
export async function saveWorkbook(app, as) {
  const {wb} = app;
  const json = docToJson(wb.toDoc());
  const saved = await saveFile({data: json, name: `${wb.title || "Untitled"}.psheet`, mime: "application/json", extension: ".psheet", description: "Penguin Sheets workbook", handle: as ? undefined : app.fileHandle ?? undefined});
  if (!saved) return;
  app.fileHandle = saved.handle ?? null;
  app.fileName = saved.name;
  wb.title = baseName(saved.name);
  wb.dirty = false;
  app.notify(`Saved ${saved.name}`);
}

/** Command (async). Export every sheet as an .xlsx workbook; says what the format could not hold. */
export async function exportXlsx(app) {
  const {data, dropped} = await exportXlsxBytes(app.wb);
  const saved = await saveFile({data, name: `${app.wb.title || "Untitled"}.xlsx`, mime: XLSX_MIME, extension: ".xlsx", description: "XLSX workbook"});
  if (saved) app.notify(dropped.length ? `Exported ${saved.name}; left out: ${dropped.join(", ")}` : `Exported ${saved.name}`);
}

/** Command (async). Export the open sheet as CSV (what its cells show). */
export async function exportCsv(app) {
  const text = sheetToCsv(app.wb, app.sheet);
  const saved = await saveFile({data: text, name: `${app.sheet.name}.csv`, mime: "text/csv", extension: ".csv", description: "CSV text"});
  if (saved) app.notify(`Exported ${saved.name}`);
}

/** Command (async). Open a built-in demo workbook. */
export async function openDemo(app, id) {
  const demo = DEMOS.find(d => d.id === id);
  if (!demo) throw new Error(`No demo "${id}"`);
  if (!(await confirmDiscard(app, `Open the ${demo.name} demo anyway`))) return;
  app.busy = `Building ${demo.name}`;
  await new Promise(resolve => setTimeout(resolve));  // let the "building" message paint before the work starts
  try {
    app.fileHandle = null;
    loadDoc(app, demo.build(), "");
  } finally { app.busy = ""; }
}
