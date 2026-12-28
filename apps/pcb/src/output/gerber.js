/**
 * Gerber RS-274X (X2 attributes) writer. Every layer file is built from layerPrimitives (core/primitives.js), the same list the
 * on-screen renderer draws, so the files show what the editor shows. Units are millimetres, format 4.6, leading zeros omitted.
 * Gerber y points up and the board y points down, so the file gets Y = -y.
 *
 * Copper pours: a polygon with holes becomes ONE region contour with zero-width bridges to its holes (fractureRegion), so the
 * file never needs clear polarity. With clear polarity an LPC hole would erase every shape drawn before it, and the result would
 * depend on the order of regions. One dark region per pour keeps the order irrelevant and every reader happy (KiCad plots pours the same way).
 */
import {copperLayers} from "../core/model.js";
import {placedPads} from "../core/board.js";
import {layerPrimitives, roundRectPolygon} from "../core/primitives.js";
import {round} from "../core/geom.js";
import {fractureRegion} from "./fracture.js";

export const SOFTWARE = {vendor: "Penguin Suite", name: "Penguin Circuit", version: "1.0"};
const COORD_SCALE = 1e6;  // format 4.6: six decimals, so a coordinate is an integer number of nanometres
const FIRST_APERTURE = 10;  // D10 is the first aperture; D01 to D03 are the draw, move and flash commands

/** Layer file naming (KiCad style): board layer -> [file suffix, X2 FileFunction text, polarity]. */
const FILE_LAYERS = {
  "F.Cu": ["F_Cu", "Copper,L1,Top", "Positive"],
  "In1.Cu": ["In1_Cu", "Copper,L2,Inr", "Positive"],
  "In2.Cu": ["In2_Cu", "Copper,L3,Inr", "Positive"],
  "B.Cu": ["B_Cu", "Copper,L{last},Bot", "Positive"],
  "F.Mask": ["F_Mask", "Soldermask,Top", "Negative"],
  "B.Mask": ["B_Mask", "Soldermask,Bot", "Negative"],
  "F.Paste": ["F_Paste", "Paste,Top", "Positive"],
  "B.Paste": ["B_Paste", "Paste,Bot", "Positive"],
  "F.SilkS": ["F_Silkscreen", "Legend,Top", "Positive"],
  "B.SilkS": ["B_Silkscreen", "Legend,Bot", "Positive"],
  "Edge.Cuts": ["Edge_Cuts", "Profile,NP", "Positive"],
};

/**
 * Pure function. The board layers that get a file, in a stable order (inner layers only on a 4 layer board).
 * @example fileLayers({layers: 2}).includes('In1.Cu') // false
 * @example fileLayers({layers: 4}).slice(0, 4) // ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu']
 */
export const fileLayers = board => [...copperLayers(board), "F.Mask", "B.Mask", "F.Paste", "B.Paste", "F.SilkS", "B.SilkS", "Edge.Cuts"];

/**
 * Pure function. The file name for a layer.
 * @example gerberFileName('demo', 'F.Cu') // 'demo-F_Cu.gbr'
 * @example gerberFileName('demo', 'Edge.Cuts') // 'demo-Edge_Cuts.gbr'
 */
export const gerberFileName = (name, layer) => `${name}-${FILE_LAYERS[layer][0]}.gbr`;

/**
 * Pure function. The board layer a Gerber file name belongs to (from the suffix this module writes), or null.
 * @example layerOfFileName('demo-F_Cu.gbr') // 'F.Cu'
 * @example layerOfFileName('demo-B_Silkscreen.gbr') // 'B.SilkS'
 * @example layerOfFileName('demo-PTH.drl') // null
 */
export const layerOfFileName = file => Object.keys(FILE_LAYERS).find(layer => file.endsWith(`-${FILE_LAYERS[layer][0]}.gbr`)) ?? null;

/**
 * Pure function. A coordinate in mm as a Gerber integer (format 4.6). The y axis is flipped by the caller.
 * @example gerberInt(1.5) // '1500000'
 * @example gerberInt(-0.000001) // '-1'
 * @example gerberInt(0) // '0'
 */
export const gerberInt = mm => String(Math.round(mm * COORD_SCALE) + 0);

/** Pure function. A point as the X and Y words of a command, y flipped. @example xy([1, 2]) // 'X1000000Y-2000000' */
const xy = p => `X${gerberInt(p[0])}Y${gerberInt(-p[1])}`;

/**
 * Pure function. The X2 file attributes for a layer.
 * @param {string} layer board layer name
 * @param {{layerCount: number, date: string}} info
 * @returns {string[]} lines
 * @example fileAttributes('F.Cu', {layerCount: 2, date: '2026-01-01T00:00:00+00:00'})[1] // '%TF.CreationDate,2026-01-01T00:00:00+00:00*%'
 */
export function fileAttributes(layer, {layerCount, date}) {
  const [, fn, polarity] = FILE_LAYERS[layer];
  return [
    `%TF.GenerationSoftware,${SOFTWARE.vendor},${SOFTWARE.name},${SOFTWARE.version}*%`,
    `%TF.CreationDate,${date}*%`,
    `%TF.FileFunction,${fn.replace("{last}", String(layerCount))}*%`,
    `%TF.FilePolarity,${polarity}*%`,
    "%TF.SameCoordinates,Original*%",
    "%TF.Part,Single*%",
  ];
}

