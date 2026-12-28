/**
 * Plain-words descriptions for hover cards and the inspector: what a hole, a rail, a part or a wire is, in words a person who has never
 * held a breadboard can follow. Pure: runs in node and the browser.
 */
import {symbolById} from "../core/symbols.js";
import {ohmsInWords, parseResistance, ledColor} from "../view3d/values.js";
import {listPins} from "./bbModel.js";
import {parseHole, holeNets, stripHoles, usedHoles, railHoleCount, DEFAULT_COLUMNS} from "./bbGeometry.js";

/** What each part does, in one sentence. Parts not listed use the symbol library's own description. */
const BLURB = {
  R: "limits how much current flows",
  C: "holds a little charge; it smooths power and passes quick changes",
  C_Pol: "a larger capacitor with a + leg and a - leg (the stripe marks -); fitted the wrong way round it can fail",
  LED: "glows when current flows from the long leg (+) to the short leg (-); always put a resistor in series",
  D: "lets current flow one way only, toward the leg with the silver band",
  D_Zener: "blocks current until the voltage passes its rating, then lets it through",
  D_Schottky: "a diode that wastes very little voltage and switches fast",
  L: "a coil of wire that resists sudden changes in current",
  Crystal: "rings at one exact frequency, giving a chip a steady clock",
  Buzzer: "makes a beep when power is connected, + leg to the positive side",
  Battery: "the power source; plug + into the red rail and - into the blue rail",
  Speaker: "turns an audio signal into sound",
  SW_Push: "joins its two sides while you hold it down; the two legs in the same column are always joined",
  SW_SPDT: "slides the middle leg to touch one of the two outer legs",
  Pot: "a resistor with a sliding middle contact (the wiper); a volume knob is one",
  Q_NPN: "a small current into the base (B) switches a bigger current from collector (C) to emitter (E)",
  Q_PNP: "like an NPN with the current the other way round: pulling the base low switches it on",
  Q_NMOS: "a voltage on the gate (G) switches current from drain (D) to source (S)",
  Q_PMOS: "switches on when the gate is pulled below the source",
  TIMER_555: "makes a steady pulse (a blinker) or a one-shot delay from a resistor and a capacitor; pin 1 is next to the notch",
  REG_5V: "turns a higher input voltage into a steady 5 V",
  TestPoint: "a bare pin to touch with a meter probe",
};

/**
 * Pure function. A value in words where it helps (a resistor's ohms, an LED's colour).
 * @example valueWords('R', '4k7') // '4.7 kilo-ohms (4700 ohms)'
 * @example valueWords('LED', 'green LED') // 'green'
 * @example valueWords('C', '100nF') // '100nF'
 */
export function valueWords(symbolId, value) {
  if (symbolId === "R" && parseResistance(value) !== null) return ohmsInWords(parseResistance(value));
  if (symbolId === "LED") return ledColor(value).name;
  return String(value ?? "");
}

/** Pure function. "a12, b12 and c12". @example joinWords(['a1', 'b1', 'c1']) // 'a1, b1 and c1' */
export function joinWords(items) {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : (items[0] ?? "");
}

/**
 * Pure function. Say what a strip is, for a message: "column 12, rows a to e", "the top + rail".
 * @example describeStrip('top12') // 'column 12, rows a to e'
 * @example describeStrip('bottom3') // 'column 3, rows f to j'
 * @example describeStrip('rail-B') // 'the bottom - rail'
 */
export function describeStrip(strip) {
  const rail = /^rail([+-])([TB])$/.exec(strip);
  if (rail) return `the ${rail[2] === "T" ? "top" : "bottom"} ${rail[1]} rail`;
  const block = /^(top|bottom)(\d+)$/.exec(strip);
  return `column ${block[2]}, rows ${block[1] === "top" ? "a to e" : "f to j"}`;
}

/**
 * Pure function. The hover card for a hole.
 * @param {{parts: object[], wires: object[], columns?: number}} breadboard
 * @param {string} hole hole id
 * @param {string} [netName] the net this hole's strip is on, when it has one
 * @returns {{title: string, text: string}}
 * @example describeHole({parts: [], wires: []}, 'c12').title // 'Hole c12'
 * @example describeHole({parts: [], wires: []}, 'c12').text // 'Joined under the board to a12, b12, d12 and e12 (column 12, rows a to e). It is not joined to rows f to j: the middle channel separates the two halves.'
 * @example describeHole({parts: [], wires: []}, 'rail+T7').title // 'Top + rail, hole 7'
 */
