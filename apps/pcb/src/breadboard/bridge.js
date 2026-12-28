/**
 * The seam between the app and the breadboard module: turning a breadboard into schematic connections and back.
 * Both directions are one undoable step (commit) and return a plain-words summary. They throw plain-words Errors when there is nothing to do.
 */
import {app, commit} from "../state/store.svelte.js";
import {cloneJson} from "../core/model.js";
import {schematicFromBreadboard, layoutBreadboardFromSchematic, analyzeBreadboard, isSupported, unsupportedReason} from "./bbModel.js";
import {joinWords} from "./bbDescribe.js";

/** Pure function. "3 parts", "1 part". @example count(1, 'part') // '1 part' */
const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Command. Make the schematic from the breadboard wiring: every part and every net, with the part positions of the old schematic kept where the same part is still there.
 * Replaces the schematic's parts, wires, labels and power symbols (one undo step brings the old sheet back).
 * @returns {Promise<string>} plain summary, including any short-circuit warning
 * @throws {Error} the breadboard is empty, or a part on it has no schematic symbol
 */
export async function makeSchematicFromBreadboard() {
  const breadboard = cloneJson(app.project.breadboard);
  if (!breadboard.parts.length) throw new Error("The breadboard is empty. Place some parts and wire them up first, then build the schematic.");
  const unknown = breadboard.parts.filter(p => !isSupported(p.symbol));
  if (unknown.length) throw new Error(`These breadboard parts cannot be drawn: ${unknown.map(p => `${p.ref}: ${unsupportedReason(p.symbol)}`).join(" ")}`);
  const existing = cloneJson(app.project.schematic);
  const sheet = schematicFromBreadboard(breadboard, existing);
  const analysis = analyzeBreadboard(breadboard);
  const dropped = existing.parts.filter(p => !breadboard.parts.some(b => b.ref === p.ref && b.symbol === p.symbol)).map(p => p.ref);
  commit("Build schematic from breadboard", project => { project.schematic = sheet; });
  const sentences = [`Schematic built from the breadboard: ${count(sheet.parts.length, "part")} and ${count(analysis.nets.length, "net")}.`];
  if (dropped.length) sentences.push(`${joinWords(dropped)} ${dropped.length === 1 ? "was" : "were"} only in the old schematic and ${dropped.length === 1 ? "is" : "are"} not on the breadboard, so ${dropped.length === 1 ? "it was" : "they were"} removed (Undo brings ${dropped.length === 1 ? "it" : "them"} back).`);
  sentences.push(...analysis.warnings);
  return sentences.join(" ");
}

/**
 * Command. Lay out the breadboard from the schematic: parts go on the board, wires and rails join the nets. Replaces what is on the breadboard now (one undo step brings it back).
 * Parts the schematic has without a number ("R?") are numbered in the schematic.
 * @returns {string} plain summary, naming the parts that cannot go on a breadboard
 * @throws {Error} the schematic is empty, or nothing in it fits on a breadboard
 */
export function layoutBreadboard() {
  const schematic = cloneJson(app.project.schematic);
  if (!schematic.parts.length) throw new Error("The schematic is empty. Draw or open a circuit in the Schematic view first, then lay it out on the breadboard.");
  const result = layoutBreadboardFromSchematic(schematic);
  if (!result.parts.length) throw new Error(`Nothing in the schematic can go on a breadboard. ${result.skipped.join(" ")}`);
  commit("Lay out breadboard from schematic", project => {
    project.breadboard = {parts: result.parts, wires: result.wires, columns: result.columns};
    for (const part of project.schematic.parts) if (result.refs.has(part.uid)) part.ref = result.refs.get(part.uid);
  });
  app.selection = [];
  const sentences = [`Breadboard laid out from the schematic: ${count(result.parts.length, "part")} and ${count(result.wires.length, "jumper wire")} on ${result.columns} columns.`];
  if (result.refs.size) sentences.push(`${count(result.refs.size, "part")} in the schematic had no number and got one.`);
  if (result.skipped.length) sentences.push(`Left off: ${result.skipped.join(" ")}`);
  return sentences.join(" ");
}
