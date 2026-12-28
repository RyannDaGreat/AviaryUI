/**
 * What the commands do: start and end features and sketches, leave the current mode, constrain, edit the feature tree and the
 * parameters. Everything here reads and writes the stores (`cad`, `ui`) and reaches the two canvases through `views`.
 * commandlist.js registers these as commands; no component keeps a command in its own closure.
 */
import {cad} from "./store.svelte.js";
import {ui} from "./ui.svelte.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {stdPlane, facePlane, lastSolidFeature} from "./scene-data.js";
import {dependents} from "../cad/features.js";
import {newParamName} from "../cad/paramEdit.js";

/** The two canvases, set by App.svelte while they are mounted: the 3D view (always) and the sketch editor (while sketching). */
export const views = {viewport: null, sketchCanvas: null};

const NO_SELECTION = {faces: [], edges: [], bodies: []};
const PICK_FOR = {fillet: "edges", chamfer: "edges", shell: "faces"};  // what a click in the 3D view picks while this feature is open

/** Command. Begins a feature: finishes the open one, adds the new one and turns on the picking it needs. */
export function startFeature(type) {
  ui.pick = null;
  ui.measuring = false;
  if (cad.editing) cad.finishEdit();
  if (type === "sketch") { beginSketch(); return; }
  const joins = cad.doc.features.filter(feature => ["extrude", "revolve"].includes(feature.type) && feature.operation !== "new" && !feature.suppressed);
  cad.addFeature(type, type === "pattern" && joins.length ? {features: [joins.at(-1).id]} : {});
  ui.pick = PICK_FOR[type] ?? null;
}

/** Query. The plane reference of a planar face of the current model: the sketch depends on the feature before it. */
export function faceSketchPlane(face) {
  const insertAt = cad.doc.rollback === null ? cad.doc.features.length : cad.doc.rollback + 1;
  return facePlane(face, lastSolidFeature(cad.doc.features, insertAt));
}

/** Command. A new sketch: on the selected planar face when there is one, else choose a plane first. */
export function beginSketch() {
  const [picked] = ui.modelSelection.faces;
  const face = ui.modelSelection.faces.length === 1 ? cad.result?.bodies.find(body => body.id === picked.bodyId)?.faces[picked.faceId] : null;
  ui.planeTarget = "new";
  if (face?.kind === "plane") { sketchOn(faceSketchPlane(face)); return; }
  cad.mode = "pickPlane";
}

/** Command. Starts a sketch on a plane reference, or moves the sketch being edited onto it. */
export function sketchOn(plane) {
  ui.modelSelection = NO_SELECTION;
  if (ui.planeTarget && ui.planeTarget !== "new") {
    cad.editField(draft => { draft.plane = plane; });
    cad.mode = "sketch";
  } else {
    cad.addFeature("sketch", {plane});
  }
  ui.planeTarget = null;
}

/** Command. A new sketch on a base plane (finishes the open feature first). Names: XY, XZ, YZ. */
export function sketchOnBasePlane(name) {
  if (cad.editing) cad.finishEdit();
  ui.planeTarget = "new";
  sketchOn(stdPlane(name));
}

/** Command. Asks the 3D view to pick a plane for the sketch being edited. */
export function movePlane() {
  ui.planeTarget = cad.editing;
  cad.mode = "pickPlane";
}

/** Command. Leaves plane picking. */
export function cancelPlanePick() {
  const returnToSketch = ui.planeTarget && ui.planeTarget !== "new";
  ui.planeTarget = null;
  cad.mode = returnToSketch ? "sketch" : "part";
}

/** Command. Ends the sketch, keeping it. */
export function finishSketch() {
  ui.sketchStatus = null;
  cad.finishEdit();
}

/** Command. Ends the sketch, discarding this session's changes (a new sketch is removed). */
export function cancelSketch() {
  if (cad.editIsNew) { const id = cad.editing; cad.cancelEdit(); cad.deleteFeatures([id]); }
  else cad.cancelEdit();
}

/** Command. Ends the open feature, keeping it (Done in the inspector). */
export function finishFeature() {
  ui.pick = null;
  cad.finishEdit();
}

/** Command. Ends the open feature, discarding this session's changes (Cancel in the inspector). */
export function cancelFeature() {
  ui.pick = null;
  cad.cancelEdit();
}

/**
 * Query. What Escape would leave in part mode, innermost first: the plane choice, picking, measuring, the open feature, the
 * selection on the model. null when there is nothing to leave.
 *
 * @returns {string|null} Words for the shortcut bar, e.g. "Cancel edit"
 */
export function escapeTarget() {
  if (cad.mode === "pickPlane") return "Cancel plane";
  if (ui.pick) return "Stop picking";
  if (ui.measuring) return "Stop measuring";
  if (cad.editing) return "Cancel edit";
  if (ui.modelSelection.faces.length || ui.modelSelection.edges.length) return "Clear selection";
  return null;
}

/** Command. Escape in part mode: leaves the innermost thing that is open (see escapeTarget). */
export function escapePart() {
  if (cad.mode === "pickPlane") cancelPlanePick();
  else if (ui.pick) ui.pick = null;
  else if (ui.measuring) { ui.measuring = false; views.viewport.clearMeasure(); }
  else if (cad.editing) cad.cancelEdit();
  else if (ui.modelSelection.faces.length || ui.modelSelection.edges.length) ui.modelSelection = NO_SELECTION;
}

/** Command. Turns the measure tool on or off. */
export function toggleMeasure() {
  ui.measuring = !ui.measuring;
}

/** Command. Applies a constraint to the sketch selection and shows why it could not be applied. */
export function constrain(type) {
  const problem = views.sketchCanvas.applyConstraint(type);
  if (problem) cad.notice = problem;
}

/** Command. Deletes a feature after asking, when other features depend on it. */
export async function removeFeature(id) {
  const features = cad.doc.features;
  const using = dependents(features, id).map(dep => features.find(feature => feature.id === dep).name);
  if (using.length) {
    const name = features.find(feature => feature.id === id).name;
    const choice = await ask("Delete feature", `${name} is used by ${using.join(", ")}.\nDelete them too?`, [{value: "cancel", label: "Cancel"}, {value: "delete", label: "Delete all"}]);
    if (choice !== "delete") return;
  }
  cad.deleteFeatures([id]);
}

/** Command. Adds a parameter at the end of the list. */
export function addParameter() {
  cad.change(draft => { draft.params.push({name: newParamName(draft.params), expr: "10"}); }, {rebuild: false});
}

/** Command. Moves the keyboard to the project name field, with its text selected. */
export function focusProjectName() {
  const input = document.querySelector('input[aria-label="Project name"]');
  input.focus();
  input.select();
}
