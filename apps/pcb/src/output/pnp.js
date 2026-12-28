/**
 * Pick and place (component position) files. Millimetres, Y pointing up (file Y = -board y), rotation counter-clockwise in degrees
 * 0 to 359 as seen from the top, as placed on the board. Mid X and Mid Y are the footprint origin (the editor places by origin).
 * Layer is Top or Bottom.
 *
 * Choice: surface-mount parts go in the main file (`pickAndPlaceCsv`), through-hole parts in a second file (`throughHoleCsv`) with the
 * same columns. An assembly house places the first by machine; the second is for hand work, so the two never mix in one file.
 */
import {footprintById} from "../core/footprints.js";
import {naturalCompare} from "../core/model.js";
import {round} from "../core/geom.js";
import {toCsv} from "./csv.js";

export const PNP_COLUMNS = ["Designator", "Value", "Package", "Mid X", "Mid Y", "Rotation", "Layer"];
const FULL_TURN = 360;

/**
 * Pure function. Rotation as 0 to 359.99.
 * @example turnDegrees(-90) // 270
 * @example turnDegrees(360) // 0
 */
export const turnDegrees = deg => round(((deg % FULL_TURN) + FULL_TURN) % FULL_TURN, 3);

/**
 * Query. Placement rows for board footprints of one kind.
 * @param {object} project
 * @param {'smd'|'tht'} kind
 * @returns {(string|number)[][]} rows in PNP_COLUMNS order, sorted by designator
 */
function placementRows(project, kind) {
  const custom = project.library?.footprints ?? {};
  return project.board.footprints
    .filter(f => footprintById(f.fp, custom).kind === kind)
    .sort((a, b) => naturalCompare(a.ref, b.ref))
    .map(f => [f.ref, f.value ?? "", f.fp, round(f.x, 4), round(-f.y, 4), turnDegrees(f.rot ?? 0), f.side === "bottom" ? "Bottom" : "Top"]);
}

/**
 * Query. Pick and place CSV of the surface-mount parts.
 * @param {object} project
 * @returns {string}
 * @example pickAndPlaceCsv({board: {footprints: [{ref: 'R1', value: '1k', fp: 'R_0603', x: 10, y: 5, rot: 90, side: 'top'}]}, library: {footprints: {}}}).split('\r\n')[1] // 'R1,1k,R_0603,10,-5,90,Top'
 */
export const pickAndPlaceCsv = project => toCsv(PNP_COLUMNS, placementRows(project, "smd"));

/**
 * Query. The same columns for the through-hole parts.
 * @param {object} project
 * @returns {string}
 * @example throughHoleCsv({board: {footprints: []}, library: {footprints: {}}}) // 'Designator,Value,Package,Mid X,Mid Y,Rotation,Layer\r\n'
 */
export const throughHoleCsv = project => toCsv(PNP_COLUMNS, placementRows(project, "tht"));
