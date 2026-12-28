/**
 * The circuit a breadboard makes: which part pins are joined, what each joined group is called, and what looks wrong.
 * Pure: runs in node and the browser.
 */
import {symbolById} from "../core/symbols.js";
import {naturalCompare} from "../core/model.js";
import {holeNets, DEFAULT_COLUMNS} from "./bbGeometry.js";

const DEFAULT_SUPPLY = "+5V";  // a + rail with no battery on the board: assume the usual 5 V supply (USB or a regulator)
const GROUND = "GND";
const VOLTAGE = /^(\d+)(?:V(\d+)|\.(\d+)V?|V)?$/;

/**
 * Pure function. The supply net name for a battery value: "9V" is "+9V", "3.3V" and "3V3" are "+3V3". Null when the text is no voltage.
 * @example supplyNameFromValue('9V') // '+9V'
 * @example supplyNameFromValue('3.3V') // '+3V3'
 * @example supplyNameFromValue('3V3') // '+3V3'
 * @example supplyNameFromValue('12 V') // '+12V'
 * @example supplyNameFromValue('AA pack') // null
 */
export function supplyNameFromValue(text) {
  const m = VOLTAGE.exec(String(text ?? "").replace(/\s+/g, "").toUpperCase());
  if (!m) return null;
  const decimals = m[2] ?? m[3];
  return decimals ? `+${m[1]}V${decimals}` : `+${m[1]}V`;
}

/**
 * Pure function. Whether a net name is a supply or ground (these become power symbols, not labels).
 * @example isSupplyName('+5V') // true
 * @example isSupplyName('GND') // true
 * @example isSupplyName('NET1') // false
 */
export const isSupplyName = name => name === GROUND || /^\+\d/.test(name);

/** Pure function. Letters and digits only, for a net name made from a pin name. @example cleanNetWord('V+') // 'V' */
export const cleanNetWord = text => String(text).replace(/[^A-Za-z0-9]+/g, "");

/**
 * Pure function. Look at the wiring: the nets, their names, and plain-words warnings.
 *
 * @param {{parts: object[], wires: object[], columns?: number}} breadboard
 * @returns {{nets: {name: string, holes: string[], pins: {ref: string, num: string, uid: string}[], strips: string[]}[], pinNet: Map<string, string>, warnings: string[]}}
 *   nets: one per group of joined holes that has at least one part pin, ordered by the first pin's reference. pinNet maps `uid:pin` to the net name.
 *   Net names: GND for a battery minus or a - rail; the battery's voltage (+9V) for its plus or a + rail ("+5V" when no battery is on the board);
 *   `U1_OUT` style for a net that touches a chip pin; else NET1, NET2 ...
 * @example analyzeBreadboard({parts: [], wires: []}).nets // []
 * @example const bb = {wires: [], parts: [{uid: 'a', ref: 'R1', symbol: 'R', legs: [{pin: '1', hole: 'c5'}, {pin: '2', hole: 'c9'}]}, {uid: 'b', ref: 'C1', symbol: 'C', legs: [{pin: '1', hole: 'a5'}, {pin: '2', hole: 'a12'}]}]};
 *   analyzeBreadboard(bb).nets.map(n => n.pins.map(p => p.ref + '.' + p.num).join(' ')) // ['C1.1 R1.1', 'C1.2', 'R1.2']
 */
