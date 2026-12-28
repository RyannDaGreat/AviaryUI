/**
 * The breadboard catalogue: which schematic symbols have a breadboard look, which pin goes in which hole, and how a part is placed.
 * Keyed by symbol id (src/core/symbols.js). Pure: runs in node and the browser.
 *
 * A placed part is stored as {uid, symbol, ref, value, footprint?, legs: [{pin, hole}], pose: {gx, gz, rot, span}, from?}.
 *   legs  one entry per leg in a hole; a pin may have two legs (a push button has two per side, joined inside).
 *   pose  how the part was put down: (gx, gz) is the top-left cell of its legs, rot is the counter-clockwise quarter turn in degrees
 *         (the same turn as partPoint in symbols.js), span is the leg spacing in pitches for parts whose legs bend.
 */
import {symbolById, allSymbols} from "../core/symbols.js";
import {cellHole, parseHole, railGx, DEFAULT_COLUMNS, GAP_PITCHES, ROW_GZ, usedHoles} from "./bbGeometry.js";

const ALL_ROTATIONS = Object.freeze([0, 90, 180, 270]);
const CHIP_ROTATIONS = Object.freeze([0, 180]);  // a chip must straddle the channel: a quarter turn would put its legs along the channel
const BUTTON_COLUMN_SPAN = 2;  // legs of a 6 mm push button are about 4.5 mm apart: the nearest hole spacing is 2 pitches
const TERMINAL_COLUMN_SPAN = 2;  // screw terminals have a 5.08 mm pitch: 2 pitches
const HEADER = /^Conn_01x(\d+)$/;
const STRADDLE_KINDS = new Set(["dip", "button"]);  // legs in both blocks: row e on one side of the channel and row f on the other
const DIP_FOOTPRINT = /^(?:DIP|SOIC)-(\d+)/;  // a SOIC chip also comes in a DIP version with the same pin numbers: that one is used on a breadboard
const SMD_FOOTPRINT = /^(SOT|TQFP|QFN|QFP|SOD|SMA|R_0|C_0|L_0)/;

/** Leg order left to right at rot 0 for three-leg rows, flat side facing the viewer (so a beginner sees the same order as on the data sheet). */
const ROW_ENTRIES = {
  Pot: {kind: "pot", row: ["1", "2", "3"]},
  SW_SPDT: {kind: "slide", row: ["1", "2", "3"]},
  Q_NPN: {kind: "to92", row: ["3", "1", "2"]},  // C B E
  Q_PNP: {kind: "to92", row: ["2", "1", "3"]},  // C B E
  Q_NMOS: {kind: "to92", row: ["2", "1", "3"]},  // S G D
  Q_PMOS: {kind: "to92", row: ["2", "1", "3"]},  // D G S
  REG_5V: {kind: "to220", row: ["1", "2", "3"]},  // IN GND OUT
  JACK_35: {kind: "jack", row: ["1", "2", "3"]},
  TERMINAL_2: {kind: "terminal", row: ["1", "2"], pitch: TERMINAL_COLUMN_SPAN},
  TERMINAL_3: {kind: "terminal", row: ["1", "2", "3"], pitch: TERMINAL_COLUMN_SPAN},
  TestPoint: {kind: "testpoint", row: ["1"]},
};

/** Two-leg parts whose legs bend to fit: the default spacing and the closest spacing in pitches. min comes from the body: a 6.3 mm resistor needs 7.62 mm between legs. */
const FLEX_ENTRIES = {
  R: {kind: "axial", look: "resistor", span: 4, min: 3},
  L: {kind: "axial", look: "inductor", span: 4, min: 3},
  FB: {kind: "axial", look: "ferrite", span: 4, min: 3},
  D: {kind: "axial", look: "diode", span: 4, min: 3},
  D_Zener: {kind: "axial", look: "diode", span: 4, min: 3},
  D_Schottky: {kind: "axial", look: "diode", span: 4, min: 3},
  Crystal: {kind: "crystal", span: 2, min: 2},  // the HC-49 can is 4.9 mm wide
  C: {kind: "ceramic", span: 2, min: 1},
  C_Pol: {kind: "electrolytic", span: 1, min: 1},
  LED: {kind: "led", span: 1, min: 1},
  Buzzer: {kind: "buzzer", span: 3, min: 1},
};

