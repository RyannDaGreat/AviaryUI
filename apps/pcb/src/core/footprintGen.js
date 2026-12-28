/**
 * Parametric footprint generators for the footprint editor: type a few numbers, get a footprint in the same plain-JSON form the
 * built-in library uses (see footprints.js for the format). Every function is pure, so the editor only has to store the result.
 * Units: mm, y down, origin at the centre of the part.
 */
import {round} from "./geom.js";

const COURTYARD_MARGIN = 0.25;  // courtyard excess around pads, mm (same as the built-in library)
const BODY_HEIGHT_DUAL = 2.5;  // 3D body height of a generated dual-row part, mm
const BODY_HEIGHT_GRID = 2.5;  // 3D body height of a generated grid part, mm
const SILK_GAP = 0.2;  // silkscreen stays this far from pads, mm
const ROUNDRECT_SHAPE = "roundrect";

/** Pure function. A pad record. @example makePad("1", 0, 0, "rect", 1, 2).side // "top" */
const makePad = (n, x, y, shape, w, h, extra = {}) => ({n: String(n), x: round(x), y: round(y), shape, w, h, side: "top", ...extra});

/**
 * Pure function. Courtyard box around pads and an optional body box.
 * @param {object[]} pads
 * @param {{w: number, l: number}} body
 * @returns {{x1: number, y1: number, x2: number, y2: number}}
 * @example courtyardAround([{x: -1, y: 0, w: 1, h: 1}, {x: 1, y: 0, w: 1, h: 1}], {w: 0, l: 0}) // {x1: -1.75, y1: -0.75, x2: 1.75, y2: 0.75}
 */
export function courtyardAround(pads, body) {
  const xs = [-body.w / 2, body.w / 2], ys = [-body.l / 2, body.l / 2];
  for (const p of pads) { xs.push(p.x - p.w / 2, p.x + p.w / 2); ys.push(p.y - p.h / 2, p.y + p.h / 2); }
  return {x1: round(Math.min(...xs) - COURTYARD_MARGIN), y1: round(Math.min(...ys) - COURTYARD_MARGIN), x2: round(Math.max(...xs) + COURTYARD_MARGIN), y2: round(Math.max(...ys) + COURTYARD_MARGIN)};
}

/** Pure function. A silk rectangle as four lines. @example silkBox(-1, -1, 1, 1).length // 4 */
export const silkBox = (x1, y1, x2, y2) => [[x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]].map(([a, b, c, d]) => ({t: "line", x1: round(a), y1: round(b), x2: round(c), y2: round(d)}));

/** Pure function. Wrap pads, silk and a body into a footprint record. */
function assemble({id, name, desc, family, pads, silk, body}) {
  return {id, name, desc, family, kind: pads.some(p => p.side === "through") ? "tht" : "smd", pads, silk, body, courtyard: courtyardAround(pads, body), ref: {x: 0, y: round(-(Math.max(body.l, ...pads.map(p => Math.abs(p.y) + p.h / 2)) / 2) - 0.9)}};
}

/**
 * Pure function. Throw a plain message unless every named size is a number above zero (a drill may also be 0 or missing, for surface-mount).
 * @param {Record<string, number>} sizes e.g. {pitch: 1.27, padW: 0.6}
 * @example requirePositive({pitch: 1.27, padW: 0.6}) // undefined (all fine)
 * @example requirePositive({pitch: 0}) // throws "Pitch must be a number above zero, got 0"
 */
function requirePositive(sizes) {
  for (const [name, value] of Object.entries(sizes)) {
    if (!(Number.isFinite(value) && value > 0)) throw new Error(`${name[0].toUpperCase()}${name.slice(1)} must be a number above zero, got ${value}`);
  }
}

/** Pure function. Throw a plain message unless the drill is empty, zero or a positive number. @example requireDrill(0) // undefined */
function requireDrill(drill) {
  if (drill !== undefined && drill !== null && !(Number.isFinite(drill) && drill >= 0)) throw new Error(`Drill must be 0 (surface-mount) or a number above zero, got ${drill}`);
}

/**
 * Pure function. A dual-row part (DIP, SOIC, SOP): pins go down the left row and back up the right row. Rows are `rowSpan` apart, centre to centre.
 * With a drill the pads are through-hole; without, surface-mount pads.
 * @param {{id: string, name?: string, pins: number, pitch: number, rowSpan: number, padW: number, padH: number, drill?: number}} spec pins is even
 * @returns {object} footprint
 * @example dualRowFootprint({id: "X", pins: 8, pitch: 1.27, rowSpan: 5.4, padW: 0.6, padH: 1.5}).pads[4] // {n: "5", x: 2.7, y: 1.905, shape: "roundrect", w: 0.6, h: 1.5, side: "top"}
 * @example dualRowFootprint({id: "X", pins: 8, pitch: 2.54, rowSpan: 7.62, padW: 1.6, padH: 1.6, drill: 0.8}).kind // "tht"
 */
