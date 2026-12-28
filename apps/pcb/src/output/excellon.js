/**
 * Excellon 2 drill files (metric, decimal coordinates, absolute), the format every board house reads. One file for plated holes
 * (vias and plated pad holes) and one for unplated holes. A slot is a routed slot written the KiCad way: "X1Y1G85X2Y2" with the
 * tool of the slot's width. Excellon y points up like Gerber y, so the file gets Y = -y.
 */
import {drillList} from "../core/primitives.js";
import {copperLayers} from "../core/model.js";
import {round} from "../core/geom.js";
import {SOFTWARE} from "./gerber.js";

const COORD_DIGITS = 4;  // decimals of a coordinate (0.0001 mm): enough for every position the editor produces

/**
 * Pure function. A coordinate as short decimal text that always has a decimal point (a reader treats "24" as 0.024 when it assumes
 * an implied decimal point), no trailing zeros.
 * @example decimal(1.2) // '1.2'
 * @example decimal(24) // '24.0'
 * @example decimal(-0) // '0.0'
 */
export const decimal = v => { const text = String(round(v, COORD_DIGITS) + 0); return text.includes(".") ? text : `${text}.0`; };

/** Pure function. A tool definition. @example toolLine(1, 0.3) // 'T1C0.3' @example toolLine(2, 1) // 'T2C1.0' */
export const toolLine = (index, diameter) => `T${index}C${decimal(diameter)}`;

/**
 * Pure function. Group holes by tool diameter, smallest tool first, numbered from T1.
 * @param {{d: number}[]} holes
 * @returns {{index: number, d: number, holes: object[]}[]}
 * @example toolTable([{d: 0.8}, {d: 0.3}, {d: 0.8}]).map(t => [t.index, t.d, t.holes.length]) // [[1, 0.3, 1], [2, 0.8, 2]]
 */
export function toolTable(holes) {
  const diameters = [...new Set(holes.map(h => round(h.d, COORD_DIGITS)))].sort((a, b) => a - b);
  return diameters.map((d, k) => ({index: k + 1, d, holes: holes.filter(h => round(h.d, COORD_DIGITS) === d)}));
}

/** Pure function. The coordinate words of a hole or the two ends of a slot. @example holeLine({x: 1, y: 2}) // 'X1.0Y-2.0' */
export function holeLine(h) {
  const at = (x, y) => `X${decimal(x)}Y${decimal(-y)}`;
  return h.slot ? `${at(h.x, h.y)}G85${at(h.slot.x2, h.slot.y2)}` : at(h.x, h.y);
}

/**
 * Pure function. One Excellon file.
 * @param {object[]} holes from drillList (all the same plating)
 * @param {{plated: boolean, layerCount: number, date: string}} info
 * @returns {string}
 * @example drillText([{x: 1, y: 2, d: 0.3, plated: true}], {plated: true, layerCount: 2, date: 'D'}).includes('T1C0.3') // true
 */
export function drillText(holes, {plated, layerCount, date}) {
  const tools = toolTable(holes);
  const function_ = plated ? `Plated,1,${layerCount},PTH` : `NonPlated,1,${layerCount},NPTH`;
  const head = [
    "M48", `; DRILL file {${SOFTWARE.name} ${SOFTWARE.version}} date ${date}`, "; FORMAT={-:-/ absolute / metric / decimal}",
    `; #@! TF.CreationDate,${date}`, `; #@! TF.GenerationSoftware,${SOFTWARE.vendor},${SOFTWARE.name},${SOFTWARE.version}`, `; #@! TF.FileFunction,${function_}`,
    "FMAT,2", "METRIC,TZ", ...tools.map(t => toolLine(t.index, t.d)), "%", "G90", "G05",
  ];
  const body = tools.flatMap(t => [`T${t.index}`, ...t.holes.map(holeLine)]);
  return [...head, ...body, "M30", ""].join("\n");
}

/**
 * Query. The two drill files of a board.
 * @param {object} board
 * @param {object[]} pads from placedPads
 * @param {{name?: string, date?: string}} [options]
 * @returns {Record<string, string>} {`<name>-PTH.drl`, `<name>-NPTH.drl`}
 * @example Object.keys(exportDrills({layers: 2, vias: []}, [], {name: 'x'})) // ['x-PTH.drl', 'x-NPTH.drl']
 */
export function exportDrills(board, pads, options = {}) {
  const {name = "board", date = new Date().toISOString().replace("Z", "+00:00")} = options;
  const holes = drillList(board, pads), layerCount = copperLayers(board).length;
  return {
    [`${name}-PTH.drl`]: drillText(holes.filter(h => h.plated), {plated: true, layerCount, date}),
    [`${name}-NPTH.drl`]: drillText(holes.filter(h => !h.plated), {plated: false, layerCount, date}),
  };
}
