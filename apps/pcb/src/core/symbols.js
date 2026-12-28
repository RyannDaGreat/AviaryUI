/**
 * Schematic symbol library. A symbol is plain JSON:
 *   {id, name, group, desc, ref (designator prefix), value (default), footprint (default), pins, g (graphics), body, bounds, pinMaps?}
 *   pins   [{num, name, x, y, side: 'L'|'R'|'T'|'B', type}] (x, y) is where a wire attaches, in schematic units.
 *          side is the side of the symbol the pin sits on; the wire leaves outward from it.
 *          type: input, output, bidir, tristate, passive, power_in, power_out, open_collector, nc, unspecified
 *   g      [{d: 'SVG path', fill?: true} | {circle: [cx, cy, r], fill?: true} | {text: [x, y, 'str', size, anchor, rot?]}]
 *   Schematic units: 10 units = 100 mil = one grid square. Every pin sits on a multiple of 10 once the part is placed on the grid.
 *   pinMaps {footprintId: {pinNum: padNum}} when a package numbers its pads differently from the symbol.
 * Symbols with a breadboard look are listed in src/breadboard (catalogue keyed by symbol id).
 */
import {bbox, growBox} from "./geom.js";

export const GRID = 10;  // schematic units per 100 mil grid square
const PIN_LENGTH = 20;  // IC pin stub, units
const FONT = 5.5;  // pin name size, units
const CHAR_W = 3.4;  // approximate character width at FONT, units

const P = (num, name, x, y, side, type = "passive") => ({num: String(num), name, x, y, side, type});
const LEADS = "M0 -20 V-10 M0 10 V20";

/** Pure function. Bounds of a symbol: its body and every pin point, plus a small margin. @example boundsOf([], {x1: 0, y1: 0, x2: 10, y2: 10}).x1 // -2 */
function boundsOf(pins, body) {
  const pts = pins.flatMap(p => [[p.x, p.y]]).concat([[body.x1, body.y1], [body.x2, body.y2]]);
  return growBox(bbox(pts), 2);
}

/** Pure function. Finish a symbol record. */
function sym(id, name, group, desc, ref, value, footprint, pins, g, body, extra = {}) {
  return {id, name, group, desc, ref, value, footprint, pins, g, body, bounds: boundsOf(pins, body), ...extra};
}

/** Pure function. A vertical two-pin part with pin 1 on top and pin 2 below. */
const twoPin = (id, name, group, desc, ref, value, footprint, g, names = ["1", "2"], extra = {}) =>
  sym(id, name, group, desc, ref, value, footprint, [P(1, names[0], 0, -20, "T"), P(2, names[1], 0, 20, "B")], g, extra.body ?? {x1: -6, y1: -20, x2: 6, y2: 20}, extra);

const ARROWS = [{d: "M4 -3 L9 -8 M7.2 -8 H9 V-6.2"}, {d: "M7 0 L12 -5 M10.2 -5 H12 V-3.2"}];  // light arrows of an LED

/**
 * Pure function. A box IC from pin lists per side, in drawing order (left and right top to bottom, top and bottom left to right).
 * @param {object} spec {id, name, group, desc, ref, value, footprint, L, R, T, B}: each side is [[num, name, type], ...]
 * @returns {object} symbol
 * @example icSymbol({id: 'X', name: 'X', group: 'g', desc: '', ref: 'U', L: [[1, 'A', 'input']], R: [[2, 'Y', 'output']]}).pins.length // 2
 */