export function dualRowFootprint({id, name = id, pins, pitch, rowSpan, padW, padH, drill}) {
  if (!Number.isInteger(pins) || pins < 2 || pins % 2) throw new Error(`A dual-row part needs an even number of pins, got ${pins}`);
  requirePositive({pitch, rowSpan, padW, padH});
  requireDrill(drill);
  const perRow = pins / 2, top = -((perRow - 1) * pitch) / 2, through = drill > 0;
  const pads = [];
  for (let i = 0; i < pins; i++) {
    const left = i < perRow, row = left ? i : pins - 1 - i;
    const extra = through ? {side: "through", drill} : {};
    pads.push(makePad(i + 1, (left ? -1 : 1) * rowSpan / 2, top + row * pitch, through ? (i === 0 ? "rect" : "circle") : ROUNDRECT_SHAPE, padW, padH, extra));
  }
  const bodyW = rowSpan - padW - 2 * SILK_GAP;  // the body sits between the two pad columns
  const bodyL = perRow * pitch;
  const body = {w: round(Math.max(bodyW, pitch)), l: round(bodyL), h: BODY_HEIGHT_DUAL, color: "#1c1c1c", shape: "box"};
  const silk = silkBox(-body.w / 2, -body.l / 2, body.w / 2, body.l / 2);
  silk.push({t: "circle", cx: round(-body.w / 2 + 0.6), cy: round(-body.l / 2 + 0.6), r: 0.25});  // pin 1 dot
  return assemble({id, name, desc: `${pins} pin dual-row part, ${pitch} mm pitch, rows ${rowSpan} mm apart`, family: through ? "dip" : "soic", pads, silk, body});
}

/**
 * Pure function. A grid of pads (pin header, socket, test points): `rows` x `cols`, numbered across each row in turn.
 * With a drill the pads are through-hole; without, surface-mount.
 * @param {{id: string, name?: string, rows: number, cols: number, pitch: number, padW: number, padH: number, drill?: number}} spec
 * @returns {object} footprint
 * @example gridFootprint({id: "H", rows: 1, cols: 3, pitch: 2.54, padW: 1.7, padH: 1.7, drill: 1}).pads.map(p => p.x) // [-2.54, 0, 2.54]
 * @example gridFootprint({id: "H", rows: 2, cols: 2, pitch: 2.54, padW: 1.7, padH: 1.7, drill: 1}).pads[2].n // "3"
 */
export function gridFootprint({id, name = id, rows, cols, pitch, padW, padH, drill}) {
  if (!(Number.isInteger(rows) && Number.isInteger(cols) && rows >= 1 && cols >= 1)) throw new Error(`A grid needs at least 1 row and 1 column (whole numbers), got ${rows} x ${cols}`);
  requirePositive({pitch, padW, padH});
  requireDrill(drill);
  const through = drill > 0, pads = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = (c - (cols - 1) / 2) * pitch, y = (r - (rows - 1) / 2) * pitch, n = r * cols + c + 1;
    pads.push(makePad(n, x, y, through ? (n === 1 ? "rect" : "circle") : ROUNDRECT_SHAPE, padW, padH, through ? {side: "through", drill} : {}));
  }
  const body = {w: round(cols * pitch), l: round(rows * pitch), h: BODY_HEIGHT_GRID, color: "#1c1c1c", shape: "box"};
  const silk = silkBox(-body.w / 2, -body.l / 2, body.w / 2, body.l / 2);
  return assemble({id, name, desc: `${rows} x ${cols} pad grid, ${pitch} mm pitch`, family: "header", pads, silk, body});
}

/** Pure function. A blank footprint with two pads side by side, to start editing from. @example blankFootprint("MY_PART").pads.length // 2 */
export function blankFootprint(id) {
  const pads = [makePad(1, -1, 0, ROUNDRECT_SHAPE, 1, 1.2), makePad(2, 1, 0, ROUNDRECT_SHAPE, 1, 1.2)];
  const body = {w: 1.6, l: 1, h: 0.5, color: "#1c1c1c", shape: "box"};
  return assemble({id, name: id, desc: "Custom footprint", family: "chip", pads, silk: [], body});
}

/**
 * Pure function. Copy a footprint under a new id (the original is not changed).
 * @param {object} footprint
 * @param {string} id
 * @example copyFootprint({id: "A", name: "A", pads: []}, "B").id // "B"
 */
export const copyFootprint = (footprint, id) => ({...structuredClone(footprint), id, name: id});

/**
 * Pure function. Recompute what follows from the pads: the footprint kind and the courtyard.
 * @param {object} footprint
 * @returns {object} a new footprint
 * @example refreshFootprint({...blankFootprint("A"), pads: [{n: "1", x: 0, y: 0, shape: "circle", w: 1, h: 1, side: "through", drill: 0.5}]}).kind // "tht"
 */
export const refreshFootprint = footprint => ({...footprint, kind: footprint.pads.some(p => p.side === "through") ? "tht" : "smd", courtyard: courtyardAround(footprint.pads, footprint.body)});

/** Pure function. A footprint id that is not used yet: base, then base_2, base_3 ... @example freeId("A", ["A", "A_2"]) // "A_3" */
export function freeId(base, taken) {
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