/** Parts with two flexible leads and a body that rests beside the board (battery holder, loudspeaker): each lead goes in any hole. */
const LEAD_ENTRIES = {Battery: {kind: "battery"}, Speaker: {kind: "speaker"}};

/**
 * Pure function. The catalogue entry of a symbol, or null when the symbol has no breadboard look.
 * @param {string} symbolId
 * @returns {{symbol: string, kind: string, look?: string, rots: number[], flex?: {span: number, min: number}, row?: string[], pitch?: number, free?: boolean, dip?: number}|null}
 * @example catalogueEntry('R').flex // {span: 4, min: 3}
 * @example catalogueEntry('TIMER_555').dip // 8
 * @example catalogueEntry('Conn_01x04').row // ['1', '2', '3', '4']
 * @example catalogueEntry('USB_C') // null
 */
export function catalogueEntry(symbolId) {
  if (FLEX_ENTRIES[symbolId]) { const {span, min, ...rest} = FLEX_ENTRIES[symbolId]; return {symbol: symbolId, ...rest, rots: ALL_ROTATIONS, flex: {span, min}}; }
  if (ROW_ENTRIES[symbolId]) return {symbol: symbolId, ...ROW_ENTRIES[symbolId], rots: ALL_ROTATIONS};
  if (LEAD_ENTRIES[symbolId]) return {symbol: symbolId, ...LEAD_ENTRIES[symbolId], rots: [0], free: true};
  if (symbolId === "SW_Push") return {symbol: symbolId, kind: "button", rots: CHIP_ROTATIONS};
  const header = HEADER.exec(symbolId);
  if (header) return {symbol: symbolId, kind: "header", row: Array.from({length: Number(header[1])}, (_, i) => String(i + 1)), rots: ALL_ROTATIONS};
  const symbol = knownSymbol(symbolId);
  const dip = symbol && DIP_FOOTPRINT.exec(symbol.footprint ?? "");
  if (dip && Number(dip[1]) === symbol.pins.length && symbol.pins.length % 2 === 0) return {symbol: symbolId, kind: "dip", dip: symbol.pins.length, rots: CHIP_ROTATIONS};
  return null;
}

/** Query. A symbol, or null for an id the library does not know (so a project that names a missing symbol gets a plain message later, not a crash here). @example knownSymbol('R').id // 'R' */
function knownSymbol(symbolId) {
  try { return symbolById(symbolId); } catch (error) { if (/^Unknown symbol/.test(error.message)) return null; throw error; }
}

/** Pure function. Whether a symbol can be put on a breadboard. @example isSupported('LED') // true */
export const isSupported = symbolId => catalogueEntry(symbolId) !== null;

/**
 * Pure function. Why a symbol cannot go on a breadboard, in plain words ("" when it can).
 * @example unsupportedReason('USB_C') // 'USB-C receptacle has no breadboard version: its contacts are tiny surface-mount pads. A small USB-C breakout board would plug in, but it is not in the parts list.'
 * @example unsupportedReason('MountingHole') // 'Mounting hole has no electrical connection, so it is left off the breadboard.'
 * @example unsupportedReason('R') // ''
 */
export function unsupportedReason(symbolId) {
  if (isSupported(symbolId)) return "";
  const symbol = knownSymbol(symbolId);
  if (!symbol) return `Symbol "${symbolId}" is not in the parts library, so it has no breadboard version.`;
  if (!symbol.pins.length) return `${symbol.name} has no electrical connection, so it is left off the breadboard.`;
  if (symbolId === "USB_C") return `${symbol.name} has no breadboard version: its contacts are tiny surface-mount pads. A small USB-C breakout board would plug in, but it is not in the parts list.`;
  if (/^Conn_02x/.test(symbolId)) return `${symbol.name} has two rows of pins side by side. Both rows would sit in the same strips and short each other out, so it has no breadboard version.`;
  if (symbol.pins.length > 20) return `${symbol.name} has ${symbol.pins.length} pins in a surface-mount package. It does not fit breadboard holes; use a development board that has legs.`;
  if (SMD_FOOTPRINT.test(symbol.footprint ?? "")) return `${symbol.name} only comes as a tiny surface-mount part, which does not fit breadboard holes. Use a breakout board for it.`;
  return `${symbol.name} has no breadboard version yet.`;
}