export function icSymbol({id, name, group, desc, ref = "U", value = name, footprint, L = [], R = [], T = [], B = [], pinMaps, bubbles = []}) {
  const label = list => Math.max(0, ...list.map(([, n]) => String(n).length));
  const rows = Math.max(L.length, R.length), cols = Math.max(T.length, B.length);
  const width = Math.max(40, Math.ceil(((label(L) + label(R)) * CHAR_W + 14) / 20) * 20, Math.ceil(((cols + 1) * GRID) / 20) * 20);
  const height = Math.max(40, Math.ceil(((rows + 1) * GRID) / 20) * 20, label(T) || label(B) ? Math.ceil(((Math.max(label(T), label(B)) * CHAR_W + 10) * 2) / 20) * 20 : 0);
  const x1 = -width / 2, y1 = -height / 2, x2 = width / 2, y2 = height / 2;
  const pins = [], g = [{d: `M${x1} ${y1} H${x2} V${y2} H${x1} Z`}];
  const sidePins = (list, side) => list.forEach(([num, pname, type = "passive"], i) => {
    if (num === null) return;  // a gap in the column
    const slack = side === "L" || side === "R" ? height / GRID - 1 - rows : width / GRID - 1 - cols;  // free grid steps: centre the column of pins
    const along = (side === "L" || side === "R" ? y1 : x1) + GRID * (i + 1 + Math.floor(slack / 2));
    const x = side === "L" ? x1 - PIN_LENGTH : side === "R" ? x2 + PIN_LENGTH : along;
    const y = side === "T" ? y1 - PIN_LENGTH : side === "B" ? y2 + PIN_LENGTH : along;
    pins.push(P(num, pname, x, y, side, type));
    const sx = side === "L" ? x1 : side === "R" ? x2 : x, sy = side === "T" ? y1 : side === "B" ? y2 : y;
    g.push({d: `M${x} ${y} L${sx} ${sy}`});
    const bubble = bubbles.includes(String(num));
    if (bubble) g.push({circle: [sx + (side === "L" ? -2 : side === "R" ? 2 : 0), sy + (side === "T" ? -2 : side === "B" ? 2 : 0), 2]});
    const inset = 3;
    if (side === "L") g.push({text: [x1 + inset, y, pname, FONT, "start"]});
    if (side === "R") g.push({text: [x2 - inset, y, pname, FONT, "end"]});
    if (side === "T") g.push({text: [x, y1 + inset, pname, FONT, "end", -90]});
    if (side === "B") g.push({text: [x, y2 - inset, pname, FONT, "start", -90]});
  });
  sidePins(L, "L"); sidePins(R, "R"); sidePins(T, "T"); sidePins(B, "B");
  return sym(id, name, group, desc, ref, value, footprint, pins, g, {x1, y1, x2, y2}, {pinMaps, ic: true});
}

/** Pure function. Pin header symbol: a bar with a column of numbered pins on its right (and left for two rows). @example connector(1, 4).pins.length // 4 */
function connector(rows, count) {
  const pins = [], g = [], first = -Math.floor((count - 1) / 2) * GRID;
  for (let i = 0; i < count; i++) {
    const num = rows === 1 ? i + 1 : i * 2 + 1, y = first + i * GRID;
    pins.push(P(num, String(num), 20, y, "R"));
    g.push({d: `M20 ${y} H4`}, {circle: [2, y, 2], fill: true});
    if (rows === 2) {
      pins.push(P(num + 1, String(num + 1), -20, y, "L"));
      g.push({d: `M-20 ${y} H-4`}, {circle: [-2, y, 2], fill: true});
    }
  }
  const top = first - 5, bottom = first + (count - 1) * GRID + 5;
  g.push({d: `M${rows === 2 ? -4 : 0} ${top} H4 V${bottom} H${rows === 2 ? -4 : 0} Z`});
  const word = `Conn_0${rows}x${String(count).padStart(2, "0")}`;
  return sym(word, `Header ${rows}x${count}`, "Connectors", `Pin header, ${rows} row${rows > 1 ? "s" : ""} of ${count}: a row of metal pins to plug wires or another board into.`, "J", word, `PinHeader_${rows}x${String(count).padStart(2, "0")}_P2.54mm`, pins, g, {x1: rows === 2 ? -4 : 0, y1: top, x2: 4, y2: bottom});
}

/** Pure function. A power symbol's graphics by net name. GND is a ground bar, everything else a bar over its name. @example powerGraphics('GND')[0].d.startsWith('M') // true */
export function powerGraphics(net) {
  const ground = /^(A|D|P|S)?GND/i.test(net) || net === "0V";
  return ground
    ? [{d: "M0 0 V6 M-6 6 H6 M-4 9 H4 M-2 12 H2"}]
    : [{d: "M0 0 V-8 M-5 -8 H5"}, {text: [0, -11, net, FONT, "middle"]}];
}