/** Pure function. The aperture definition for a flash or pen: key and text. @example apertureOf('circle', 0.25, 0.25) // {key: 'C,0.25', def: 'C,0.25'} */
export function apertureOf(shape, w, h) {
  const num = v => String(round(v, 6));
  if ((shape === "circle" || shape === "pen") && Math.abs(w - h) < 1e-9) return {key: `C,${num(w)}`, def: `C,${num(w)}`};
  if (shape === "rect") return {key: `R,${num(w)}X${num(h)}`, def: `R,${num(w)}X${num(h)}`};
  return {key: `O,${num(w)}X${num(h)}`, def: `O,${num(w)}X${num(h)}`};  // oval, and a circle that is not round
}

/** Pure function. Remove neighbouring points that are the same. */
const dedupe = pts => pts.filter((p, k) => k === 0 || Math.abs(p[0] - pts[k - 1][0]) > 1e-9 || Math.abs(p[1] - pts[k - 1][1]) > 1e-9);

/**
 * Pure function. Gerber commands for one primitive. `ap` selects (and defines) apertures.
 * @param {object} prim flash, draw or region from layerPrimitives
 * @param {(shape: string, w: number, h: number) => string} ap returns the "Dnn*" selector line for an aperture
 * @returns {string[]} lines
 * @example primitiveLines({t: 'flash', shape: 'circle', x: 1, y: 2, w: 0.5, h: 0.5}, () => 'D10*') // ['D10*', 'X1000000Y-2000000D03*']
 */
export function primitiveLines(prim, ap) {
  if (prim.t === "flash") {
    if (prim.shape === "roundrect") return regionLines(roundRectPolygon(prim));
    return [ap(prim.shape, prim.w, prim.h), `${xy([prim.x, prim.y])}D03*`];
  }
  if (prim.t === "draw") {
    const pts = dedupe(prim.pts);
    const select = ap("pen", prim.w, prim.w);
    if (pts.length === 1) return [select, `${xy(pts[0])}D03*`];  // a zero-length stroke is a dot
    return [select, `${xy(pts[0])}D02*`, ...pts.slice(1).map(p => `${xy(p)}D01*`)];
  }
  return regionLines(fractureRegion(prim.outer, prim.holes ?? []));
}

/** Pure function. A filled polygon as a G36/G37 region (the first point is repeated to close the contour). */
function regionLines(ring) {
  const pts = dedupe(ring);
  return ["G36*", `${xy(pts[0])}D02*`, ...pts.slice(1).map(p => `${xy(p)}D01*`), `${xy(pts[0])}D01*`, "G37*"];
}

/** Pure function. Whether a primitive's first line selects an aperture (regions and roundrect flashes do not). @example selectsAperture({t: 'region'}) // false */
const selectsAperture = prim => prim.t === "draw" || (prim.t === "flash" && prim.shape !== "roundrect");

/**
 * Pure function. One Gerber file for a list of primitives.
 * @param {object[]} prims
 * @param {string[]} header attribute lines
 * @returns {string}
 * @example gerberText([], ['%TF.Part,Single*%']).includes('M02*') // true
 */
export function gerberText(prims, header) {
  const apertures = new Map();
  const ap = (shape, w, h) => {
    const {key, def} = apertureOf(shape, w, h);
    if (!apertures.has(key)) apertures.set(key, {code: FIRST_APERTURE + apertures.size, def});
    return `D${apertures.get(key).code}*`;
  };
  const body = [];
  let current = "";
  for (const prim of prims) {
    const lines = primitiveLines(prim, ap);
    if (selectsAperture(prim)) { if (lines[0] === current) lines.shift(); else current = lines[0]; }  // no re-select of the aperture already in use
    body.push(...lines);
  }
  const defs = [...apertures.values()].map(a => `%ADD${a.code}${a.def}*%`);
  return [...header, "%FSLAX46Y46*%", "%MOMM*%", "G04 Created by Penguin Circuit*", "G01*", "%LPD*%", ...defs, ...body, "M02*", ""].join("\n");
}

/**
 * Query. All Gerber files of a board.
 * @param {object} board
 * @param {Record<string, object>} custom project.library.footprints
 * @param {{fills?: object[], pads?: object[], name?: string, date?: string}} [options] fills from fillZones, pads from placedPads, project name for the file names
 * @returns {Record<string, string>} file name -> text
 * @example Object.keys(exportGerbers({layers: 2, outline: [[0, 0], [5, 0], [5, 5], [0, 5]], footprints: [], tracks: [], vias: [], zones: [], texts: [], lines: [], rules: {maskExpansion: 0.05, silkWidth: 0.15}}, {}, {name: 'x'})).length // 9
 */
export function exportGerbers(board, custom = {}, options = {}) {
  const {fills = [], name = "board", date = new Date().toISOString().replace("Z", "+00:00")} = options;
  const pads = options.pads ?? placedPads(board, custom);
  const prims = layerPrimitives(board, custom, {pads, fills});
  const layerCount = copperLayers(board).length;
  const files = {};
  for (const layer of fileLayers(board)) files[gerberFileName(name, layer)] = gerberText(prims.get(layer), fileAttributes(layer, {layerCount, date}));
  return files;
}
