/**
 * Bill of materials. One line per distinct (value, footprint); the designators of a line are sorted naturally (R2 before R10)
 * and joined in one cell. Parts come from the schematic. A footprint placed on the board without a schematic part is listed too,
 * except footprints whose pads are all unplated holes (mounting holes): nothing is bought for those.
 */
import {naturalCompare} from "../core/model.js";
import {footprintById} from "../core/footprints.js";
import {symbolById} from "../core/symbols.js";
import {toCsv} from "./csv.js";

export const BOM_COLUMNS = ["Designator", "Value", "Footprint", "Qty", "Description"];

/**
 * Query. The things to buy: {ref, value, footprint, description} for each schematic part with a footprint, then for each
 * board footprint that has no schematic part and at least one plated or SMD pad.
 * @param {object} project
 * @returns {{ref: string, value: string, footprint: string, description: string}[]}
 * @example buyList({schematic: {parts: [{uid: 'a', symbol: 'R', ref: 'R1', value: '10k', footprint: 'R_0603'}]}, board: {footprints: []}, library: {footprints: {}}})[0].footprint // 'R_0603'
 */
export function buyList(project) {
  const custom = project.library?.footprints ?? {};
  const parts = project.schematic?.parts ?? [];
  const known = new Set(parts.map(p => p.uid));
  const fromSchematic = parts.filter(p => p.footprint).map(p => ({ref: p.ref, value: p.value ?? "", footprint: p.footprint, description: symbolById(p.symbol).desc ?? ""}));
  const boardOnly = (project.board?.footprints ?? []).filter(f => !known.has(f.part)).map(f => ({f, fp: footprintById(f.fp, custom)})).filter(({fp}) => fp.pads.some(p => !p.npth));
  return [...fromSchematic, ...boardOnly.map(({f, fp}) => ({ref: f.ref, value: f.value ?? "", footprint: f.fp, description: fp.desc ?? ""}))];
}

/**
 * Pure function. Group a buy list by (value, footprint), sorted by first designator.
 * @param {{ref: string, value: string, footprint: string, description: string}[]} items
 * @returns {{refs: string[], value: string, footprint: string, description: string}[]}
 * @example groupItems([{ref: 'R10', value: '1k', footprint: 'R_0603', description: ''}, {ref: 'R2', value: '1k', footprint: 'R_0603', description: ''}])[0].refs // ['R2', 'R10']
 */
export function groupItems(items) {
  const groups = new Map();
  for (const item of items) {
    const key = JSON.stringify([item.value, item.footprint]);
    if (!groups.has(key)) groups.set(key, {refs: [], value: item.value, footprint: item.footprint, description: item.description});
    groups.get(key).refs.push(item.ref);
  }
  const list = [...groups.values()];
  for (const g of list) g.refs.sort(naturalCompare);
  return list.sort((a, b) => naturalCompare(a.refs[0], b.refs[0]));
}

/**
 * Query. The BOM as CSV text (columns Designator, Value, Footprint, Qty, Description).
 * @param {object} project
 * @returns {string}
 * @example bomCsv({schematic: {parts: [{uid: 'a', symbol: 'R', ref: 'R1', value: '10k', footprint: 'R_0603'}, {uid: 'b', symbol: 'R', ref: 'R2', value: '10k', footprint: 'R_0603'}]}, board: {footprints: []}, library: {footprints: {}}}).split('\r\n')[1] // '"R1, R2",10k,R_0603,2,Resistor'
 */
export const bomCsv = project => toCsv(BOM_COLUMNS, groupItems(buyList(project)).map(g => [g.refs.join(", "), g.value, g.footprint, g.refs.length, g.description]));