export function describeHole(breadboard, hole, netName = null) {
  const h = parseHole(hole), columns = breadboard.columns ?? DEFAULT_COLUMNS;
  const holder = usedHoles(breadboard).get(hole);
  const joined = holeNets(breadboard).stripsOf(hole).filter(s => s !== h.strip);
  const tail = [holder ? `Holds ${holder.what}.` : "", netName ? `On net ${netName}.` : "", joined.length ? `Wires and parts also join it to ${joinWords(joined.map(describeStrip))}.` : ""].filter(Boolean).join(" ");
  if (h.kind === "rail") {
    const sign = h.rail[0], edge = h.rail[1] === "T" ? "Top" : "Bottom";
    const what = sign === "+" ? "the + side of the power (red stripe)" : "the - side of the power, also called ground (blue stripe)";
    return {title: `${edge} ${sign} rail, hole ${h.index}`, text: `Every one of the ${railHoleCount(columns)} holes on this rail is joined under the board: it carries ${what} along the whole board. ${tail}`};
  }
  const same = stripHoles(h.strip, columns).filter(id => id !== hole);
  const rows = h.row <= "e" ? "rows a to e" : "rows f to j", other = h.row <= "e" ? "f to j" : "a to e";
  return {title: `Hole ${hole}`, text: `Joined under the board to ${joinWords(same)} (column ${h.col}, ${rows}). It is not joined to rows ${other}: the middle channel separates the two halves. ${tail}`.trim()};
}

/**
 * Pure function. The hover card for a placed part.
 * @param {object} part breadboard part
 * @returns {{title: string, text: string}}
 * @example describePart({symbol: 'R', ref: 'R1', value: '10k', legs: [{pin: '1', hole: 'c5'}, {pin: '2', hole: 'c9'}]}) // {title: 'Resistor R1', text: '10 kilo-ohms (10000 ohms): limits how much current flows. Legs: 1 in c5, 2 in c9.'}
 */
export function describePart(part) {
  const symbol = symbolById(part.symbol);
  const value = valueWords(part.symbol, part.value);
  const legs = part.legs.map(l => `${l.pin} in ${l.hole}`).join(", ");
  const what = BLURB[part.symbol] ?? symbol.desc.replace(/^[^:]*:\s*/, "").replace(/\.$/, "").replace(/^./, c => c.toLowerCase());
  const lead = value && part.symbol !== "TIMER_555" ? `${value}: ` : "";
  return {title: `${symbol.name} ${part.ref}`, text: `${lead}${lead ? what : what.replace(/^./, c => c.toUpperCase())}. Legs: ${legs}.`};
}

/**
 * Pure function. The hover card for a jumper wire.
 * @example describeWire({a: 'a5', b: 'f9', color: 'red'}) // {title: 'Jumper wire', text: 'A plain wire, red, joining a5 and f9. It joins column 5, rows a to e to column 9, rows f to j: everything plugged into either strip is connected.'}
 */
export function describeWire(wire) {
  const [a, b] = [parseHole(wire.a), parseHole(wire.b)];
  return {title: "Jumper wire", text: `A plain wire, ${wire.color}, joining ${wire.a} and ${wire.b}. It joins ${describeStrip(a.strip)} to ${describeStrip(b.strip)}: everything plugged into either strip is connected.`};
}

/**
 * Pure function. What to say when the pointer is over a leg of a part (which pin it is).
 * @example describeLeg({symbol: 'LED', ref: 'D1', value: 'LED', legs: []}, {pin: '1', hole: 'c5'}).title // 'D1 leg 1 (A)'
 */
export function describeLeg(part, leg) {
  const pin = symbolById(part.symbol).pins.find(p => p.num === leg.pin);
  return {title: `${part.ref} leg ${leg.pin}${pin && pin.name !== leg.pin ? ` (${pin.name})` : ""}`, text: `This leg of ${part.ref} is in hole ${leg.hole}, so it is joined to everything in ${describeStrip(parseHole(leg.hole).strip)}.`};
}

/**
 * Pure function. The board's story for the "what is happening" card: a short paragraph on how the board joins things, and one line per net
 * ("GND: BT1 pin 2, C1 pin 2") so a beginner sees which pins are connected.
 *
 * @param {{parts: object[], wires: object[]}} breadboard
 * @param {{nets: {name: string, pins: {ref: string, num: string}[]}[]}} analysis from analyzeBreadboard
 * @returns {{intro: string, nets: {name: string, pins: string, count: number}[]}}
 * @example explainBoard({parts: [], wires: []}, {nets: []}).intro // 'The board is empty. Pick a part in the tray on the left and click a hole to place it.'
 * @example explainBoard({parts: [{}], wires: [{}, {}]}, {nets: [{name: 'GND', pins: [{ref: 'BT1', num: '2'}, {ref: 'D1', num: '2'}]}]}).nets // [{name: 'GND', pins: 'BT1 pin 2 and D1 pin 2', count: 2}]
 */
export function explainBoard(breadboard, analysis) {
  const nets = analysis.nets.map(n => ({name: n.name, pins: listPins(n.pins.map(p => `${p.ref}.${p.num}`)), count: n.pins.length}));
  if (!breadboard.parts.length && !breadboard.wires.length) return {intro: "The board is empty. Pick a part in the tray on the left and click a hole to place it.", nets};
  const things = `${breadboard.parts.length} part${breadboard.parts.length === 1 ? "" : "s"} and ${breadboard.wires.length} jumper wire${breadboard.wires.length === 1 ? "" : "s"}`;
  return {intro: `${things} on the board. Under the board, the five holes of each short column are joined by a metal strip, and each long rail along the edge is one strip from end to end. Two legs in the same strip are connected. A jumper wire joins two strips.`, nets};
}
