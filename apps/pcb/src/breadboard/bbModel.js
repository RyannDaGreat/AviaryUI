/**
 * The breadboard model: one entry point for everything that is pure (no three.js, no Svelte, no store), importable in plain node.
 * Geometry and strips live in bbGeometry.js, the parts catalogue in bbCatalogue.js, nets in bbNets.js, schematic making in bbSchematic.js,
 * the automatic layout in bbLayout.js. This file adds the new-part helpers and the comparison with the schematic.
 */
import {symbolById} from "../core/symbols.js";
import {buildNetlist} from "../core/netlist.js";
import {newId} from "../core/geom.js";
import {isSupported, unsupportedReason} from "./bbCatalogue.js";
import {analyzeBreadboard} from "./bbNets.js";

export * from "./bbGeometry.js";
export * from "./bbCatalogue.js";
export * from "./bbNets.js";
export {schematicFromBreadboard, pinPartition, gridPlaces, pinStub} from "./bbSchematic.js";
export {layoutBreadboardFromSchematic, railAssignment} from "./bbLayout.js";

const MAX_LISTED_PINS = 5;  // a plain-words difference names this many pins, then "and N more", so one note stays one line
export const WIRE_COLOURS = Object.freeze(["red", "black", "yellow", "green", "blue", "orange", "white", "purple"]);

/**
 * Pure function. The next free reference for a prefix: R1, R2 ... skipping the ones in use.
 * @param {string} prefix "R"
 * @param {Iterable<string>} used references in use
 * @example nextRef('R', ['R1', 'R3']) // 'R2'
 * @example nextRef('D', []) // 'D1'
 */
