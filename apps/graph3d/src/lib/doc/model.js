/**
 * The document: a list of expression rows, the graphing box and the view switches. Plain JSON, so it saves to a file,
 * goes on the undo stack and loads back unchanged.
 */

export const FILE_KIND = "penguin-graph3d";  // marks our files, so loading a stranger JSON fails with a clear message
export const FILE_VERSION = 1;

/** Row colours: saturated enough to read on light and dark backgrounds, distinct in hue, cycled for new rows. */
export const PALETTE = ["#e8604c", "#3d8fd6", "#4caf6a", "#9a6bd8", "#f0a030", "#2bb5b0", "#d6569a", "#8a9a3a"];

/** The box a new document graphs: ten units across, like a graph-paper page. */
export const DEFAULT_BOUNDS = {x: [-5, 5], y: [-5, 5], z: [-5, 5]};

export const DEFAULT_VIEW = {axes: true, grid: true, box: true, labels: true, clip: true, trace: true, projection: "perspective", aspect: "cube", autoRotate: false};

/** Per-row settings; the settings drawer shows the fields that matter for the row's kind. */
export const DEFAULT_SETTINGS = {
  colorMode: "solid",    // solid | value (colormap of the colour expression)
  colorExpr: "",          // empty: height for surfaces, |F| for fields, t for curves
  colormap: "viridis",
  opacity: 1,
  resolution: 96,         // grid cells per side of a surface (96: smooth at full-window size, fast to rebuild while a slider plays)
  implicitRes: 64,        // marching-cubes cells per side
  ranges: null,           // null: the kind's defaults; else [[lo, hi], [lo, hi]] as expression strings
  gridLines: true,        // iso-parameter lines on surfaces
  contours: false,
  contourCount: 12,
  project: false,         // contour lines also drawn on the floor of the box
  radius: 1,              // tube thickness, as a multiple of the default (a fixed fraction of the box)
  samples: 800,           // curve samples
  start: ["1", "1", "1"], // ODE start point
  dt: "0.005",
  steps: 8000,
  density: 7,             // field arrows per side
  pointSize: 1,
  connect: false,         // join a point list with lines
};

export const DEFAULT_SLIDER = {min: "-5", max: "5", step: "0", speed: 1, mode: "loop", playing: false};

/**
 * Pure function. A new row with the given text and colour index.
 *
 * @param {string} text - Expression text
 * @param {number} index - Position in the palette cycle
 * @param {number} id - Unique row id
 * @returns {object} row
 *
 * @example makeRow("z = x^2 - y^2", 0, 7).color // "#e8604c"
 * @example makeRow("a = 1", 9, 8).settings.resolution // 96
 */
export function makeRow(text, index, id) {
  return {id, text, color: PALETTE[index % PALETTE.length], hidden: false, settings: {...DEFAULT_SETTINGS}, slider: {...DEFAULT_SLIDER}};
}

/**
 * Pure function. The next free row id of a document.
 *
 * @example nextId({rows: [{id: 3}, {id: 9}]}) // 10
 * @example nextId({rows: []}) // 1
 */
export function nextId(doc) {
  return doc.rows.reduce((max, row) => Math.max(max, row.id), 0) + 1;
}

/**
 * Pure function. A document from row texts (and optional per-row overrides), filling every default.
 *
 * @param {{title?: string, rows: (string|object)[], bounds?: object, view?: object, camera?: object}} spec
 * @returns {object} doc
 *
 * @example makeDoc({rows: ["z = x y"]}).rows[0].text // "z = x y"
 * @example makeDoc({rows: [{text: "a = 2", slider: {max: "10"}}]}).rows[0].slider.max // "10"
 */
export function makeDoc(spec) {
  const rows = spec.rows.map((entry, index) => {
    const {text, settings = {}, slider = {}, ...rest} = typeof entry === "string" ? {text: entry} : entry;
    const row = makeRow(text, index, index + 1);
    return {...row, ...rest, settings: {...row.settings, ...settings}, slider: {...row.slider, ...slider}};
  });
  return {kind: FILE_KIND, version: FILE_VERSION, title: spec.title ?? "Untitled", rows, bounds: structuredClone(spec.bounds ?? DEFAULT_BOUNDS),
    view: {...DEFAULT_VIEW, ...spec.view}, camera: spec.camera ?? null};
}

/**
 * Pure function. Reads a saved file's JSON into a document, filling defaults for fields older files lack.
 * Throws a clear Error for a file that is not a Penguin Graph 3D document.
 *
 * @param {object} data - Parsed JSON
 * @returns {object} doc
 *
 * @example docFromJSON({kind: "penguin-graph3d", version: 1, rows: [{text: "z=1"}]}).rows[0].text // "z=1"
 * @example docFromJSON({foo: 1}) // throws Error("Not a Penguin Graph 3D file")
 */
export function docFromJSON(data) {
  if (data?.kind !== FILE_KIND || !Array.isArray(data.rows)) throw new Error("Not a Penguin Graph 3D file");
  if (data.version > FILE_VERSION) throw new Error(`This file is from a newer version (${data.version}) of Penguin Graph 3D`);
  const doc = makeDoc(data);
  doc.rows.forEach((row, index) => { row.id = data.rows[index].id ?? row.id; });
  return doc;
}
