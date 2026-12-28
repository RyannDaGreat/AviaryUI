/**
 * The fabrication package: a zip with every Gerber file, both drill files and a README.txt for the board house.
 * With `assembly: true` it also holds the BOM and the pick and place files.
 */
import {zipSync, strToU8} from "fflate";
import {copperLayers} from "../core/model.js";
import {placedPads} from "../core/board.js";
import {fillZones} from "../core/zones.js";
import {bbox, round} from "../core/geom.js";
import {drillList} from "../core/primitives.js";
import {exportGerbers} from "./gerber.js";
import {exportDrills} from "./excellon.js";
import {bomCsv} from "./bom.js";
import {pickAndPlaceCsv, throughHoleCsv} from "./pnp.js";
import {boardPrintSvg, schematicPrintSvg, buildPdf} from "./prints.js";

const DEFAULT_THICKNESS = 1.6;  // mm, the standard board thickness
const SIZE_DIGITS = 2;

/** Pure function. A file name safe on every system: letters, digits, dot, dash, low line. @example fileSafe('My board #1') // 'My_board_1' */
export const fileSafe = text => String(text || "board").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") || "board";

/**
 * Pure function. The README text that goes into the zip.
 * @param {{name: string, files: string[], width: number, height: number, layers: number, thickness: number, minTrack: number, clearance: number, minDrill: number|null, date: string}} info
 * @returns {string}
 * @example readmeText({name: 'x', files: ['x-F_Cu.gbr'], width: 50, height: 40, layers: 2, thickness: 1.6, minTrack: 0.15, clearance: 0.2, minDrill: 0.3, date: '2026-01-01'}).includes('Board size: 50 x 40 mm') // true
 */
export function readmeText(info) {
  const drill = info.minDrill === null ? "no holes" : `${info.minDrill} mm`;
  return [
    `Fabrication files for ${info.name}`,
    `Made ${info.date} by Penguin Circuit`,
    "",
    `Board size: ${info.width} x ${info.height} mm`,
    `Copper layers: ${info.layers}`,
    `Board thickness: ${info.thickness} mm`,
    `Narrowest track in the rules: ${info.minTrack} mm`,
    `Copper to copper clearance in the rules: ${info.clearance} mm`,
    `Smallest drill used: ${drill}`,
    "",
    "Gerber: RS-274X, millimetres, format 4.6. Drills: Excellon 2, millimetres, decimal point in every coordinate.",
    "Drill files: -PTH is plated (vias and plated pad holes), -NPTH is not plated. Slots are routed slots (G85).",
    "Mask files hold the openings (dark = no mask).",
    "",
    "Files:",
    ...info.files.map(f => `  ${f}`),
    "",
  ].join("\n");
}

/**
 * Query. The files of the package as {name: text}, in order.
 * @param {object} project
 * @param {{fills?: object[], pads?: object[], assembly?: boolean, date?: string}} [options] fills from fillZones, pads from placedPads (both computed when missing)
 * @returns {Record<string, string>}
 */
export function packageFiles(project, options = {}) {
  const {assembly = false, date = new Date().toISOString().slice(0, 10)} = options;
  const board = project.board, custom = project.library?.footprints ?? {}, name = fileSafe(project.name);
  const pads = options.pads ?? placedPads(board, custom);
  const fills = options.fills ?? fillZones(board, pads);
  const files = {
    ...exportGerbers(board, custom, {fills, pads, name}),
    ...exportDrills(board, pads, {name}),
  };
  if (assembly) {
    files[`${name}-BOM.csv`] = bomCsv(project);
    files[`${name}-pos-SMD.csv`] = pickAndPlaceCsv(project);
    files[`${name}-pos-THT.csv`] = throughHoleCsv(project);
  }
  const box = bbox(board.outline), holes = drillList(board, pads);
  files["README.txt"] = readmeText({
    name: project.name ?? name, files: Object.keys(files), width: round(box.x2 - box.x1, SIZE_DIGITS), height: round(box.y2 - box.y1, SIZE_DIGITS),
    layers: copperLayers(board).length, thickness: board.thickness ?? DEFAULT_THICKNESS, minTrack: board.rules.minTrackWidth, clearance: board.rules.clearance,
    minDrill: holes.length ? Math.min(...holes.map(h => h.d)) : null, date,
  });
  return files;
}

/**
 * Query. The fabrication zip.
 * @param {object} project
 * @param {{fills?: object[], pads?: object[], assembly?: boolean, date?: string}} [options]
 * @returns {Uint8Array} zip file bytes
 */
export function buildFabZip(project, options = {}) {
  const entries = Object.fromEntries(Object.entries(packageFiles(project, options)).map(([file, text]) => [file, strToU8(text)]));
  return zipSync(entries);
}

/**
 * Query. What the Export menu offers: [{name, mime, make}] where make(options) returns text or bytes (buildPdf is async).
 * @param {object} project
 * @param {{fills?: object[], pads?: object[]}} [options]
 * @returns {{name: string, label: string, mime: string, make: () => (string|Uint8Array|Promise<Uint8Array>)}[]}
 */
export function downloadsFor(project, options = {}) {
  const name = fileSafe(project.name);
  return [
    {name: `${name}-fab.zip`, label: "Fabrication zip (Gerber and drill)", mime: "application/zip", make: () => buildFabZip(project, options)},
    {name: `${name}-assembly.zip`, label: "Fabrication zip with BOM and placement", mime: "application/zip", make: () => buildFabZip(project, {...options, assembly: true})},
    {name: `${name}-BOM.csv`, label: "BOM (CSV)", mime: "text/csv", make: () => bomCsv(project)},
    {name: `${name}-pos-SMD.csv`, label: "Pick and place, SMD (CSV)", mime: "text/csv", make: () => pickAndPlaceCsv(project)},
    {name: `${name}-schematic.svg`, label: "Schematic (SVG)", mime: "image/svg+xml", make: () => schematicPrintSvg(project)},
    {name: `${name}-board-top.svg`, label: "Board top (SVG)", mime: "image/svg+xml", make: () => boardPrintSvg(project, {...options, side: "top"})},
    {name: `${name}-board-bottom.svg`, label: "Board bottom (SVG)", mime: "image/svg+xml", make: () => boardPrintSvg(project, {...options, side: "bottom"})},
    {name: `${name}-print.pdf`, label: "Print (PDF: schematic, top, bottom)", mime: "application/pdf", make: () => buildPdf(project, options)},
  ];
}
