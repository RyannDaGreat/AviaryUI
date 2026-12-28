/**
 * Whole-project actions: save, open, netlist files, demos, update PCB from schematic, annotate.
 */
import {app, commit, loadProject, notify, boardCopy} from "./store.svelte.js";
import {saveFile, openFile} from "../lib/files.js";
import {buildNetlist, annotate, exportNetlistText, parseNetlistText} from "../core/netlist.js";
import {updateFromSchematic} from "../core/board.js";
import {cloneJson, newProject} from "../core/model.js";
import {symbolById} from "../core/symbols.js";
import {footprintById} from "../core/footprints.js";
import {newId, round} from "../core/geom.js";
import {DEMOS} from "../demos/index.js";

const FILE_TYPE = "application/json";
const PROJECT_SUFFIX = ".circuit.json";

/** Pure function. A safe file stem from a project name. @example fileStem('My board #1') // 'My-board-1' */
export const fileStem = name => (name || "circuit").trim().replace(/[^A-Za-z0-9_.-]+/g, "-").replace(/^-+|-+$/g, "") || "circuit";

/** Command. Save the project to a file. */
export async function saveProject() {
  const name = `${fileStem(app.project.name)}${PROJECT_SUFFIX}`;
  const saved = await saveFile(name, JSON.stringify(app.project), FILE_TYPE);
  if (saved) { app.fileName = saved; app.dirty = false; notify(`Saved ${saved}`); }
}

/** Command. Open a project file. Throws a plain message when the file is not a project. */
export async function openProject() {
  const file = await openFile(".json", "text");
  if (!file) return;
  let parsed;
  try { parsed = JSON.parse(file.data); } catch { throw new Error(`${file.name} is not a project file (it is not valid JSON).`); }
  loadProject(parsed, file.name);
  notify(`Opened ${file.name}`);
}

/** Command. Start a demo project by id. */
export async function openDemo(id) {
  const demo = DEMOS.find(d => d.id === id);
  if (!demo) throw new Error(`Unknown demo ${id}`);
  const data = (await demo.load()).default;
  loadProject(cloneJson(data), "");
  app.view = demo.view ?? "schematic";
  notify(`Opened demo: ${demo.name}`);
}

/** Query. The project's netlist as text, with its parts, ready to save. */
export function netlistTextOf(project) {
  const netlist = buildNetlist(project.schematic);
  const parts = project.schematic.parts.filter(p => p.footprint).map(p => `part ${p.ref} ${p.footprint} ${JSON.stringify(p.value ?? "")}`);
  return `${exportNetlistText(netlist, project.name).trimEnd()}\n${parts.join("\n")}\n`;
}

/** Command. Save the netlist file. */
export async function exportNetlist() {
  const saved = await saveFile(`${fileStem(app.project.name)}.net`, netlistTextOf(app.project), "text/plain");
  if (saved) notify(`Saved netlist ${saved}`);
}

/**
 * Pure function. Apply a parsed netlist to a board: parts with a known footprint that are not on the board are added, pad nets are set from the nets.
 * @param {object} board
 * @param {{name: string, nodes: {ref: string, pin: string}[]}[]} nets
 * @param {{ref: string, footprint: string, value: string}[]} parts
 * @param {Record<string, object>} custom
 * @returns {{board: object, added: string[], missing: string[]}}
 * @example applyNetlistToBoard({footprints: [], outline: [[0, 0], [10, 10]]}, [], [], {}).added // []
 */
export function applyNetlistToBoard(board, nets, parts, custom = {}) {
  const next = {...board, footprints: board.footprints.map(f => ({...f, nets: {}}))};
  const added = [], missing = [];
  let y = Math.min(...board.outline.map(p => p[1]));
  for (const part of parts) {
    if (next.footprints.some(f => f.ref === part.ref)) continue;
    try { footprintById(part.footprint, custom); } catch { missing.push(`${part.ref} (${part.footprint})`); continue; }
    next.footprints.push({uid: newId("f"), part: null, ref: part.ref, value: part.value, fp: part.footprint, x: round(Math.min(...board.outline.map(p => p[0])) - 6), y: y += 5, rot: 0, side: "top", nets: {}});
    added.push(part.ref);
  }
  for (const net of nets) for (const node of net.nodes) {
    const f = next.footprints.find(fp => fp.ref === node.ref);
    if (f) f.nets[node.pin] = net.name;
  }
  return {board: next, added, missing};
}

/** Command. Read a netlist file into the board (adds the parts it lists, sets pad nets). */
export async function importNetlist() {
  const file = await openFile(".net,.txt,.xml", "text");
  if (!file) return;
  const nets = parseNetlistText(file.data);
  if (!nets.length) throw new Error(`${file.name} has no nets in it. Expected a Penguin Circuit netlist or a KiCad netlist.`);
  const parts = file.data.split("\n").filter(l => l.startsWith("part ")).map(l => { const m = /^part (\S+) (\S+) (".*")$/.exec(l); return m ? {ref: m[1], footprint: m[2], value: JSON.parse(m[3])} : null; }).filter(Boolean);
  commit("Import netlist", project => {
    const result = applyNetlistToBoard(boardCopy(), nets, parts, project.library.footprints);
    project.board.footprints = result.board.footprints;
    notify(`Netlist read: ${nets.length} nets, ${result.added.length} parts added${result.missing.length ? `, ${result.missing.length} without a known footprint` : ""}`);
  });
}

/** Command. Bring the schematic into the board (new footprints parked beside it, pad nets refreshed). */
export function updatePcb() {
  let summary;
  commit("Update PCB from schematic", project => {
    const result = updateFromSchematic(boardCopy(), cloneJson(project.schematic), cloneJson(project.library.footprints));
    project.board.footprints = result.board.footprints;
    summary = result;
  });
  const parts = [];
  if (summary.added.length) parts.push(`${summary.added.length} added`);
  if (summary.removed.length) parts.push(`${summary.removed.length} removed`);
  if (summary.changed.length) parts.push(`${summary.changed.length} updated`);
  notify(`PCB updated from the schematic: ${parts.join(", ") || "no changes"}${summary.warnings.length ? `. ${summary.warnings[0]}` : ""}`);
  return summary;
}

/** Command. Give every part with a "?" reference a number (or renumber all). */
export function annotateParts(all = false) {
  let count = 0;
  commit("Annotate", project => {
    const changes = annotate(cloneJson(project.schematic.parts), all);
    for (const part of project.schematic.parts) if (changes.has(part.uid)) { part.ref = changes.get(part.uid); count++; }
  });
  notify(count ? `Numbered ${count} part${count > 1 ? "s" : ""}` : "Every part already has a number");
}

/** Pure function. The symbol's description for a part, for hover help. @example describeSymbol('R').startsWith('Resistor') // true */
export const describeSymbol = id => symbolById(id).desc;

/** Command. Start from nothing. */
export function startBlank() { loadProject(newProject("Untitled")); }
