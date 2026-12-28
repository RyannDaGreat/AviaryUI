/**
 * Breadboard to schematic: a tidy sheet with the parts on a grid, every pin on a short wire stub that ends in a net label or a power symbol.
 * Pure: runs in node and the browser. Checks its own work: the sheet it makes must give the same pin groups as the breadboard, or it throws.
 */
import {symbolById, partPoint, pinSide} from "../core/symbols.js";
import {buildNetlist} from "../core/netlist.js";
import {naturalCompare, newSchematic} from "../core/model.js";
import {newId} from "../core/geom.js";
import {analyzeBreadboard, isSupplyName} from "./bbNets.js";

const STUB = 10;  // schematic units (one grid square): the wire from a pin to its label or power symbol
const SIDE_ROOM = 60;  // units of free space left and right of a symbol: pin labels and the value text sit there
const VERTICAL_ROOM = 40;  // units above and below: labels of top and bottom pins run up or down
const ROW_WIDTH = 700;  // units: a row of parts about as wide as the sheet area at the default zoom, so the sheet reads without scrolling sideways
const SHEET_GAP = 100;  // units between an existing sheet and the new parts added under it
const SNAP = 10;  // the schematic grid
const DIRECTION = {L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1]};
const LABEL_TURN = {R: 0, L: 180, T: 90, B: 270};  // label text direction (degrees counter-clockwise) for a stub that leaves this way
const GROUND_TURN = {B: 0, R: 90, T: 180, L: 270};  // a ground symbol hangs along the stub: its bars face away from the part
const SUPPLY_TURN = {T: 0, L: 90, B: 180, R: 270};

/** Pure function. A number rounded to the grid. @example snapGrid(14) // 10 */
const snapGrid = v => Math.round(v / SNAP) * SNAP;

/**
 * Pure function. The pin groups of a netlist as sorted text, so two netlists can be compared: ["C1.1 R1.1", "R1.2", ...].
 * @param {{nets: {pins: {ref: string, num: string}[]}[]}} netlist from buildNetlist or {nets} from analyzeBreadboard
 * @returns {string[]}
 * @example pinPartition({nets: [{pins: [{ref: 'R1', num: '1'}, {ref: 'C1', num: '2'}]}, {pins: [{ref: 'R1', num: '2'}]}]}) // ['C1.2 R1.1', 'R1.2']
 */
export function pinPartition(netlist) {
  return netlist.nets.map(n => n.pins.map(p => `${p.ref}.${p.num}`).sort(naturalCompare).join(" ")).sort(naturalCompare);
}

/**
 * Pure function. Where each part goes on the sheet, in the order IC first then by reference, in rows.
 * @param {{ref: string, symbol: string}[]} parts
 * @param {number} startY top of the first row
 * @returns {Map<string, {x: number, y: number}>} ref -> centre of the symbol on the sheet (on the 10-unit grid)
 * @example [...gridPlaces([{ref: 'R1', symbol: 'R'}, {ref: 'R2', symbol: 'R'}], 0).values()].map(p => p.x) // [70, 200]
 */
export function gridPlaces(parts, startY = 0) {
  const ordered = [...parts].sort((a, b) => Number(Boolean(symbolById(b.symbol).ic)) - Number(Boolean(symbolById(a.symbol).ic)) || naturalCompare(a.ref, b.ref));
  const places = new Map();
  let x = 0, y = startY, rowHeight = 0;
  for (const part of ordered) {
    const b = symbolById(part.symbol).bounds, width = b.x2 - b.x1 + 2 * SIDE_ROOM, height = b.y2 - b.y1 + 2 * VERTICAL_ROOM;
    if (x > 0 && x + width > ROW_WIDTH) { x = 0; y += rowHeight; rowHeight = 0; }
    places.set(part.ref, {x: snapGrid(x + SIDE_ROOM - b.x1), y: snapGrid(y + VERTICAL_ROOM - b.y1)});
    x += width;
    rowHeight = Math.max(rowHeight, height);
  }
  return places;
}

/**
 * Pure function. The wire points and the end marker for one pin: a stub that ends in a power symbol (supply nets) or a net label, or a no-connect.
 * @param {number[]} point pin position [x, y] on the sheet
 * @param {string} side which way the stub leaves: 'L', 'R', 'T' or 'B'
 * @param {string} net net name
 * @param {boolean} alone true when no other pin is on the net
 * @returns {{wire: number[][]|null, label?: object, power?: object, noconnect?: object}}
 * @example pinStub([100, 100], 'B', 'GND', false).power // {net: 'GND', x: 100, y: 110, rot: 0}
 * @example pinStub([100, 100], 'T', '+5V', false).power // {net: '+5V', x: 100, y: 90, rot: 0}
 * @example pinStub([100, 100], 'R', 'NET1', false).label // {name: 'NET1', x: 110, y: 100, rot: 0}
 * @example pinStub([100, 100], 'R', 'NET1', true) // {wire: null, noconnect: {x: 100, y: 100}}
 */
