/**
 * Every user command of the app, so buttons, menus and keyboard shortcuts share one implementation.
 * All functions are Commands: they change the store, the files on the user's computer, or the slicing worker.
 */
import {store} from "../store/store.svelte.js";
import {saveFile, openFiles, extensionOf, stem, hasFilePickers} from "./files.js";
import {loadModelFile} from "../formats/load.js";
import {meshReport} from "../formats/mesh.js";
import {buildProject, readProject, PROJECT_EXTENSION} from "./project.js";
import {runJob, cancelJob} from "./sliceClient.js";
import {arrangeModels, bakeTriangles, dropToBed, faceNormal, layFlatQuaternion, makeModel, mirror, moveTo, rotateBy, worldBounds} from "./placement.js";
import {exportProfile} from "./profiles.js";
import {promptText} from "./prompt.svelte.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {writeStl} from "../formats/stl.js";

export const MODEL_EXTENSIONS = [".stl", ".obj", ".3mf"];
export const GCODE_EXTENSIONS = [".gcode", ".gco", ".g", ".nc"];
const ARRANGE_GAP_MM = 6;  // clear space between arranged models: room for skirt, brim and a nozzle's travel
const DEG = Math.PI / 180;
const FULL_PRINT_HEAD = Number.MAX_SAFE_INTEGER;  // a playhead past the last segment shows the whole print

/** Command. Reports an error in the status bar (and the console) instead of hiding it. */
export function fail(error, context) {
  console.error(context, error);
  store.notify(`${context}: ${error.message}`, "error");
}

// ---------------------------------------------------------------- models
/** Command. Adds parsed models to the plate: centred on the bed, then arranged when there are several. */
export function placeLoaded(loaded) {
  const {bedX, bedY} = store.values;
  const added = loaded.map(({name, triangles}) => makeModel(name, triangles, bedX / 2, bedY / 2));
  const tooBig = added.filter(model => worldBounds(model).max.some((hi, axis) => hi - worldBounds(model).min[axis] > [bedX, bedY, store.values.maxZ][axis]));
  store.addModels(added);
  if (store.models.length > 1) arrangeAll(false);
  for (const model of added) {
    const report = meshReport(model.tri);
    const problems = report.openEdges + report.nonManifoldEdges + report.inconsistentEdges;
    if (problems) store.notify(`${model.name}: the mesh has ${problems} open or inconsistent edges; the slicer repairs what it can`, "info");
  }
  if (tooBig.length) store.notify(`${tooBig.map(m => m.name).join(", ")} is larger than the build volume`, "error");
}

/** Command. Reads dropped or picked files: models, projects, G-code, profiles. */
export async function addFiles(files) {
  const models = [];
  for (const file of files) {
    const extension = extensionOf(file.name);
    try {
      if (MODEL_EXTENSIONS.includes(extension)) {
        const loaded = loadModelFile(file.name, await file.arrayBuffer());
        models.push(...loaded.map(entry => ({...entry, name: loaded.length > 1 ? entry.name : stem(file.name)})));
      } else if (extension === PROJECT_EXTENSION) await openProjectFile(file);
      else if (GCODE_EXTENSIONS.includes(extension)) await openGcodeFile(file);
      else if (extension === ".json") store.notify(`Imported profile "${store.importProfileText(await file.text()).name}"`);
      else throw new Error(`Unknown file type ${extension || "(none)"}. Use STL, OBJ, 3MF, ${PROJECT_EXTENSION}, G-code or a profile .json.`);
    } catch (error) {
      fail(error, `Could not open ${file.name}`);
    }
  }
  if (models.length) placeLoaded(models);
}

/** Command. Asks for model files and adds them. */
export async function openModelDialog() { await addFiles(await openFiles(MODEL_EXTENSIONS)); }

/** Command. Applies `change` to the selected model (one undo step; `key` merges bursts of the same edit). */
export function editSelected(change, key = null) {
  if (store.selected === null) return;
  store.editModel(store.selected, change, key);
}

