/**
 * Wiring helpers shared by the demo circuits: wire colours, the power rails, and the LED-with-resistor unit.
 * Breadboard facts used here (see parts/catalog.js): a hole "e5" is row e, column 5. Rows a-e and f-j are two halves split
 * by the centre channel; the rails run along the top (T+, T-) and the bottom (B-, B+). Rail holes have no column 6, 12, 18, 24, 30.
 */
import {WIRE_COLORS} from "../parts/catalog.js";
import {plug, wire} from "../sim/circuitBuilder.js";

/** Wire colour by job: red for 5V, black for GND, the others tell signals apart. */
export const COLOR = {
  power: WIRE_COLORS[0], blue: WIRE_COLORS[1], green: WIRE_COLORS[2], yellow: WIRE_COLORS[3],
  ground: WIRE_COLORS[4], purple: WIRE_COLORS[5], orange: WIRE_COLORS[6], white: WIRE_COLORS[7],
};

/** The rail holes of every 6th column do not exist (a gap between groups of five). */
const RAIL_GAP_PERIOD = 6;
/** The power rails are fed from the Uno next to its 5V and GND pins, then joined to the bottom rails at the left edge (columns 1 and 2). */
const FEED_5V_COLUMN = 13;
const FEED_GND_COLUMN = 15;
const BRIDGE_PLUS_COLUMN = 1;
const BRIDGE_MINUS_COLUMN = 2;
/** The lowest column parts may use, so the left-edge bridge wires stay clear. */
export const FIRST_FREE_COLUMN = 3;

/**
 * Pure function. The number in a hole name.
 *
 * @param {string} hole - "e5", "a12"
 * @returns {number}
 *
 * @example holeColumn("e5") // 5
 * @example holeColumn("a12") // 12
 */
export const holeColumn = hole => Number(hole.slice(1));

/**
 * Pure function. Name of the rail hole nearest to a column (a column without a rail hole uses its left neighbour).
 *
 * @param {string} rail - "T+", "T-", "B-" or "B+"
 * @param {number} column
 * @returns {string}
 *
 * @example railHole("B-", 10) // "B-10"
 * @example railHole("B+", 24) // "B+23"
 */
export const railHole = (rail, column) => `${rail}${column % RAIL_GAP_PERIOD === 0 ? column - 1 : column}`;

/**
 * Pure function. Adds [from, to, colour?] wires, written as pin references ("uno.D8", "bb.c5").
 *
 * @param {{parts: object[], wires: object[]}} circuit
 * @param {[string, string, string?][]} list
 * @returns {{parts: object[], wires: object[]}}
 *
 * @example addWires(createStandardBoard(), [["uno.D8", "bb.c5", COLOR.blue]]).wires.length // 1
 */
export const addWires = (circuit, list) => list.reduce((c, [from, to, color]) => wire(c, from, to, color), circuit);

/**
 * Pure function. Wires a breadboard hole to the nearest hole of a rail in the same column.
 *
 * @param {{parts: object[], wires: object[]}} circuit
 * @param {string} hole - "a10"
 * @param {string} rail - "B-" or "B+"
 * @returns {{parts: object[], wires: object[]}}
 *
 * @example railWire(createStandardBoard(), "a10", "B-").wires[0].color // black
 */
export function railWire(circuit, hole, rail) {
  const color = rail.endsWith("+") ? COLOR.power : COLOR.ground;
  return wire(circuit, `bb.${hole}`, `bb.${railHole(rail, holeColumn(hole))}`, color);
}

/**
 * Pure function. Feeds the breadboard rails from the Uno: 5V to T+ and GND to T- (straight down, short), then two wires at the
 * left edge carry them to B+ and B-. Parts then reach power through short wires on the lower rows.
 *
 * @param {{parts: object[], wires: object[]}} circuit
 * @param {{fiveVolt?: boolean}} [options] - set fiveVolt false when nothing needs 5V
 * @returns {{parts: object[], wires: object[]}}
 *
 * @example addPowerRails(createStandardBoard()).wires.map(w => w.color).join() // ["#222222", "#222222", "#d94141", "#d94141"]  (GND feed, GND bridge, 5V feed, 5V bridge)
 */
export function addPowerRails(circuit, {fiveVolt = true} = {}) {
  const feeds = [["uno.GND2", `bb.${railHole("T-", FEED_GND_COLUMN)}`, COLOR.ground], [`bb.T-${BRIDGE_MINUS_COLUMN}`, `bb.B-${BRIDGE_MINUS_COLUMN}`, COLOR.ground]];
  if (fiveVolt) feeds.push(["uno.5V", `bb.${railHole("T+", FEED_5V_COLUMN)}`, COLOR.power], [`bb.T+${BRIDGE_PLUS_COLUMN}`, `bb.B+${BRIDGE_PLUS_COLUMN}`, COLOR.power]);
  return addWires(circuit, feeds);
}

/**
 * Pure function. An LED behind a resistor on the lower half: the resistor lies on row a from column `col` to `col + span`, the
 * LED sits on the same column group as the resistor's far leg, its cathode goes to the B- rail. The signal wire lands on row c of `col`.
 *
 * @param {{parts: object[], wires: object[]}} circuit
 * @param {{id: string, color: string, col: number, pin: string, span?: number, ledRow?: string, ohms?: number}} spec
 *   `pin` is the Uno pin that drives it ("D8"); ids become `res_<id>` and `led_<id>`
 * @returns {{parts: object[], wires: object[]}}
 *
 * @example addLamp(createStandardBoard(), {id: "a", color: "red", col: 5, pin: "D8"}).parts.map(p => p.id) // ["uno", "bb", "res_a", "led_a"]
 */
export function addLamp(circuit, {id, color, col, pin, span = 4, ledRow = "e", ohms = 220, signalColor = COLOR.blue}) {
  const ledCol = col + span;
  let c = plug(circuit, {type: "resistor", id: `res_${id}`, at: `a${col}`, props: {ohms, span}});
  c = plug(c, {type: "led", id: `led_${id}`, at: `${ledRow}${ledCol}`, props: {color}});
  c = railWire(c, `a${ledCol + 1}`, "B-");
  return addWires(c, [[`uno.${pin}`, `bb.c${col}`, signalColor]]);
}