const ALL = [
  twoPin("R", "Resistor", "Passive", "Resistor: limits how much current flows. Measured in ohms. Colour bands on a leaded one show the value.", "R", "10k", "R_0603", [{d: "M-4 -10 H4 V10 H-4 Z"}, {d: LEADS}]),
  twoPin("C", "Capacitor", "Passive", "Capacitor: stores a little charge. Smooths power and blocks steady current. Measured in farads.", "C", "100nF", "C_0603", [{d: "M-6 -2 H6 M-6 2 H6"}, {d: "M0 -20 V-2 M0 2 V20"}]),
  twoPin("C_Pol", "Capacitor, polarised", "Passive", "Electrolytic capacitor: a big capacitor with a + and a - lead. Fitted the wrong way round it can fail. Used to smooth power.", "C", "100uF", "CP_Radial_D6.3mm_P2.5mm",
    [{d: "M-6 -2 H6"}, {d: "M-6 3 Q0 -1 6 3"}, {d: "M0 -20 V-2 M0 2.5 V20"}, {d: "M-9 -6 H-5 M-7 -8 V-4"}], ["+", "-"]),
  twoPin("L", "Inductor", "Passive", "Inductor: a coil of wire. Resists sudden changes in current. Measured in henries.", "L", "10uH", "L_0805",
    [{d: "M0 -20 V-10 M0 -10 A2.5 2.5 0 0 1 0 -5 A2.5 2.5 0 0 1 0 0 A2.5 2.5 0 0 1 0 5 A2.5 2.5 0 0 1 0 10 M0 10 V20"}]),
  twoPin("FB", "Ferrite bead", "Passive", "Ferrite bead: lets steady current through and soaks up high-frequency noise.", "FB", "600R", "FB_0603", [{d: "M-4 -8 H4 V8 H-4 Z", fill: true}, {d: LEADS}]),
  twoPin("D", "Diode", "Diodes and LEDs", "Diode: lets current flow one way only, from anode (A) to cathode (K, the bar).", "D", "1N4148", "SOD-123",
    [{d: "M-5 -5 H5 L0 5 Z"}, {d: "M-5 5 H5"}, {d: "M0 -20 V-5 M0 5 V20"}], ["A", "K"], {pinSwap: true}),
  twoPin("LED", "LED", "Diodes and LEDs", "LED: a diode that glows when current flows from anode (A, long leg) to cathode (K). Always use a resistor in series.", "D", "LED", "LED_0603",
    [{d: "M-5 -5 H5 L0 5 Z"}, {d: "M-5 5 H5"}, {d: "M0 -20 V-5 M0 5 V20"}, ...ARROWS], ["A", "K"], {pinSwap: true, body: {x1: -6, y1: -20, x2: 14, y2: 20}}),
  twoPin("D_Zener", "Zener diode", "Diodes and LEDs", "Zener diode: conducts backwards once the voltage passes its rating. Used to clamp a voltage.", "D", "5V1", "SOD-123",
    [{d: "M-5 -5 H5 L0 5 Z"}, {d: "M-3 3 L-5 5 H5 L7 7"}, {d: "M0 -20 V-5 M0 5 V20"}], ["A", "K"], {pinSwap: true}),
  twoPin("D_Schottky", "Schottky diode", "Diodes and LEDs", "Schottky diode: a diode with a very small voltage drop and fast switching.", "D", "SS14", "SMA",
    [{d: "M-5 -5 H5 L0 5 Z"}, {d: "M-5 3 V5 H5 V7"}, {d: "M0 -20 V-5 M0 5 V20"}], ["A", "K"], {pinSwap: true}),
  twoPin("Crystal", "Crystal", "Passive", "Crystal: a slice of quartz that rings at one exact frequency. Gives a microcontroller a steady clock.", "Y", "16MHz", "Crystal_SMD_5032",
    [{d: "M-6 -5 V5 M6 -5 V5"}, {d: "M-3 -7 H3 V7 H-3 Z"}, {d: "M0 -20 V-7 M0 7 V20"}]),
  twoPin("SW_Push", "Push button", "Switches and misc", "Push button: joins its two sides while you hold it down.", "SW", "PUSH", "SW_Tactile_6x6mm",
    [{d: "M0 -20 V-6 M0 6 V20"}, {d: "M-7 -6 H7 M0 -6 V-12"}]),
  twoPin("Battery", "Battery", "Switches and misc", "Battery: a source of steady DC voltage. The long plate is +.", "BT", "3V", "PinHeader_1x02_P2.54mm",
    [{d: "M-7 -3 H7"}, {d: "M-4 3 H4"}, {d: "M0 -20 V-3 M0 3 V20"}, {d: "M-10 -8 H-6 M-8 -10 V-6"}], ["+", "-"], {powerOut: true}),
  twoPin("Buzzer", "Buzzer", "Switches and misc", "Buzzer: makes a beep when powered. The + side is marked.", "BZ", "BUZZ", "Buzzer_12mm",
    [{d: "M-8 -8 H8 V8 H-8 Z"}, {circle: [0, 0, 4]}, {d: "M0 -20 V-8 M0 8 V20"}, {d: "M-10 -12 H-6 M-8 -14 V-10"}], ["+", "-"]),
  twoPin("Speaker", "Speaker", "Switches and misc", "Loudspeaker: turns an audio signal into sound.", "LS", "8R", "TerminalBlock_2P_P5.08mm",
    [{d: "M-4 -5 H0 V5 H-4 Z M0 -5 L7 -11 V11 L0 5"}, {d: "M0 -20 V-5 M0 5 V20"}], ["+", "-"]),
  sym("Pot", "Potentiometer", "Passive", "Potentiometer: a resistor with a sliding middle contact (the wiper). A volume knob is one.", "RV", "10k", "Pot_Trimmer_THT",
    [P(1, "1", 0, -20, "T"), P(2, "W", 20, 0, "R"), P(3, "3", 0, 20, "B")],
    [{d: "M-4 -10 H4 V10 H-4 Z"}, {d: LEADS}, {d: "M20 0 H8 M8 0 L4 -3 M8 0 L4 3"}], {x1: -6, y1: -20, x2: 20, y2: 20}),
  sym("SW_SPDT", "Slide switch", "Switches and misc", "Slide switch: connects the middle pin to one of two others.", "SW", "SPDT", "SW_Slide_SPDT",
    [P(1, "1", -20, -10, "L"), P(2, "2", 20, 0, "R"), P(3, "3", -20, 10, "L")], [{d: "M-20 -10 H-8 M-20 10 H-8 M20 0 H8"}, {circle: [-6, -10, 2]}, {circle: [-6, 10, 2]}, {circle: [6, 0, 2]}, {d: "M4 0 L-5 -9"}], {x1: -20, y1: -12, x2: 20, y2: 12}),
  /* transistors: B (or G) at the left, C (or D) above, E (or S) below */
  sym("Q_NPN", "NPN transistor", "Transistors", "NPN transistor: a small current into the base (B) switches a bigger current from collector (C) to emitter (E).", "Q", "BC547", "SOT-23",
    [P(1, "B", -20, 0, "L", "input"), P(2, "E", 10, 20, "B", "passive"), P(3, "C", 10, -20, "T", "passive")],
    [{circle: [3, 0, 12]}, {d: "M-20 0 H-5 M-5 -8 V8 M-5 -3 L10 -10 V-20 M-5 3 L10 10 V20"}, {d: "M9 9.6 L4.7 9.4 L6.1 6.4 Z", fill: true}], {x1: -20, y1: -20, x2: 15, y2: 20}, {pinMaps: {"TO-92_Inline": {1: "2", 2: "1", 3: "3"}}}),
  sym("Q_PNP", "PNP transistor", "Transistors", "PNP transistor: like an NPN with the current flowing the other way round. Pulling the base low switches it on.", "Q", "BC557", "SOT-23",
    [P(1, "B", -20, 0, "L", "input"), P(2, "C", 10, 20, "B", "passive"), P(3, "E", 10, -20, "T", "passive")],
    [{circle: [3, 0, 12]}, {d: "M-20 0 H-5 M-5 -8 V8 M-5 -3 L10 -10 V-20 M-5 3 L10 10 V20"}, {d: "M-2 -4.4 L2.4 -5.1 L0.9 -7.7 Z", fill: true}], {x1: -20, y1: -20, x2: 15, y2: 20}, {pinMaps: {"TO-92_Inline": {1: "2", 2: "3", 3: "1"}}}),
  sym("Q_NMOS", "N-channel MOSFET", "Transistors", "MOSFET: a voltage on the gate (G) switches current from drain (D) to source (S). Draws almost no gate current.", "Q", "2N7002", "SOT-23",
    [P(1, "G", -20, 0, "L", "input"), P(2, "S", 10, 20, "B"), P(3, "D", 10, -20, "T")],
    [{d: "M-20 0 H-6 M-6 -8 V8 M-2 -8 V-4 M-2 -2 V2 M-2 4 V8 M-2 -6 H10 V-20 M-2 6 H10 V20 M-2 0 H10 V6"}, {d: "M-2 0 L2 -2 L2 2 Z", fill: true}], {x1: -20, y1: -20, x2: 12, y2: 20}),
  sym("Q_PMOS", "P-channel MOSFET", "Transistors", "P-channel MOSFET: switches on when the gate is pulled below the source. Often used to switch the positive side of a supply.", "Q", "AO3401", "SOT-23",
    [P(1, "G", -20, 0, "L", "input"), P(2, "D", 10, 20, "B"), P(3, "S", 10, -20, "T")],
    [{d: "M-20 0 H-6 M-6 -8 V8 M-2 -8 V-4 M-2 -2 V2 M-2 4 V8 M-2 -6 H10 V-20 M-2 6 H10 V20 M-2 0 H10 V-6"}, {d: "M10 0 L6 -2 L6 2 Z", fill: true}], {x1: -20, y1: -20, x2: 12, y2: 20}),
  /* regulators and analog */
  icSymbol({id: "LDO_3", name: "Linear regulator, 3 pin", group: "Power", ref: "U", value: "3V3", footprint: "SOT-223", desc: "Linear regulator: turns a higher input voltage into a steady lower one by burning the difference as heat.",
    L: [["3", "IN", "power_in"]], R: [["2", "OUT", "power_out"]], B: [["1", "GND", "power_in"]]}),
  icSymbol({id: "LDO_5", name: "LDO regulator with enable", group: "Power", ref: "U", value: "3V3", footprint: "SOT-23-5", desc: "Low-dropout regulator in a tiny package, with an enable pin. Gives a steady 3.3 V from 5 V.",
    L: [["1", "VIN", "power_in"], ["3", "EN", "input"]], R: [["5", "VOUT", "power_out"], ["4", "NC", "nc"]], B: [["2", "GND", "power_in"]]}),
  icSymbol({id: "REG_5V", name: "Regulator 5 V, TO-220", group: "Power", ref: "U", value: "5V", footprint: "TO-220-3_Vertical", desc: "Classic three-leg 5 V regulator. Takes 7 to 25 V in and gives a steady 5 V.",
    L: [["1", "IN", "power_in"]], R: [["3", "OUT", "power_out"]], B: [["2", "GND", "power_in"]]}),
  sym("OPAMP", "Op-amp", "Analog", "Op-amp: amplifies the difference between its two inputs. The workhorse of analog circuits.", "U", "OPAMP", "SOT-23-5",
    [P(4, "-", -20, -10, "L", "input"), P(3, "+", -20, 10, "L", "input"), P(1, "OUT", 30, 0, "R", "output"), P(5, "V+", 0, -20, "T", "power_in"), P(2, "V-", 0, 20, "B", "power_in")],
    [{d: "M-10 -20 V20 L20 0 Z"}, {d: "M-20 -10 H-10 M-20 10 H-10 M20 0 H30 M0 -20 V-13.4 M0 20 V13.4"}, {text: [-8, -10, "-", 7, "start"]}, {text: [-8, 10, "+", 7, "start"]}], {x1: -20, y1: -20, x2: 30, y2: 20}),
  icSymbol({id: "OPAMP_DUAL", name: "Dual op-amp", group: "Analog", ref: "U", value: "OPAMP2", footprint: "SOIC-8", desc: "Two op-amps in one 8-pin chip.",
    L: [["3", "1+", "input"], ["2", "1-", "input"], ["5", "2+", "input"], ["6", "2-", "input"]], R: [["1", "1OUT", "output"], ["7", "2OUT", "output"]], T: [["8", "V+", "power_in"]], B: [["4", "V-", "power_in"]]}),
  icSymbol({id: "TIMER_555", name: "Timer 555", group: "Analog", ref: "U", value: "555", footprint: "DIP-8_W7.62mm", desc: "555 timer: makes a steady pulse (a blinker) or a one-shot delay using a resistor and a capacitor.",
    L: [["2", "TRIG", "input"], ["6", "THR", "input"], ["5", "CV", "input"], ["4", "RESET", "input"]], R: [["3", "OUT", "output"], ["7", "DIS", "open_collector"]], T: [["8", "VCC", "power_in"]], B: [["1", "GND", "power_in"]], bubbles: ["4"]}),
  icSymbol({id: "AMP_AUDIO", name: "Audio power amp", group: "Analog", ref: "U", value: "AUDIO-AMP", footprint: "DIP-8_W7.62mm", desc: "Small audio power amplifier chip: drives a speaker straight from a weak audio signal. Gain is set by pins 1 and 8.",
    L: [["3", "IN+", "input"], ["2", "IN-", "input"], ["1", "GAIN", "passive"], ["8", "GAIN", "passive"]], R: [["5", "OUT", "output"], ["7", "BYPASS", "passive"]], T: [["6", "VS", "power_in"]], B: [["4", "GND", "power_in"]]}),
  /* logic */
  icSymbol({id: "NAND4", name: "Quad NAND gate", group: "Logic", ref: "U", value: "NAND4", footprint: "SOIC-14", desc: "Four NAND gates in one chip. A NAND output is low only when both inputs are high.",
    L: [["1", "1A", "input"], ["2", "1B", "input"], ["4", "2A", "input"], ["5", "2B", "input"], ["9", "3A", "input"], ["10", "3B", "input"], ["12", "4A", "input"], ["13", "4B", "input"]],
    R: [["3", "1Y", "output"], ["6", "2Y", "output"], ["8", "3Y", "output"], ["11", "4Y", "output"]], T: [["14", "VCC", "power_in"]], B: [["7", "GND", "power_in"]]}),
  icSymbol({id: "SHIFT8", name: "Shift register 8-bit", group: "Logic", ref: "U", value: "SHIFT8", footprint: "SOIC-16", desc: "Turns three pins of a microcontroller into eight outputs by shifting bits in one at a time.",
    L: [["14", "SER", "input"], ["11", "SRCLK", "input"], ["12", "RCLK", "input"], ["10", "SRCLR", "input"], ["13", "OE", "input"]], R: [["15", "QA", "output"], ["1", "QB", "output"], ["2", "QC", "output"], ["3", "QD", "output"], ["4", "QE", "output"], ["5", "QF", "output"], ["6", "QG", "output"], ["7", "QH", "output"], ["9", "QH'", "output"]],
    T: [["16", "VCC", "power_in"]], B: [["8", "GND", "power_in"]], bubbles: ["10", "13"]}),
  /* microcontrollers */
  icSymbol({id: "MCU_32", name: "Microcontroller 8-bit, 32 pin", group: "Microcontrollers", ref: "U", value: "MCU32", footprint: "TQFP-32", desc: "A small computer on one chip, 32 pins. It runs your program and talks to the world through its pins.",
    L: [["29", "RESET", "input"], ["7", "XTAL1", "input"], ["8", "XTAL2", "output"], ["30", "PD0", "bidir"], ["31", "PD1", "bidir"], ["32", "PD2", "bidir"], ["1", "PD3", "bidir"], ["2", "PD4", "bidir"], ["9", "PD5", "bidir"], ["10", "PD6", "bidir"], ["11", "PD7", "bidir"]],
    R: [["12", "PB0", "bidir"], ["13", "PB1", "bidir"], ["14", "PB2", "bidir"], ["15", "PB3", "bidir"], ["16", "PB4", "bidir"], ["17", "PB5", "bidir"], ["23", "PC0", "bidir"], ["24", "PC1", "bidir"], ["25", "PC2", "bidir"], ["26", "PC3", "bidir"], ["27", "PC4", "bidir"], ["28", "PC5", "bidir"]],
    T: [["4", "VCC", "power_in"], ["6", "VCC", "power_in"], ["18", "AVCC", "power_in"], ["20", "AREF", "passive"]], B: [["3", "GND", "power_in"], ["5", "GND", "power_in"], ["21", "GND", "power_in"], ["19", "ADC6", "input"], ["22", "ADC7", "input"]]}),
  icSymbol({id: "MCU_USB_44", name: "Microcontroller with USB, 44 pin", group: "Microcontrollers", ref: "U", value: "MCU-USB", footprint: "TQFP-44", desc: "A microcontroller with USB built in, so it can act as a keyboard or other USB device. 44 pins.",
    L: [["13", "RESET", "input"], ["17", "XTAL1", "input"], ["16", "XTAL2", "output"], ["3", "D-", "bidir"], ["4", "D+", "bidir"], ["6", "UCAP", "passive"], ["42", "AREF", "passive"], ["1", "PE6", "bidir"], ["33", "PE2", "bidir"]],
    R: [["8", "PB0", "bidir"], ["9", "PB1", "bidir"], ["10", "PB2", "bidir"], ["11", "PB3", "bidir"], ["28", "PB4", "bidir"], ["29", "PB5", "bidir"], ["30", "PB6", "bidir"], ["12", "PB7", "bidir"], ["31", "PC6", "bidir"], ["32", "PC7", "bidir"],
      ["18", "PD0", "bidir"], ["19", "PD1", "bidir"], ["20", "PD2", "bidir"], ["21", "PD3", "bidir"], ["25", "PD4", "bidir"], ["22", "PD5", "bidir"], ["26", "PD6", "bidir"], ["27", "PD7", "bidir"], ["41", "PF0", "bidir"], ["40", "PF1", "bidir"], ["39", "PF4", "bidir"], ["38", "PF5", "bidir"], ["37", "PF6", "bidir"], ["36", "PF7", "bidir"]],
    T: [["2", "UVCC", "power_in"], ["7", "VBUS", "power_in"], ["14", "VCC", "power_in"], ["34", "VCC", "power_in"], ["24", "AVCC", "power_in"], ["44", "AVCC", "power_in"]], B: [["5", "UGND", "power_in"], ["15", "GND", "power_in"], ["23", "GND", "power_in"], ["35", "GND", "power_in"], ["43", "GND", "power_in"]]}),
  /* connectors */
  icSymbol({id: "USB_C", name: "USB-C receptacle", group: "Connectors", ref: "J", value: "USB-C", footprint: "USB-C_Receptacle_8P", desc: "USB Type-C socket. VBUS carries 5 V, the CC pins tell the charger it may send power, D+ and D- carry data.",
    L: [["2", "VBUS", "power_out"], ["3", "CC1", "passive"], ["6", "CC2", "passive"], ["4", "D+", "bidir"], ["5", "D-", "bidir"]], R: [["7", "VBUS", "passive"], ["9", "SHIELD", "passive"]], B: [["1", "GND", "power_in"], ["8", "GND", "power_in"]]}),
  icSymbol({id: "JACK_35", name: "Audio jack 3.5 mm", group: "Connectors", ref: "J", value: "AUDIO", footprint: "Jack_3.5mm_THT", desc: "3.5 mm audio socket: tip and ring carry left and right audio, the sleeve is ground.",
    L: [["2", "TIP", "passive"], ["3", "RING", "passive"], ["1", "SLEEVE", "passive"]]}),
  icSymbol({id: "TERMINAL_2", name: "Screw terminal 2P", group: "Connectors", ref: "J", value: "OUT", footprint: "TerminalBlock_2P_P5.08mm", desc: "Screw terminal: clamp bare wires under two screws.", L: [["1", "1", "passive"], ["2", "2", "passive"]]}),
  icSymbol({id: "TERMINAL_3", name: "Screw terminal 3P", group: "Connectors", ref: "J", value: "OUT", footprint: "TerminalBlock_3P_P5.08mm", desc: "Screw terminal: clamp bare wires under three screws.", L: [["1", "1", "passive"], ["2", "2", "passive"], ["3", "3", "passive"]]}),
  sym("TestPoint", "Test point", "Switches and misc", "Test point: a bare pad to touch with a meter probe.", "TP", "TP", "TestPoint_Pad_D1.5mm", [P(1, "1", 0, 20, "B")], [{circle: [0, 8, 3]}, {d: "M0 11 V20"}], {x1: -4, y1: 4, x2: 4, y2: 20}),
  sym("MountingHole", "Mounting hole", "Switches and misc", "Screw hole through the board. No electrical connection.", "H", "M3", "MountingHole_3.2mm", [], [{circle: [0, 0, 5]}, {circle: [0, 0, 1.5]}], {x1: -6, y1: -6, x2: 6, y2: 6}),
];

