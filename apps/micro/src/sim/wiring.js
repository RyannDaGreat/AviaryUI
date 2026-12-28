import {buildNets, fullProps, partDef} from "../parts/catalog.js";
import {MCU_PIN_NAMES, MCU_PIN_COUNT, LOGIC_THRESHOLD_VOLTS, VCC_VOLTS, V3V3_VOLTS} from "./constants.js";

/** Part type of the board that holds the MCU pins and the supply rails. */
const BOARD_TYPE = "uno";
/** Part type whose pins are only tie points (they do not count as connected devices). */
const BREADBOARD_TYPE = "breadboard";

/** Rails of the board in the order they claim a net: ground first, so a short resolves to the lower voltage. */
const RAIL_PINS = [["GND", 0, "GND"], ["GND2", 0, "GND"], ["3V3", V3V3_VOLTS, "3V3"], ["5V", VCC_VOLTS, "5V"]];

/**
 * Pure function. Index of an MCU pin name (D0..D13 -> 0..13, A0..A5 -> 14..19), or -1 for any other pin name.
 *
 * @param {string} name
 * @returns {number}
 *
 * @example mcuPinIndex("D13") // 13
 * @example mcuPinIndex("A0") // 14
 * @example mcuPinIndex("5V") // -1
 */
export function mcuPinIndex(name) {
  return MCU_PIN_NAMES.indexOf(name);
}

/**
 * Pure function. The netlist view the simulator needs: the nets, which net each part pin is on, where the rails and
 * MCU pins are, and structural problems (a rail shorted to another rail).
 *
 * @param {{parts: object[], wires: object[]}} circuit
 * @returns {{
 *   nets: object, netCount: number, entries: {part: object, props: object, net: (pin: string) => number}[],
 *   hasBoard: boolean, mcuNet: Int32Array, mcuPinsOnNet: number[][], fixedVolts: Float64Array, fixedLevel: Int8Array,
 *   warnings: {partId: string, text: string}[], terminalsOnNet: (net: number, exceptPartId: string) => number
 * }} `mcuNet[pin]` is the net of MCU pin `pin` (-1 without a board); `fixedVolts[net]` is a rail voltage or NaN;
 *   `fixedLevel[net]` is 1, 0 or -1 (no rail)
 *
 * @example
 * const w = buildWiring({parts: [{id: "uno", type: "uno", x: 0, y: 0, rot: 0, props: {}}], wires: []});
 * w.hasBoard // true
 * w.mcuNet[13] >= 0 // true
 */
export function buildWiring(circuit) {
  const nets = buildNets(circuit);
  const netCount = nets.nets.length;
  const entries = circuit.parts.map(part => ({part, props: fullProps(part), net: pin => nets.netOf(part.id, pin)}));
  const board = entries.find(entry => entry.part.type === BOARD_TYPE);
  const fixedVolts = new Float64Array(netCount).fill(NaN);
  const warnings = [];
  const mcuNet = new Int32Array(MCU_PIN_COUNT).fill(-1);
  const mcuPinsOnNet = Array.from({length: netCount}, () => []);
  if (board) {
    const railOwner = new Map();
    for (const [pin, volts, label] of RAIL_PINS) {
      const net = board.net(pin);
      if (Number.isNaN(fixedVolts[net])) { fixedVolts[net] = volts; railOwner.set(net, label); continue; }
      if (fixedVolts[net] !== volts) warnings.push({partId: board.part.id, text: `${label} is connected to ${railOwner.get(net)}: short circuit`});
    }
    MCU_PIN_NAMES.forEach((name, pin) => { mcuNet[pin] = board.net(name); mcuPinsOnNet[mcuNet[pin]].push(pin); });
  }
  const fixedLevel = Int8Array.from(fixedVolts, v => Number.isNaN(v) ? -1 : (v >= LOGIC_THRESHOLD_VOLTS ? 1 : 0));
  const deviceTerminals = new Map();
  for (const entry of entries) {
    if (entry.part.type === BREADBOARD_TYPE) continue;
    for (const pin of partDef(entry.part.type).pins(entry.props)) {
      const net = entry.net(pin.name);
      if (!deviceTerminals.has(net)) deviceTerminals.set(net, []);
      deviceTerminals.get(net).push(entry.part.id);
    }
  }
  /** Query. Number of device pins (not breadboard holes) on a net that belong to other parts than `exceptPartId`. */
  const terminalsOnNet = (net, exceptPartId) => (deviceTerminals.get(net) ?? []).filter(id => id !== exceptPartId).length;
  return {nets, netCount, entries, hasBoard: !!board, mcuNet, mcuPinsOnNet, fixedVolts, fixedLevel, warnings, terminalsOnNet};
}