/**
 * Query. The parts the tray offers: every supported symbol, in library order.
 * @returns {{id: string, name: string, group: string, desc: string, ref: string}[]}
 * @example trayParts().some(p => p.id === 'TIMER_555') // true
 * @example trayParts().some(p => p.id === 'MCU_USB_44') // false
 */
export function trayParts() {
  return allSymbols().filter(s => isSupported(s.id)).map(s => ({id: s.id, name: s.name, group: s.group, desc: s.desc, ref: s.ref}));
}

/**
 * Pure function. Leg positions of a part in cells, before turning and moving: [{pin, dx, dz}] with dx in columns and dz in rows.
 * @param {object} entry from catalogueEntry
 * @param {number} span leg spacing in pitches (two-leg parts that bend)
 * @returns {{pin: string, dx: number, dz: number}[]}
 * @example baseOffsets(catalogueEntry('R'), 4) // [{pin: '1', dx: 0, dz: 0}, {pin: '2', dx: 4, dz: 0}]
 * @example baseOffsets(catalogueEntry('Q_NPN'), 1).map(o => o.pin).join('') // '312'
 * @example baseOffsets(catalogueEntry('TIMER_555'), 1).find(o => o.pin === '1') // {pin: '1', dx: 0, dz: 3}
 * @example baseOffsets(catalogueEntry('TIMER_555'), 1).find(o => o.pin === '8') // {pin: '8', dx: 0, dz: 0}
 */
export function baseOffsets(entry, span) {
  if (entry.flex) return [{pin: "1", dx: 0, dz: 0}, {pin: "2", dx: span, dz: 0}];
  if (entry.row) return entry.row.map((pin, i) => ({pin, dx: i * (entry.pitch ?? 1), dz: 0}));
  if (entry.kind === "button") return [{pin: "1", dx: 0, dz: 0}, {pin: "1", dx: 0, dz: GAP_PITCHES}, {pin: "2", dx: BUTTON_COLUMN_SPAN, dz: 0}, {pin: "2", dx: BUTTON_COLUMN_SPAN, dz: GAP_PITCHES}];
  if (entry.dip) {
    const n = entry.dip, half = n / 2;
    return Array.from({length: n}, (_, k) => { const pin = k + 1; return pin <= half ? {pin: String(pin), dx: pin - 1, dz: GAP_PITCHES} : {pin: String(pin), dx: n - pin, dz: 0}; });
  }
  throw new Error(`${entry.symbol} has legs that are placed one by one.`);
}

/**
 * Pure function. Turn leg offsets counter-clockwise by quarter turns (the turn partPoint uses, y down) and move them so the top-left corner is (0, 0).
 * @param {{pin: string, dx: number, dz: number}[]} offsets
 * @param {number} rot 0, 90, 180 or 270
 * @example turnOffsets([{pin: '1', dx: 0, dz: 0}, {pin: '2', dx: 4, dz: 0}], 90) // [{pin: '1', dx: 0, dz: 4}, {pin: '2', dx: 0, dz: 0}]
 * @example turnOffsets([{pin: '1', dx: 0, dz: 0}, {pin: '2', dx: 4, dz: 0}], 180) // [{pin: '1', dx: 4, dz: 0}, {pin: '2', dx: 0, dz: 0}]
 */
export function turnOffsets(offsets, rot) {
  const turns = (((rot / 90) % 4) + 4) % 4;
  const turned = offsets.map(({pin, dx, dz}) => {
    let [x, y] = [dx, dz];
    for (let i = 0; i < turns; i++) [x, y] = [y, -x];
    return {pin, dx: x, dz: y};
  });
  const minX = Math.min(...turned.map(o => o.dx)), minZ = Math.min(...turned.map(o => o.dz));
  return turned.map(o => ({pin: o.pin, dx: o.dx - minX, dz: o.dz - minZ}));
}

/** Pure function. The leg spacing to use: the asked one, kept at or above the part's closest spacing. @example effectiveSpan(catalogueEntry('R'), 1) // 3 */
export function effectiveSpan(entry, span) {
  return entry.flex ? Math.max(entry.flex.min, Math.round(span ?? entry.flex.span)) : 1;
}

