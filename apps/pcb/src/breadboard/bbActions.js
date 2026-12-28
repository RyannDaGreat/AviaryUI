/**
 * Breadboard edits as undoable commands on the project: every one goes through commit(), so Ctrl+Z takes it back.
 * They read the project through plain copies (cloneJson) because the geometry code is slow on reactive proxies.
 */
import {app, commit, notify} from "../state/store.svelte.js";
import {cloneJson} from "../core/model.js";
import {newId} from "../core/geom.js";
import {makePart, allRefs} from "./bbModel.js";
import {planTurn, planSpan, deleteFrom} from "./bbEdit.js";

/** Query. A plain copy of the breadboard (with the project's `columns`), for geometry code. @example plainBreadboard().parts // [] */
export const plainBreadboard = () => cloneJson(app.project.breadboard);

/** Query. Selected uids that exist on the breadboard (a selection can hold uids from other views). @example selectedHere() // ['b_1'] */
export function selectedHere() {
  const bb = app.project.breadboard, here = new Set([...bb.parts, ...bb.wires].map(item => item.uid));
  return app.selection.filter(uid => here.has(uid));
}

/** Command. Put a new part on the board from a placement made by placeLegs, and select it. */
export function placePart(symbol, placement, extra = {}) {
  commit("Place breadboard part", project => {
    const part = makePart(symbol, {legs: placement.legs, pose: placement.pose}, allRefs(project), extra);
    project.breadboard.parts.push(part);
    app.selection = [part.uid];
  });
}

/** Command. Move a part to a new placement (legs and pose). */
export function movePart(uid, placement) {
  commit("Move breadboard part", project => {
    const part = project.breadboard.parts.find(p => p.uid === uid);
    part.legs = placement.legs;
    part.pose = placement.pose;
  });
}

/** Command. Add a jumper wire between two holes and select it. */
export function addWire(a, b, color) {
  commit("Add jumper wire", project => {
    const wire = {uid: newId("j"), a, b, color};
    project.breadboard.wires.push(wire);
    app.selection = [wire.uid];
  });
}

/** Command. Remove the selected parts and wires. */
export function deleteSelected() {
  const uids = new Set(selectedHere());
  if (!uids.size) return notify("Click a part or a wire first, then press Delete.");
  commit("Delete from breadboard", project => {
    const next = deleteFrom(project.breadboard, uids);
    project.breadboard.parts = next.parts;
    project.breadboard.wires = next.wires;
  });
  app.selection = [];
}

/** Command. Turn the selected part (one part at a time); says in words when it does not fit. */
export function turnSelected() {
  const uid = selectedHere().find(u => app.project.breadboard.parts.some(p => p.uid === u));
  if (!uid) return notify("Click a part first, then press R to turn it.");
  const bb = plainBreadboard(), part = bb.parts.find(p => p.uid === uid);
  const plan = planTurn(bb, part);
  if (!plan.ok) return notify(plan.message);
  movePart(uid, plan.placement);
}

/** Command. Set the leg spacing of a bendable part; says in words when it does not fit. */
export function setSpan(uid, span) {
  const bb = plainBreadboard(), part = bb.parts.find(p => p.uid === uid);
  const plan = planSpan(bb, part, span);
  if (!plan.ok) return notify(plan.message);
  movePart(uid, plan.placement);
}

/**
 * Command. Change the reference or value of a part. A reference must be filled in and not used by another breadboard part (the schematic matches parts by reference).
 * @returns {boolean} whether the change was made
 */
export function setPartField(uid, field, text) {
  const value = text.trim();
  const parts = app.project.breadboard.parts;
  if (field === "ref" && !value) { notify("A part needs a reference such as R1."); return false; }
  if (field === "ref" && parts.some(p => p.uid !== uid && p.ref === value)) { notify(`${value} is already used by another part on the breadboard.`); return false; }
  commit(`Edit ${field}`, project => { project.breadboard.parts.find(p => p.uid === uid)[field] = value; });
  return true;
}

/** Command. Change the colour of a jumper wire. */
export function setWireColor(uid, color) {
  commit("Wire colour", project => { project.breadboard.wires.find(w => w.uid === uid).color = color; });
}
