/**
 * Built-in demo models of Penguin CAD. Each demo is {id, name, blurb, doc} with doc a plain-JSON CadDoc (model.js)
 * built at module load by the helpers in builders.js. Open one with cloneDemo(id) so edits never touch the original.
 */
import {bracket} from "./bracket.js";
import {gear} from "./gear.js";
import {enclosure} from "./enclosure.js";
import {chess} from "./chess.js";
import {flange} from "./flange.js";
import {lab} from "./lab.js";

/** The demo list, in the order the UI shows it. */
export const DEMOS = [bracket, gear, enclosure, chess, flange, lab];

/**
 * Pure function. A deep copy of a demo's document (safe to edit and to hand to the kernel).
 *
 * @param {string} id - A demo id from DEMOS
 * @returns {import("../model.js").CadDoc}
 *
 * @example cloneDemo("bracket").format // "penguin-cad"
 * @example cloneDemo("bracket") === cloneDemo("bracket") // false
 */
export function cloneDemo(id) {
  const demo = DEMOS.find(candidate => candidate.id === id);
  if (!demo) throw new Error(`Unknown demo "${id}" (known: ${DEMOS.map(d => d.id).join(", ")})`);
  return structuredClone(demo.doc);
}
