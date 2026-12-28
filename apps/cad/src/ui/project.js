/**
 * Project commands: new, open, save, demos and every export. They read and write the app store (`cad`) and the files
 * on the user's computer (cad/io/files.js). A failure is shown in the status bar (cad.notice) and then thrown.
 */
import {cad} from "./store.svelte.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {emptyDoc} from "../cad/model.js";
import {openFile, saveFile} from "../cad/io/files.js";
import {bodiesToObj, bodiesToStl, sketchToDxf, sketchToSvg} from "../cad/io/exports.js";
import {cloneDemo} from "../cad/demos/index.js";

export const PROJECT_EXTENSION = ".pcad";
const PROJECT_TYPES = {description: "Penguin CAD project", accept: {"application/json": [PROJECT_EXTENSION, ".json"]}};
const JSON_INDENT = 1;  // project files stay readable and diff well, without the size of a wide indent

/** Export formats: file extension, MIME type and the picker description. */
const EXPORT_TYPES = {
  stl: {extension: ".stl", mime: "model/stl", description: "STL mesh"},
  obj: {extension: ".obj", mime: "model/obj", description: "OBJ mesh"},
  step: {extension: ".step", mime: "application/step", description: "STEP solid"},
  svg: {extension: ".svg", mime: "image/svg+xml", description: "SVG drawing"},
  dxf: {extension: ".dxf", mime: "application/dxf", description: "DXF drawing"},
  png: {extension: ".png", mime: "image/png", description: "PNG image"},
};

/**
 * Pure function. A file name for a document name and an extension: letters, digits, dashes and underscores only.
 *
 * @param {string} name
 * @param {string} extension - with the dot
 * @returns {string}
 *
 * @example fileNameFor("Mounting bracket", ".stl") // "Mounting-bracket.stl"
 * @example fileNameFor("   ", ".pcad") // "part.pcad"
 */
export function fileNameFor(name, extension) {
  const stem = name.trim().replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  return (stem || "part") + extension;
}

/**
 * Command. Runs a project action, showing a failure in the status bar before rethrowing it.
 *
 * @param {() => Promise<any>} action
 * @returns {Promise<any>}
 */
async function reported(action) {
  try {
    return await action();
  } catch (error) {
    cad.notice = error.message;
    throw error;
  }
}

/**
 * Command (asks the user). Whether it is fine to replace the open document: true when it has no unsaved changes or the
 * user agreed to discard them.
 *
 * @returns {Promise<boolean>}
 */
async function confirmDiscard() {
  if (!cad.dirty) return true;
  const choice = await ask("Unsaved changes", `${cad.doc.name} has changes that are not saved.`, [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Discard changes"}]);
  return choice === "discard";
}

/** Command. Starts an empty project (after asking when there are unsaved changes). */
export async function newProject() {
  if (await confirmDiscard()) cad.load(emptyDoc());
}

/** Command. Opens a demo by id (after asking when there are unsaved changes). */
export async function openDemo(id) {
  if (await confirmDiscard()) cad.load(cloneDemo(id), {fileName: null});
}

/** Command. Opens a project file chosen by the user. */
export function openProject() {
  return reported(async () => {
    if (!(await confirmDiscard())) return;
    const file = await openFile(PROJECT_TYPES);
    if (!file) return;
    cad.load(JSON.parse(file.text), {fileName: file.name, handle: file.handle});
  });
}

/**
 * Command. Saves the project: to its file when it has one, else (or when asked) to a file the user names.
 *
 * @param {boolean} [saveAs]
 */
export function saveProject(saveAs = false) {
  return reported(async () => {
    const blob = new Blob([JSON.stringify(cad.doc, null, JSON_INDENT)], {type: "application/json"});
    const saved = await saveFile({
      suggestedName: cad.fileName ?? fileNameFor(cad.doc.name, PROJECT_EXTENSION), blob, ...PROJECT_TYPES,
      handle: saveAs ? null : cad.fileHandle,
    });
    if (!saved) return;
    cad.fileName = saved.name;
    cad.fileHandle = saved.handle;
    cad.dirty = false;
  });
}

/**
 * Command. Saves a blob as an export (never changes the project's own file).
 *
 * @param {string} format - a key of EXPORT_TYPES
 * @param {Blob} blob
 */
async function saveExport(format, blob) {
  const {extension, mime, description} = EXPORT_TYPES[format];
  await saveFile({suggestedName: fileNameFor(cad.doc.name, extension), blob, description, accept: {[mime]: [extension]}});
}

/**
 * Command. Exports the model: STL and STEP come from the kernel (exact solids), OBJ from the displayed meshes.
 *
 * @param {"stl"|"obj"|"step"} format
 */
export function exportModel(format) {
  return reported(async () => {
    if (!cad.result?.bodies.length) throw new Error("There is nothing to export yet: build a body first");
    const bodies = cad.result.bodies.filter(body => !cad.doc.bodies?.[body.id]?.hidden);
    if (format === "obj") return saveExport("obj", new Blob([bodiesToObj(bodies)], {type: EXPORT_TYPES.obj.mime}));
    if (format === "stl" && cad.kernelState !== "ready") return saveExport("stl", new Blob([bodiesToStl(bodies)], {type: EXPORT_TYPES.stl.mime}));
    return saveExport(format, await cad.exportModel(format, bodies.map(body => body.id)));
  });
}

/**
 * Pure function. The sketch a sketch export uses: the one being edited, else the selected one, else the newest.
 *
 * @param {Object[]} sketches - kernel result sketches
 * @param {string|null} editingId
 * @param {string|null} selectedId
 * @returns {Object|null}
 *
 * @example exportableSketch([{featureId: "f1", entities: []}, {featureId: "f3", entities: []}], null, "f1").featureId // "f1"
 * @example exportableSketch([{featureId: "f1", entities: []}], null, null).featureId // "f1"
 */
export function exportableSketch(sketches, editingId, selectedId) {
  const drawn = sketches.filter(sketch => sketch.entities && !sketch.profileOnly);
  return drawn.find(sketch => sketch.featureId === editingId) ?? drawn.find(sketch => sketch.featureId === selectedId) ?? drawn.at(-1) ?? null;
}

/**
 * Command. Exports a sketch as SVG or DXF.
 *
 * @param {"svg"|"dxf"} format
 */
export function exportSketch(format) {
  return reported(async () => {
    const sketch = exportableSketch(cad.result?.sketches ?? [], cad.editing, cad.selected);
    if (!sketch) throw new Error("There is no sketch to export yet");
    const text = format === "svg" ? sketchToSvg(sketch) : sketchToDxf(sketch);
    await saveExport(format, new Blob([text], {type: EXPORT_TYPES[format].mime}));
  });
}

/**
 * Command. Saves the 3D view as a PNG image.
 *
 * @param {() => string} screenshot - the viewport's screenshot method (a PNG data URL)
 */
export function exportImage(screenshot) {
  return reported(async () => {
    const response = await fetch(screenshot());
    await saveExport("png", await response.blob());
  });
}