export const dropSelected = () => editSelected(dropToBed);
export const centreSelected = () => editSelected(model => moveTo(model, store.values.bedX / 2, store.values.bedY / 2));
export const mirrorSelected = axis => editSelected(model => dropToBed(mirror(model, axis)));
export const resetSelected = () => editSelected(model => dropToBed({...model, quat: [0, 0, 0, 1], scale: [1, 1, 1]}));
export const rotateSelectedBy = (axis, degrees) => editSelected(model => {
  const half = degrees * DEG / 2, q = [0, 0, 0, Math.cos(half)];
  q[axis] = Math.sin(half);
  return rotateBy(model, q);
});

/** Command. Lays the face under the pointer flat on the bed (the pick comes from the viewport). */
export function layFlatOnFace(id, faceIndex) {
  store.editModel(id, model => rotateBy(model, layFlatQuaternion(faceNormal(model, faceIndex))));
  store.layFlatMode = false;
}

/** Command. Arranges every model on the plate. */
export function arrangeAll(record = true) {
  const {bedX, bedY} = store.values;
  const {models, overflow} = arrangeModels(store.models, bedX, bedY, ARRANGE_GAP_MM);
  if (record) store.checkpoint();
  store.setModels(models);
  if (overflow) store.notify(`${overflow} model${overflow > 1 ? "s do" : " does"} not fit on the plate`, "error");
}

// ---------------------------------------------------------------- projects
/** Command. Replaces the session with a project file. */
export async function openProjectFile(file) {
  const project = readProject(await file.arrayBuffer());
  store.checkpoint();
  store.userProfiles = [...store.userProfiles.filter(p => !project.userProfiles.some(q => q.id === p.id)), ...project.userProfiles.map(p => ({...p, builtin: false}))];
  Object.assign(store.values, project.values);
  Object.assign(store.active, project.active);
  store.setModels(project.models, null);
  store.setSlice({status: "idle", gcode: null, parsed: null, warnings: []});
  store.persist();
  store.notify(`Opened ${file.name}`);
}

/** Command. Asks for a project file and opens it. */
export async function openProjectDialog() {
  const [file] = await openFiles([PROJECT_EXTENSION], false);
  if (file) await addFiles([file]);
}

/** Command. Saves the session as a project file. */
export async function saveProject() {
  const bytes = buildProject({models: store.models, values: {...store.values}, active: {...store.active}, userProfiles: store.userProfiles});
  const name = `${store.models[0] ? stem(store.models[0].name) : "plate"}${PROJECT_EXTENSION}`;
  if (await saveFile(name, bytes, "application/zip")) store.notify(`Saved ${name}`);
}

/** Command. Saves the selected model (as placed) or, with none selected, all models, as a binary STL. */
export async function exportStl() {
  const chosen = store.selectedModel ? [store.selectedModel] : store.models;
  if (!chosen.length) { store.notify("Nothing to export", "error"); return; }
  const triangles = chosen.map(bakeTriangles), total = triangles.reduce((sum, t) => sum + t.length, 0), all = new Float32Array(total);
  let at = 0;
  for (const t of triangles) { all.set(t, at); at += t.length; }
  const name = `${stem(chosen[0].name)}.stl`;
  if (await saveFile(name, writeStl(all), "model/stl")) store.notify(`Saved ${name}`);
}

/** Command. Starts a new empty plate after asking when there is work to lose. */
export async function newPlate() {
  if (store.models.length && await ask("New plate", "Remove all models from the plate? You can undo this.", [{value: "cancel", label: "Cancel"}, {value: "ok", label: "Remove"}]) !== "ok") return;
  store.clearModels();
  store.setSlice({status: "idle", gcode: null, parsed: null, warnings: []});
}