export function pinStub(point, side, net, alone) {
  const [x, y] = point, [dx, dy] = DIRECTION[side];
  if (alone && !isSupplyName(net)) return {wire: null, noconnect: {x, y}};
  const end = [x + dx * STUB, y + dy * STUB];
  if (!isSupplyName(net)) return {wire: [point, end], label: {name: net, x: end[0], y: end[1], rot: LABEL_TURN[side]}};
  if (net === "GND") return {wire: [point, end], power: {net, x: end[0], y: end[1], rot: GROUND_TURN[side]}};
  return {wire: [point, end], power: {net, x: end[0], y: end[1], rot: SUPPLY_TURN[side]}};  // along the stub; a riser or sideways bend could touch the next pin
}

/**
 * Pure function. Make a schematic from a breadboard. Parts keep their place when `existing` already has a part with the same reference and symbol
 * (then they also keep their uid), other parts are added in a tidy grid; all wiring is rebuilt from the breadboard.
 *
 * @param {{parts: object[], wires: object[], columns?: number}} breadboard
 * @param {object} [existing] a schematic whose part positions to reuse
 * @returns {{parts: object[], wires: object[], labels: object[], powers: object[], noconnects: object[], texts: object[]}}
 * @throws {Error} when the sheet it made does not have the same pin groups as the breadboard (a bug, reported loudly)
 * @example schematicFromBreadboard({wires: [], parts: [{uid: 'a', ref: 'R1', symbol: 'R', value: '10k', legs: [{pin: '1', hole: 'c5'}, {pin: '2', hole: 'c9'}]}]}).noconnects.length // 2
 */
export function schematicFromBreadboard(breadboard, existing = null) {
  const {nets, pinNet} = analyzeBreadboard(breadboard);
  const sizeOf = new Map(nets.map(n => [n.name, n.pins.length]));
  const kept = new Map((existing?.parts ?? []).map(p => [`${p.ref}|${p.symbol}`, p]));
  const fresh = [];
  for (const bp of breadboard.parts) if (!kept.has(`${bp.ref}|${bp.symbol}`)) fresh.push(bp);
  const lowest = Math.max(...(existing?.parts ?? []).map(p => p.y + symbolById(p.symbol).bounds.y2), -SHEET_GAP);
  const places = gridPlaces(fresh, existing?.parts.length ? lowest + SHEET_GAP : 0);

  const sheet = {...newSchematic(), texts: [...(existing?.texts ?? [])]};
  for (const bp of breadboard.parts) {
    const symbol = symbolById(bp.symbol), old = kept.get(`${bp.ref}|${bp.symbol}`);
    const at = old ? {x: old.x, y: old.y} : places.get(bp.ref);
    const part = {uid: old?.uid ?? newId("p"), symbol: bp.symbol, ref: bp.ref, value: bp.value ?? symbol.value, footprint: bp.footprint ?? old?.footprint ?? symbol.footprint, x: at.x, y: at.y, rot: old?.rot ?? 0};
    if (old?.mirror) part.mirror = true;
    if (old?.fieldOffset) part.fieldOffset = old.fieldOffset;
    sheet.parts.push(part);
    for (const pin of symbol.pins) {
      const point = partPoint([pin.x, pin.y], part);
      if (point.some(v => v % SNAP !== 0)) throw new Error(`Pin ${pin.num} of ${bp.ref} would not sit on the 10-unit grid at ${point.join(", ")}.`);
      const net = pinNet.get(`${bp.uid}:${pin.num}`);
      const stub = pinStub(point, pinSide(pin.side, part), net, sizeOf.get(net) === 1);
      if (stub.wire) sheet.wires.push({uid: newId("w"), pts: stub.wire});
      if (stub.label) sheet.labels.push({uid: newId("l"), ...stub.label});
      if (stub.power) sheet.powers.push({uid: newId("v"), ...stub.power});
      if (stub.noconnect) sheet.noconnects.push({uid: newId("n"), ...stub.noconnect});
    }
  }
  const made = pinPartition(buildNetlist(sheet)), wanted = pinPartition({nets});
  if (JSON.stringify(made) !== JSON.stringify(wanted)) throw new Error(`The schematic made from the breadboard does not match its wiring (a bug in the breadboard module). Wanted ${wanted.join(" | ")} but made ${made.join(" | ")}.`);
  return sheet;
}