/**
 * Pure function. In plain words why a cell has no hole.
 * @example whyNoHole(12, 8, 30) // 'in the middle channel'
 * @example whyNoHole(31, 5, 30) // 'past the end of the board'
 * @example whyNoHole(6, 0, 30) // 'in the gap between two groups of rail holes'
 */
export function whyNoHole(gx, gz, columns = DEFAULT_COLUMNS) {
  if (gx < 1 || gx > columns || gz < 0 || gz > 17) return "past the end of the board";
  if ([8, 9].includes(gz)) return "in the middle channel";
  if ([0, 1, 16, 17].includes(gz)) return "in the gap between two groups of rail holes";
  return "between the rows of holes";
}

/** Pure function. Name of a symbol pin for messages. @example pinLabel('Q_NPN', '1') // 'base (B)' */
export function pinLabel(symbolId, pin) {
  const names = {B: "base (B)", C: "collector (C)", E: "emitter (E)", G: "gate (G)", D: "drain (D)", S: "source (S)", A: "anode (A)", K: "cathode (K)", "+": "plus (+)", "-": "minus (-)"};
  const name = knownSymbol(symbolId)?.pins.find(p => p.num === pin)?.name ?? pin;
  return names[name] ?? (/^\d+$/.test(name) ? `pin ${name}` : `pin ${pin} (${name})`);
}

/**
 * Pure function. Place a part with one chosen leg on a grid cell. Parts with fixed leg patterns try each of their legs as the one at the cell until a legal spot is found,
 * so pointing at the lower row of a chip works as well as the upper row.
 *
 * @param {string} symbolId a catalogued symbol
 * @param {{gx: number, gz: number}} cell the cell under the pointer
 * @param {{rot?: number, span?: number, columns?: number}} [options]
 * @returns {{ok: true, legs: {pin: string, hole: string}[], pose: object, cells: object[]} | {ok: false, error: string, cells: object[]}}
 *   cells: [{pin, gx, gz}] where every leg would go (also when not ok, so a ghost can be drawn in red)
 * @example placeLegs('R', {gx: 5, gz: 5}, {rot: 0, span: 4}).legs // [{pin: '1', hole: 'c5'}, {pin: '2', hole: 'c9'}]
 * @example placeLegs('TIMER_555', {gx: 10, gz: 10}).legs.find(l => l.pin === '8') // {pin: '8', hole: 'e10'}
 * @example placeLegs('TIMER_555', {gx: 10, gz: 5}).ok // false
 * @example placeLegs('R', {gx: 35, gz: 5}).error // 'The first leg of the resistor would land past the end of the board, and there is no hole there.'
 * @example placeLegs('Battery', {gx: 3, gz: 1}).legs // [{pin: '1', hole: 'rail+T3'}, {pin: '2', hole: 'rail-T3'}]
 */
export function placeLegs(symbolId, cell, {rot = 0, span, columns = DEFAULT_COLUMNS} = {}) {
  const entry = catalogueEntry(symbolId);
  if (!entry) throw new Error(unsupportedReason(symbolId));
  if (entry.free) return placeLeads(symbolId, cell, columns);
  const turn = entry.rots.includes(rot) ? rot : entry.rots[0];
  const used = effectiveSpan(entry, span);
  const offsets = turnOffsets(baseOffsets(entry, used), turn);
  const order = offsets.map((o, i) => i).sort((a, b) => offsets[a].dz - offsets[b].dz || offsets[a].dx - offsets[b].dx);  // top-left leg first
  let first = null;
  for (const grab of order) {
    const base = {gx: cell.gx - offsets[grab].dx, gz: cell.gz - offsets[grab].dz};
    const cells = offsets.map(o => ({pin: o.pin, gx: base.gx + o.dx, gz: base.gz + o.dz}));
    const holes = cells.map(c => cellHole(c.gx, c.gz, columns));
    const missing = holes.findIndex(h => h === null);
    if (STRADDLE_KINDS.has(entry.kind) && base.gz !== ROW_GZ.e) { first ??= {ok: false, cells, error: `A ${knownSymbol(symbolId).name.toLowerCase()} has to straddle the middle channel, with one row of legs on each side.`}; continue; }
    if (missing < 0) return {ok: true, legs: cells.map((c, i) => ({pin: c.pin, hole: holes[i]})), pose: {gx: base.gx, gz: base.gz, rot: turn, span: used}, cells};
    first ??= {ok: false, cells, error: missingMessage(symbolId, cells[missing], missing, cells.length, columns)};
  }
  return first;
}