const POWER_NETS = ["GND", "+5V", "+3V3", "+12V", "VBUS", "VCC", "VDD", "VSS", "+9V", "+1V8"];

const REGISTRY = new Map(ALL.map(s => [s.id, s]));
const HEADER = /^Conn_0([12])x(\d\d)$/;

/**
 * Query. A symbol by id. Pin headers are made on demand from their id ('Conn_01x04').
 * @param {string} id
 * @returns {object} symbol; do not mutate
 * @example symbolById('R').pins.length // 2
 * @example symbolById('Conn_02x05').pins.length // 10
 */
export function symbolById(id) {
  if (REGISTRY.has(id)) return REGISTRY.get(id);
  const match = HEADER.exec(id);
  if (match) {
    const made = connector(Number(match[1]), Number(match[2]));
    REGISTRY.set(id, made);
    return made;
  }
  throw new Error(`Unknown symbol "${id}"`);
}

/** Query. Every symbol offered in the library browser (headers 1x2 to 2x10 included). @example allSymbols().some(s => s.id === 'TIMER_555') // true */
export function allSymbols() {
  const headers = [[1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [1, 8], [1, 10], [2, 3], [2, 4], [2, 5], [2, 8], [2, 10]].map(([r, c]) => symbolById(`Conn_0${r}x${String(c).padStart(2, "0")}`));
  return [...ALL, ...headers];
}

/** Query. Common power net names offered by the power tool. @example powerNets().includes('GND') // true */
export const powerNets = () => POWER_NETS;

/**
 * Pure function. The pad number a symbol pin uses on a footprint (most packages use the same numbers).
 * @example padFor(symbolById('Q_NPN'), 'TO-92_Inline', '1') // '2'
 * @example padFor(symbolById('Q_NPN'), 'SOT-23', '1') // '1'
 */
export const padFor = (symbol, footprintId, pinNum) => symbol.pinMaps?.[footprintId]?.[pinNum] ?? pinNum;

/**
 * Pure function. A pin's position after a part is rotated (counter-clockwise, quarter turns) and optionally mirrored left to right, in schematic units.
 * @param {number[]} p [x, y] in symbol space
 * @param {{x: number, y: number, rot?: number, mirror?: boolean}} part
 * @returns {number[]} [x, y] on the sheet
 * @example partPoint([0, -20], {x: 100, y: 100, rot: 90}) // [80, 100]
 * @example partPoint([20, 0], {x: 100, y: 100, mirror: true}) // [80, 100]
 */
export function partPoint(p, part) {
  const x0 = part.mirror ? -p[0] : p[0];
  const turns = (((part.rot ?? 0) / 90) % 4 + 4) % 4;
  let [x, y] = [x0, p[1]];
  for (let i = 0; i < turns; i++) [x, y] = [y, -x];  // one counter-clockwise quarter turn on a y-down screen
  return [x + part.x, y + part.y];
}

/** Pure function. The direction a rotated pin faces ('L', 'R', 'T', 'B'). @example pinSide('T', {rot: 90}) // 'L' */
export function pinSide(side, part) {
  const flipped = part.mirror ? {L: "R", R: "L", T: "T", B: "B"}[side] : side;
  const order = ["T", "L", "B", "R"];  // counter-clockwise on screen
  return order[(order.indexOf(flipped) + ((part.rot ?? 0) / 90 % 4 + 4)) % 4];
}