// ---------------------------------------------------------------- slicing
/** Command. Slices the plate in the worker; the result goes to store.slice and the preview. */
export async function startSlice() {
  if (store.slice.status === "running") return;
  if (!store.models.length) { store.notify("Add a model first (Open model, drop a file, or pick a demo)", "error"); return; }
  const revision = store.revision, name = stem(store.models[0].name);
  store.setSlice({status: "running", progress: 0, stage: "Starting", error: null, name});
  let pending = null;
  const onProgress = (fraction, stage) => {  // the worker reports per layer: update the UI once per frame
    if (pending) { pending = {fraction, stage}; return; }
    pending = {fraction, stage};
    requestAnimationFrame(() => { const {fraction: f, stage: s} = pending; pending = null; if (store.slice.status === "running") store.setSlice({progress: f, stage: s}); });
  };
  try {
    const result = await runJob({type: "slice", objects: store.slicerObjects(), settings: {...store.values}}, onProgress);
    store.setSlice({status: "done", progress: 1, stage: "Done", gcode: result.gcode, parsed: result.parsed, warnings: result.warnings, error: null, revision, foreign: false});
    store.preview.head = FULL_PRINT_HEAD;
    store.preview.playing = false;
  } catch (error) {
    if (error.cancelled) { store.setSlice({status: "idle", progress: 0, stage: ""}); store.notify("Slicing cancelled"); return; }
    store.setSlice({status: "error", error: error.message});
    fail(error, "Slicing failed");
  }
}

/** Command. Stops the slicing job. */
export function stopSlice() { cancelJob(); }

/** Command. Saves the G-code. */
export async function exportGcode() {
  const {gcode, name} = store.slice;
  if (!gcode) { store.notify("Slice first", "error"); return; }
  if (store.stale) { store.notify("The plate changed since the last slice. Slice again, then export", "error"); return; }  // the Export button is off in this state; the shortcut and the menu must agree
  if (await saveFile(`${name}.gcode`, gcode, "text/plain")) store.notify(`Saved ${name}.gcode`);
}

/** Command. Previews a G-code file (from any slicer). */
export async function openGcodeFile(file) {
  const text = await file.text();
  store.setSlice({status: "running", progress: 0.5, stage: "Reading G-code"});
  try {
    const result = await runJob({type: "parse", text});
    store.setSlice({status: "done", progress: 1, stage: "Done", gcode: text, parsed: result.parsed, warnings: [], error: null, revision: store.revision, foreign: true, name: stem(file.name)});
    store.preview.head = FULL_PRINT_HEAD;
    store.view = "preview";
  } catch (error) {
    store.setSlice({status: "error", error: error.message});
    throw error;
  }
}

/** Command. Asks for a G-code file and previews it. */
export async function openGcodeDialog() {
  const [file] = await openFiles(GCODE_EXTENSIONS, false);
  if (file) await addFiles([file]);
}

// ---------------------------------------------------------------- profiles
/** Command. Saves the active profile of a kind: overwrite a user profile, or ask for a name for a built-in one. */
export async function saveProfileAction(kind, asNew = false) {
  const current = store.activeProfile(kind);
  if (!asNew && !current.builtin) { store.saveProfile(kind); store.notify(`Saved profile "${current.name}"`); return; }
  const name = await promptText("Save profile", "Name", asNew || current.builtin ? `${current.name} copy` : current.name);
  if (name) { store.saveProfile(kind, name); store.notify(`Saved profile "${name}"`); }
}

/** Command. Deletes the active user profile after asking. */
export async function deleteProfileAction(kind) {
  const current = store.activeProfile(kind);
  if (await ask("Delete profile", `Delete "${current.name}"?`, [{value: "cancel", label: "Cancel"}, {value: "ok", label: "Delete"}]) === "ok") store.deleteProfile(kind);
}

/** Command. Saves the active profile as a file. */
export async function exportProfileAction(kind) {
  const profile = {...store.activeProfile(kind), values: Object.fromEntries(Object.keys(store.activeProfile(kind).values).map(key => [key, store.values[key]]))};
  await saveFile(`${profile.name.replace(/[^\w.-]+/g, "_")}.${kind}.json`, exportProfile(profile), "application/json");
}

/** Command. Asks for a profile file and imports it. */
export async function importProfileAction() {
  const [file] = await openFiles([".json"], false);
  if (!file) return;
  try { store.notify(`Imported profile "${store.importProfileText(await file.text()).name}"`); } catch (error) { fail(error, `Could not import ${file.name}`); }
}

export {hasFilePickers};
