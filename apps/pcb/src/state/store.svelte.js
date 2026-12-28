/**
 * Application state: the project, undo history, selection, tools and the results of checks. One reactive object, `app`.
 * Edits go through commit(label, change) so every change can be undone; a drag commits once at its start.
 */
import {newProject, upgradeProject, cloneJson, copperLayers} from "../core/model.js";
import {buildNetlist, runErc} from "../core/netlist.js";
import {placedPads} from "../core/board.js";
import {fillZones} from "../core/zones.js";
import {computeConnectivity} from "../core/connectivity.js";
import {runDrc} from "../core/drc.js";

const FILL_DELAY_MS = 250;  // wait for editing to pause before refilling copper pours
const MESSAGE_MS = 7000;  // how long a status message stays
const PARAMS = new URLSearchParams(location.search);

export const VIEWS = ["breadboard", "schematic", "board", "3d", "footprints", "output"];

/** Reactive application state. */
export const app = $state({
  project: newProject("Untitled"),
  view: VIEWS.includes(PARAMS.get("view")) ? PARAMS.get("view") : "schematic",
  family: PARAMS.get("family") ?? "nocturne",
  mode: PARAMS.get("theme") ?? "dark",
  fileName: "",
  routing: false,  // the autorouter is working
  epoch: 0,  // counts project replacements (open, demo, new): views fit their canvas again
  dirty: false,
  message: "",
  undoDepth: 0,
  redoDepth: 0,
  selection: [],  // uids selected in the schematic or board
  sch: {tool: "select", armed: null, grid: 10, showPinNumbers: true},
  pcb: {tool: "select", activeLayer: "F.Cu", visible: {}, grid: 0.5, side: "top", highlightNet: null, showRatsnest: true, showFills: true, showPadNumbers: true, routeMode: "free", viaTool: false},
  erc: [],
  drc: [],
  ercRan: false,
  drcRan: false,
  guide: {step: 0, open: false},
  bom: null,
  panels: {left: true, right: true},
});

let fills = $state.raw([]);  // copper pour fills, recomputed after a pause
let fillTimer = null;
let history = [], future = [];  // JSON strings of earlier / later projects

/** Query. The current fills. @example fillsNow() // [] */
export const fillsNow = () => fills;

/** Command. Show a short status message. */
export function notify(text) {
  app.message = text;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => { app.message = ""; }, MESSAGE_MS);
}

/** Command. Remember the project before a change. */
function remember() {
  history.push(JSON.stringify(app.project));
  future = [];
  app.undoDepth = history.length;
  app.redoDepth = 0;
  app.dirty = true;
}

/**
 * Command. Apply a change to the project so that it can be undone.
 * @param {string} label what the change is (for the message)
 * @param {(project: object) => void} change mutates app.project
 */
export function commit(label, change) {
  remember();
  change(app.project);
  scheduleFill();
}

/** Command. Start a change that continues over many pointer events (a drag): one undo step covers all of it. */
export function beginChange() { remember(); }

/** Command. Undo the last change. */
export function undo() {
  if (!history.length) return notify("Nothing to undo");
  future.push(JSON.stringify(app.project));
  app.project = JSON.parse(history.pop());
  app.undoDepth = history.length;
  app.redoDepth = future.length;
  app.selection = [];
  scheduleFill();
}

/** Command. Redo the change that was undone. */
export function redo() {
  if (!future.length) return notify("Nothing to redo");
  history.push(JSON.stringify(app.project));
  app.project = JSON.parse(future.pop());
  app.undoDepth = history.length;
  app.redoDepth = future.length;
  app.selection = [];
  scheduleFill();
}

/** Command. Replace the whole project (open a file or a demo). Clears history. */
export function loadProject(project, fileName = "") {
  app.project = upgradeProject(project);
  app.epoch++;
  app.fileName = fileName;
  app.dirty = false;
  history = []; future = [];
  app.undoDepth = 0; app.redoDepth = 0;
  app.selection = [];
  app.erc = []; app.drc = []; app.ercRan = false; app.drcRan = false;
  app.pcb.visible = {};
  scheduleFill(0);
}

/** Command. Start a new empty project. */
export function newBlankProject() { loadProject(newProject("Untitled")); }

/** Command. Recompute copper fills after a short pause (a board edit in progress should stay fast). */
export function scheduleFill(delay = FILL_DELAY_MS) {
  clearTimeout(fillTimer);
  fillTimer = setTimeout(refillNow, delay);
}

/** Command. Recompute copper fills now. */
export function refillNow() {
  clearTimeout(fillTimer);
  const board = cloneJson(app.project.board);
  fills = board.zones.length ? fillZones(board, placedPads(board, app.project.library.footprints)) : [];
}

/** Query. A plain copy of the board for heavy maths (the reactive proxy is slow to read). */
export const boardCopy = () => cloneJson(app.project.board);

/** Query. Visible copper layers of the board. @example layersOf() // ['F.Cu', 'B.Cu'] */
export const layersOf = () => copperLayers(app.project.board);

/** Command. Run the electrical rules check and keep the results. */
export function runErcNow() {
  const schematic = cloneJson(app.project.schematic);
  app.erc = runErc(schematic, buildNetlist(schematic));
  app.ercRan = true;
  const errors = app.erc.filter(e => e.severity === "error").length;
  notify(errors ? `ERC found ${errors} error${errors > 1 ? "s" : ""}` : app.erc.length ? `ERC found no errors, ${app.erc.length} warning${app.erc.length > 1 ? "s" : ""}` : "ERC found nothing wrong");
}

/** Command. Run the design rule check and keep the results. Returns them. */
export function runDrcNow() {
  const board = boardCopy(), custom = cloneJson(app.project.library.footprints);
  refillNow();
  const pads = placedPads(board, custom);
  app.drc = runDrc(board, custom, {pads, fills, connectivity: computeConnectivity(board, pads, fills)});
  app.drcRan = true;
  const errors = app.drc.filter(e => e.severity === "error").length;
  notify(errors ? `DRC found ${errors} error${errors > 1 ? "s" : ""}` : "DRC passed: 0 errors");
  return app.drc;
}
