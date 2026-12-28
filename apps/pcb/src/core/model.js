/**
 * The project file: one JSON object holding the breadboard, the schematic, the board and the project's own footprints.
 * Everything else (netlists, fills, ratsnest, DRC) is computed from it and never stored.
 * See agents/.scratchpad/pcb/MODEL.md for the full field list.
 */
export const FORMAT = "penguin-circuit";
export const VERSION = 1;

export const COPPER_2 = ["F.Cu", "B.Cu"];
export const COPPER_4 = ["F.Cu", "In1.Cu", "In2.Cu", "B.Cu"];

/**
 * Pure function. The copper layers of a board, top to bottom.
 * @example copperLayers({layers: 4}) // ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu']
 * @example copperLayers({layers: 2}) // ['F.Cu', 'B.Cu']
 */
export const copperLayers = board => (board.layers === 4 ? COPPER_4 : COPPER_2);

/** Default design rules (mm). They match what low-cost board houses accept: 0.15 mm tracks and gaps, 0.3 mm drills. */
export const DEFAULT_RULES = Object.freeze({
  clearance: 0.2,  // copper to copper, different nets
  trackWidth: 0.25,  // default signal width
  minTrackWidth: 0.15,  // narrowest track the board house makes
  viaDia: 0.6,
  viaDrill: 0.3,
  minViaDrill: 0.3,  // smallest drill the cheap process makes
  minAnnular: 0.13,  // copper ring left around a drill
  copperEdge: 0.3,  // copper to the board edge
  holeToHole: 0.25,  // wall to wall between two drills
  silkWidth: 0.15,
  maskExpansion: 0.05,  // solder mask opening grows this much around a pad
  netWidths: {},  // per-net track width, e.g. {VCC: 0.5}
});

/** Pure function. A fresh empty board 50 x 40 mm. @example newBoard().outline.length // 4 */
export function newBoard(layers = 2, w = 50, h = 40) {
  return {layers, thickness: 1.6, outline: [[0, 0], [w, 0], [w, h], [0, h]], footprints: [], tracks: [], vias: [], zones: [], texts: [], lines: [], rules: {...DEFAULT_RULES, netWidths: {}}};
}

/** Pure function. A fresh empty schematic. @example newSchematic().parts // [] */
export const newSchematic = () => ({parts: [], wires: [], labels: [], powers: [], noconnects: [], texts: []});

/** Pure function. A fresh empty breadboard (the breadboard module fills it). @example newBreadboard().parts // [] */
export const newBreadboard = () => ({parts: [], wires: []});

/**
 * Pure function. A fresh empty project.
 * @param {string} name
 * @returns {object}
 * @example newProject('Blinker').format // 'penguin-circuit'
 */
export function newProject(name = "Untitled") {
  return {format: FORMAT, version: VERSION, name, notes: "", schematic: newSchematic(), board: newBoard(), breadboard: newBreadboard(), library: {footprints: {}}, meta: {}};
}

/**
 * Pure function. Check a loaded value is a project and fill in sections an older file lacks. Throws a plain message otherwise.
 * @param {object} value parsed JSON
 * @returns {object} the project (same object, completed)
 * @example upgradeProject({format: 'penguin-circuit', version: 1, name: 'x'}).board.layers // 2
 */
export function upgradeProject(value) {
  if (!value || value.format !== FORMAT) throw new Error("This file is not a Penguin Circuit project.");
  if (value.version > VERSION) throw new Error(`This project was saved by a newer version (${value.version}).`);
  value.schematic = {...newSchematic(), ...value.schematic};
  value.board = {...newBoard(), ...value.board, rules: {...DEFAULT_RULES, ...value.board?.rules}};
  value.breadboard = {...newBreadboard(), ...value.breadboard};
  value.library = {footprints: {}, ...value.library};
  value.meta = value.meta ?? {};
  return value;
}

/**
 * Pure function. Net width for a net: its own override, else the default.
 * @example netWidth({trackWidth: 0.25, netWidths: {VCC: 0.5}}, 'VCC') // 0.5
 * @example netWidth({trackWidth: 0.25, netWidths: {}}, 'SIG') // 0.25
 */
export const netWidth = (rules, net) => rules.netWidths?.[net] ?? rules.trackWidth;

/** Pure function. Natural order of designators: R2 before R10. @example ['R10', 'R2'].sort(naturalCompare) // ['R2', 'R10'] */
export const naturalCompare = (a, b) => String(a).localeCompare(String(b), "en", {numeric: true});

/**
 * Pure function. Deep copy of JSON data.
 * @example cloneJson({a: [1]}).a[0] // 1
 */
export const cloneJson = value => JSON.parse(JSON.stringify(value));