export function nextRef(prefix, used) {
  const taken = new Set(used);
  let n = 1;
  while (taken.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/**
 * Pure function. A breadboard part record from a placement made by placeLegs.
 * @param {string} symbolId
 * @param {{legs: object[], pose: object}} placement
 * @param {Iterable<string>} usedRefs references already in use (breadboard and schematic)
 * @param {{value?: string, ref?: string, footprint?: string}} [extra]
 * @returns {{uid: string, symbol: string, ref: string, value: string, footprint: string, legs: object[], pose: object}}
 * @example makePart('R', {legs: [{pin: '1', hole: 'c5'}, {pin: '2', hole: 'c9'}], pose: {gx: 5, gz: 5, rot: 0, span: 4}}, ['R1']).ref // 'R2'
 * @example makePart('LED', {legs: [], pose: {}}, []).value // 'LED'
 */
export function makePart(symbolId, placement, usedRefs, extra = {}) {
  const symbol = symbolById(symbolId);
  return {uid: newId("b"), symbol: symbolId, ref: extra.ref ?? nextRef(symbol.ref, usedRefs), value: extra.value ?? symbol.value, footprint: extra.footprint ?? symbol.footprint, legs: placement.legs, pose: placement.pose};
}

/** Pure function. Reference of every part in a project, breadboard and schematic, for picking a new one. @example allRefs({breadboard: {parts: [{ref: 'R1'}]}, schematic: {parts: [{ref: 'C1'}]}}) // ['R1', 'C1'] */
export const allRefs = project => [...project.breadboard.parts, ...project.schematic.parts].map(p => p.ref);

/** Pure function. Pin names in a sentence: "R1 pin 2, C1 pin 1 and U1 pin 3". @example listPins(['R1.2', 'C1.1']) // 'R1 pin 2 and C1 pin 1' */
export function listPins(keys) {
  const named = keys.map(k => { const i = k.lastIndexOf("."); return `${k.slice(0, i)} pin ${k.slice(i + 1)}`; });
  if (named.length > MAX_LISTED_PINS) return `${named.slice(0, MAX_LISTED_PINS).join(", ")} and ${named.length - MAX_LISTED_PINS} more`;
  return named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named.at(-1)}` : named[0];
}

/** Pure function. Groups of pin keys that are joined, from a netlist-like list, only for the references in `keep`. @example pinGroups([{pins: [{ref: 'R1', num: '1'}]}], new Set(['R1'])) // [['R1.1']] */
export function pinGroups(nets, keep) {
  return nets.map(n => n.pins.filter(p => keep.has(p.ref)).map(p => `${p.ref}.${p.num}`)).filter(g => g.length);
}

/**
 * Pure function. Compare the wiring of two pin groupings and say the differences in plain words.
 * @param {string[][]} left groups of pin keys on one side
 * @param {string[][]} right groups on the other side
 * @param {string} leftName "the schematic"
 * @param {string} rightName "the breadboard"
 * @returns {string[]}
 * @example groupDifferences([['R1.1', 'C1.1']], [['R1.1'], ['C1.1']], 'the schematic', 'the breadboard') // ['In the schematic R1 pin 1 and C1 pin 1 are joined, but on the breadboard they are not.']
 * @example groupDifferences([['R1.1', 'C1.1']], [['R1.1', 'C1.1']], 'a', 'b') // []
 */
export function groupDifferences(left, right, leftName, rightName) {
  const idOf = groups => { const m = new Map(); groups.forEach((g, i) => g.forEach(k => m.set(k, i))); return m; };
  const [l, r] = [idOf(left), idOf(right)];
  const notes = [];
  const side = (groups, other, joinedIn, apart) => { for (const g of groups) if (g.length > 1 && new Set(g.map(k => other.get(k))).size > 1) notes.push(`${joinedIn} ${listPins(g)} are joined, but ${apart} they are not.`); };
  side(left, r, `In ${leftName}`, `on ${rightName}`);
  side(right, l, `On ${rightName}`, `in ${leftName}`);
  return notes;
}

/**
 * Pure function. Does the breadboard still say the same circuit as the schematic? Compares parts (by reference, symbol and value) and which pins are joined.
 * Parts that have no breadboard version are left out of the comparison and listed in `skipped`.
 *
 * @param {{schematic: object, breadboard: object}} project
 * @returns {{inSync: boolean, empty: boolean, notes: string[], skipped: string[]}}
 *   notes: one plain sentence per difference. empty: both sides have no parts.
 * @example breadboardStatus({schematic: {parts: [], wires: [], labels: [], powers: [], noconnects: []}, breadboard: {parts: [], wires: []}}) // {inSync: true, empty: true, notes: [], skipped: []}
 */
export function breadboardStatus(project) {
  const sch = project.schematic, bb = project.breadboard;
  if (!sch.parts.length && !bb.parts.length) return {inSync: true, empty: true, notes: [], skipped: []};
  const skipped = sch.parts.filter(p => !isSupported(p.symbol)).map(p => `${p.ref}: ${unsupportedReason(p.symbol)}`);
  const schParts = new Map(sch.parts.filter(p => isSupported(p.symbol)).map(p => [p.ref, p]));
  const bbParts = new Map(bb.parts.map(p => [p.ref, p]));
  const notes = [];
  const common = new Set();
  const nameOf = p => symbolById(p.symbol).name.toLowerCase();
  const sameValue = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
  for (const [ref, p] of schParts) {
    const q = bbParts.get(ref);
    if (!q) notes.push(`${ref} (${nameOf(p)}) is in the schematic but not on the breadboard.`);
    else if (q.symbol !== p.symbol) notes.push(`${ref} is a ${nameOf(p)} in the schematic but a ${nameOf(q)} on the breadboard.`);
    else { common.add(ref); if (!sameValue(p.value, q.value)) notes.push(`${ref} is ${p.value} in the schematic but ${q.value} on the breadboard.`); }
  }
  for (const [ref, q] of bbParts) if (!schParts.has(ref)) notes.push(`${ref} (${nameOf(q)}) is on the breadboard but not in the schematic.`);
  const left = pinGroups(buildNetlist(sch).nets, common), right = pinGroups(analyzeBreadboard(bb).nets, common);
  notes.push(...groupDifferences(left, right, "the schematic", "the breadboard"));
  return {inSync: notes.length === 0, empty: false, notes, skipped};
}