/** Pure function. The sentence for a leg that has no hole under it. @example missingMessage('R', {pin: '2', gx: 12, gz: 8}, 1, 2, 30) // 'The second leg of the resistor would land in the middle channel, and there is no hole there.' */
function missingMessage(symbolId, cell, index, count, columns) {
  const name = knownSymbol(symbolId).name.toLowerCase();
  const which = count === 2 ? ["first", "second"][index] : pinLabel(symbolId, cell.pin);
  return `The ${which} leg of the ${name} would land ${whyNoHole(cell.gx, cell.gz, columns)}, and there is no hole there.`;
}

/**
 * Pure function. A battery or loudspeaker: the first lead goes in the clicked hole. On a rail the other lead goes in the matching hole of the other rail of that edge
 * (+ with -), so a battery plugs in across the rails; on a strip it goes in the next column.
 * @example placeLeads('Battery', {gx: 3, gz: 1}, 30).legs // [{pin: '1', hole: 'rail+T3'}, {pin: '2', hole: 'rail-T3'}]
 * @example placeLeads('Battery', {gx: 5, gz: 5}, 30).legs // [{pin: '1', hole: 'c5'}, {pin: '2', hole: 'c6'}]
 */
export function placeLeads(symbolId, cell, columns = DEFAULT_COLUMNS) {
  const here = cellHole(cell.gx, cell.gz, columns), pose = {gx: cell.gx, gz: cell.gz, rot: 0, span: 1};
  if (!here) return {ok: false, cells: [{pin: "1", gx: cell.gx, gz: cell.gz}], error: `The first lead would land ${whyNoHole(cell.gx, cell.gz, columns)}, and there is no hole there.`};
  const h = parseHole(here);
  let holes;
  if (h.kind === "rail") {
    const edge = h.rail[1];
    holes = [`rail+${edge}${h.index}`, `rail-${edge}${h.index}`];
    pose.gx = railGx(h.index); pose.gz = h.gz;
  } else {
    const next = cellHole(h.gx + 1, h.gz, columns);
    if (!next) return {ok: false, cells: [{pin: "1", gx: h.gx, gz: h.gz}], error: `The second lead would land past the end of the board, and there is no hole there.`};
    holes = [here, next];
  }
  const legs = [{pin: "1", hole: holes[0]}, {pin: "2", hole: holes[1]}];
  const cells = legs.map(l => { const p = parseHole(l.hole); return {pin: l.pin, gx: p.gx, gz: p.gz}; });
  return {ok: true, legs, pose, cells};
}

/**
 * Pure function. Whether a set of legs can go into the board now: every hole free (a hole takes one lead).
 * @param {{parts?: object[], wires?: object[]}} breadboard
 * @param {{pin: string, hole: string}[]} legs
 * @param {string} [ignoreUid] a part or wire that is being moved (its own holes do not count)
 * @returns {string[]} plain-words problems; empty when the placement is fine
 * @example checkPlacement({parts: [{uid: 'p', ref: 'R1', legs: [{pin: '1', hole: 'c5'}]}], wires: []}, [{pin: '1', hole: 'c5'}]) // ['Hole c5 is taken by a leg of R1. A hole holds one leg.']
 * @example checkPlacement({parts: [], wires: []}, [{pin: '1', hole: 'c5'}]) // []
 */
export function checkPlacement(breadboard, legs, ignoreUid = null) {
  const used = usedHoles(breadboard);
  return legs.filter(l => used.has(l.hole) && used.get(l.hole).uid !== ignoreUid).map(l => `Hole ${l.hole} is taken by ${used.get(l.hole).what}. A hole holds one leg.`);
}

/**
 * Pure function. Which rotations a symbol allows. @example allowedRotations('TIMER_555') // [0, 180]
 * @example allowedRotations('R') // [0, 90, 180, 270]
 */
export const allowedRotations = symbolId => [...(catalogueEntry(symbolId)?.rots ?? [0])];