export function analyzeBreadboard(breadboard) {
  const columns = breadboard.columns ?? DEFAULT_COLUMNS;
  const joined = holeNets(breadboard);
  const groups = new Map();
  const group = hole => { const key = joined.keyOf(hole); if (!groups.has(key)) groups.set(key, {pins: [], holes: new Set(), anyHole: hole}); return groups.get(key); };
  const warnings = [];
  for (const part of breadboard.parts) {
    const seen = new Set();
    for (const leg of part.legs) {
      group(leg.hole).holes.add(leg.hole);
      if (!seen.has(leg.pin)) { seen.add(leg.pin); group(leg.hole).pins.push({uid: part.uid, ref: part.ref, num: leg.pin, symbol: part.symbol}); }
    }
  }
  for (const wire of breadboard.wires) { group(wire.a).holes.add(wire.a); group(wire.b).holes.add(wire.b); }
  const batteries = breadboard.parts.filter(p => p.symbol === "Battery").sort((a, b) => naturalCompare(a.ref, b.ref));
  const supply = batteries.map(b => supplyNameFromValue(b.value)).find(Boolean) ?? (batteries.length ? "VCC" : DEFAULT_SUPPLY);

  const result = [];
  for (const g of groups.values()) {
    if (!g.pins.length) continue;
    g.pins.sort((a, b) => naturalCompare(a.ref, b.ref) || naturalCompare(a.num, b.num));
    const strips = joined.stripsOf(g.anyHole);
    const flags = {
      minus: g.pins.some(p => p.symbol === "Battery" && p.num === "2"), rail_minus: strips.some(s => /^rail-/.test(s)),
      plus: g.pins.some(p => p.symbol === "Battery" && p.num === "1"), rail_plus: strips.some(s => /^rail\+/.test(s)),
    };
    const ownSupply = g.pins.filter(p => p.symbol === "Battery" && p.num === "1").map(p => supplyNameFromValue(breadboard.parts.find(b => b.uid === p.uid).value)).find(Boolean) ?? supply;
    const grounded = flags.minus || flags.rail_minus, powered = flags.plus || flags.rail_plus;
    if (grounded && powered) warnings.push(`The + and - of the supply are joined (${g.pins.slice(0, 3).map(p => `${p.ref} pin ${p.num}`).join(", ")} touch the same strips). That is a short circuit: a battery would get hot.`);
    let name = grounded ? GROUND : powered ? ownSupply : null;
    if (!name) { const chip = g.pins.find(p => symbolById(p.symbol).ic); const pinName = chip ? cleanNetWord(symbolById(chip.symbol).pins.find(p => p.num === chip.num)?.name ?? "") : ""; name = chip && pinName && !/^\d+$/.test(pinName) ? `${chip.ref}_${pinName}` : null; }
    result.push({name, holes: [...g.holes], pins: g.pins, strips});
  }
  result.sort((a, b) => naturalCompare(a.pins[0].ref, b.pins[0].ref) || naturalCompare(a.pins[0].num, b.pins[0].num));
  const taken = new Set(result.map(n => n.name).filter(Boolean)), pinNet = new Map();
  let auto = 0;
  for (const net of result) {
    if (!net.name) { do { auto += 1; } while (taken.has(`NET${auto}`)); net.name = `NET${auto}`; taken.add(net.name); }
  }
  const counts = new Map();
  for (const net of result) { const n = (counts.get(net.name) ?? 0) + 1; counts.set(net.name, n); if (n > 1) net.name = `${net.name}_${n}`; }
  for (const net of result) for (const pin of net.pins) pinNet.set(`${pin.uid}:${pin.num}`, net.name);

  for (const part of breadboard.parts) {
    const pins = symbolById(part.symbol).pins;
    if (part.symbol !== "Battery" && pins.length === 2 && pinNet.get(`${part.uid}:1`) === pinNet.get(`${part.uid}:2`)) warnings.push(`${part.ref} has both legs in the same strip, so it is shorted out and does nothing.`);
  }
  const twice = new Map();
  for (const part of breadboard.parts) for (const leg of part.legs) twice.set(leg.hole, [...(twice.get(leg.hole) ?? []), part.ref]);
  for (const [hole, refs] of twice) if (refs.length > 1) warnings.push(`Hole ${hole} holds legs of ${refs.join(" and ")}. A hole holds one leg.`);
  return {nets: result, pinNet, warnings};
}

/**
 * Pure function. The nets of a breadboard (see analyzeBreadboard for the naming rules).
 * @param {{parts: object[], wires: object[]}} breadboard
 * @returns {{name: string, holes: string[], pins: {ref: string, num: string}[]}[]}
 * @example netsFromBreadboard({parts: [{uid: 'a', ref: 'R1', symbol: 'R', legs: [{pin: '1', hole: 'c5'}, {pin: '2', hole: 'c9'}]}], wires: [{uid: 'w', a: 'a5', b: 'rail-T3'}]}).map(n => n.name) // ['GND', 'NET1']
 */
export const netsFromBreadboard = breadboard => analyzeBreadboard(breadboard).nets;
