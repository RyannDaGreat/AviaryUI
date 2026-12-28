/**
 * Part catalog and net builder for the Penguin Micro breadboard. Shared by the UI and the simulator.
 *
 * World space is a grid: one unit = 0.1 inch = one hole pitch. Every pin of every part sits on an integer grid point.
 * Two pins on the same grid point are connected (that is how a plug sits in a breadboard hole). A wire joins two grid
 * points. A part may declare internal groups of pins that are joined inside it (breadboard strips, switch contacts).
 * All coordinates are [x right, y down]. Rotation is clockwise in 90 degree steps (screen space, y down).
 *
 * Circuit JSON (what the project file stores):
 *   {parts: [{id, type, x, y, rot, props}], wires: [{id, a: [x, y], b: [x, y], color}]}
 */

/** Hole pitch of the breadboard in grid units. */
export const PITCH = 1;
/** Number of tie-point columns of the breadboard. */
export const BREADBOARD_COLUMNS = 30;
/** Wire colour choices, in the order the wire tool cycles through them. */
export const WIRE_COLORS = ["#d94141", "#2f6fd6", "#2f9e57", "#e0a620", "#222222", "#8a52c8", "#e07a2c", "#e8e8e8"];

/** Row letters of the breadboard, top to bottom, with their grid y (offset from the board's origin). */
const BREADBOARD_ROW_Y = {j: 4, i: 5, h: 6, g: 7, f: 8, e: 11, d: 12, c: 13, b: 14, a: 15};
/** Rails: name prefix and grid y. The top pair is + then -, the bottom pair - then +. */
const BREADBOARD_RAIL_Y = {"T+": 1, "T-": 2, "B-": 17, "B+": 18};
/** Rail holes come in groups of five with a one-column gap (columns 6, 12, 18, 24, 30 have none): 25 holes per rail. */
const RAIL_GAP_PERIOD = 6;
const RAIL_COLUMNS = Array.from({length: BREADBOARD_COLUMNS}, (_, i) => i + 1).filter(c => c % RAIL_GAP_PERIOD !== 0);

/** Uno-class board header layout: pin name and grid position (origin = the SCL pin of the top header). */
const UNO_TOP = ["SCL", "SDA", "AREF", "GND", "D13", "D12", "D11", "D10", "D9", "D8", null, "D7", "D6", "D5", "D4", "D3", "D2", "D1", "D0"];
const UNO_BOTTOM_Y = 19;
const UNO_POWER = ["NC", "IOREF", "RESET", "3V3", "5V", "GND", "GND2", "VIN"];
const UNO_POWER_X0 = 4;
const UNO_ANALOG = ["A0", "A1", "A2", "A3", "A4", "A5"];
const UNO_ANALOG_X0 = 13;
/** Grid units between pixels of the NeoPixel strip drawing. */
export const NEOPIXEL_PITCH = 1.8;

/**
 * Pure function. Pins of a horizontal row of `names` starting at (x0, y0), one pin per grid unit.
 *
 * @param {string[]} names - pin names, left to right
 * @param {number} [x0] - x of the first pin
 * @param {number} [y0] - y of the row
 * @returns {{name: string, x: number, y: number}[]}
 *
 * @example rowOfPins(["A", "K"]) // [{name: "A", x: 0, y: 0}, {name: "K", x: 1, y: 0}]
 */
export function rowOfPins(names, x0 = 0, y0 = 0) {
  return names.map((name, i) => ({name, x: x0 + i, y: y0}));
}

/** Pure function. All pins of the breadboard (main holes a1..j30 and the four rails). Origin: top-left corner of the board. */
function breadboardPins() {
  const pins = [];
  for (const [row, y] of Object.entries(BREADBOARD_ROW_Y)) {
    for (let col = 1; col <= BREADBOARD_COLUMNS; col++) pins.push({name: `${row}${col}`, x: col + 1, y});
  }
  for (const [rail, y] of Object.entries(BREADBOARD_RAIL_Y)) {
    for (const col of RAIL_COLUMNS) pins.push({name: `${rail}${col}`, x: col + 1, y});
  }
  return pins;
}

/** Pure function. Internal connected groups of the breadboard: 30 columns x 2 halves, and the four rails. */
function breadboardGroups() {
  const groups = [];
  for (let col = 1; col <= BREADBOARD_COLUMNS; col++) {
    groups.push(["a", "b", "c", "d", "e"].map(row => `${row}${col}`));
    groups.push(["f", "g", "h", "i", "j"].map(row => `${row}${col}`));
  }
  for (const rail of Object.keys(BREADBOARD_RAIL_Y)) groups.push(RAIL_COLUMNS.map(col => `${rail}${col}`));
  return groups;
}

/** Pure function. The Uno-class board's pins. Origin: the SCL pin of the top header. */
function unoPins() {
  const top = UNO_TOP.flatMap((name, x) => name ? [{name, x, y: 0}] : []);
  const power = rowOfPins(UNO_POWER, UNO_POWER_X0, UNO_BOTTOM_Y);
  const analog = rowOfPins(UNO_ANALOG, UNO_ANALOG_X0, UNO_BOTTOM_Y);
  return [...top, ...power, ...analog];
}

/** Property editors: kind "range" {min,max,step,unit}, "choice" {options:[{value,label}]}, "bool". `runtime` props change while the sim runs. */
const choice = (key, label, options, runtime = false) => ({key, label, kind: "choice", options: options.map(o => typeof o === "object" ? o : {value: o, label: String(o)}), runtime});
const range = (key, label, min, max, step, unit, runtime = false) => ({key, label, kind: "range", min, max, step, unit, runtime});

const LED_COLORS = ["red", "green", "yellow", "blue", "white", "orange"];
const RESISTOR_VALUES = [100, 220, 330, 470, 1000, 2200, 4700, 10000, 47000, 100000];

/**
 * The part types. Fields: name, category, bounds {x,y,w,h} (local grid units, for drawing and hit-testing), pins(props),
 * groups(props) (optional internal joins), defaults (props), props (editor descriptors), help (one line).
 */
export const PART_TYPES = {
  uno: {
    name: "Uno board", category: "Board", bounds: {x: -8, y: -1, w: 27, h: 21}, single: true,
    pins: () => unoPins(), groups: () => [["GND", "GND2"], ["A4", "SDA"], ["A5", "SCL"]], defaults: {},
    props: [], help: "Uno-compatible ATmega328P board, 16 MHz. D0-D13, A0-A5, 5V, 3V3, GND.",
  },
  breadboard: {
    name: "Breadboard", category: "Board", bounds: {x: 0, y: 0, w: 33, h: 19},
    pins: () => breadboardPins(), groups: () => breadboardGroups(), defaults: {},
    props: [], help: "30 columns. Holes in one column half (a-e, f-j) are joined. The four rails run the whole length.",
  },
  led: {
    name: "LED", category: "Output", bounds: {x: -1, y: -3, w: 3, h: 4},
    pins: () => rowOfPins(["A", "K"]), defaults: {color: "red"},
    props: [choice("color", "Colour", LED_COLORS)], help: "A is the anode (long leg, +). K is the cathode. Needs a resistor.",
  },
  rgb_led: {
    name: "RGB LED", category: "Output", bounds: {x: -1, y: -3, w: 5, h: 4},
    pins: () => rowOfPins(["R", "COM", "G", "B"]), defaults: {common: "cathode"},
    props: [choice("common", "Common leg", [{value: "cathode", label: "Cathode (GND)"}, {value: "anode", label: "Anode (5V)"}])],
    help: "Three LEDs in one. The common leg is the longest.",
  },
  seg7: {
    name: "7-segment digit", category: "Output", bounds: {x: -1, y: -1, w: 6, h: 8},
    pins: () => [...rowOfPins(["g", "f", "COM", "a", "b"], 0, 0), ...rowOfPins(["e", "d", "COM2", "c", "dp"], 0, 6)],
    groups: () => [["COM", "COM2"]], defaults: {common: "cathode", color: "red"},
    props: [choice("common", "Common pin", [{value: "cathode", label: "Cathode (GND)"}, {value: "anode", label: "Anode (5V)"}]), choice("color", "Colour", LED_COLORS)],
    help: "One digit, eight LEDs with a shared common pin. Each segment needs a resistor.",
  },
  buzzer: {
    name: "Buzzer", category: "Output", bounds: {x: -2, y: -6, w: 6, h: 7},
    pins: () => [{name: "+", x: 0, y: 0}, {name: "-", x: 2, y: 0}], defaults: {},
    props: [], help: "Piezo buzzer. Drive + with tone() and connect - to GND.",
  },
  lcd16x2: {
    name: "LCD 16x2", category: "Output", bounds: {x: -8, y: -1, w: 31, h: 15},
    pins: () => rowOfPins(["VSS", "VDD", "V0", "RS", "RW", "E", "D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "A", "K"]), defaults: {},
    props: [], help: "HD44780 character display. 4-bit mode: RS, E, D4-D7. VSS to GND, VDD to 5V, V0 to GND for contrast, K to GND, A to 5V.",
  },
  servo: {
    name: "Servo", category: "Output", bounds: {x: -4, y: -8, w: 14, h: 9},
    pins: () => rowOfPins(["GND", "V+", "SIG"]), defaults: {},
    props: [], help: "Hobby servo. SIG takes the pulse (Servo library), V+ to 5V, GND to GND.",
  },
  neopixel: {
    name: "NeoPixel strip", category: "Output", bounds: {x: -2, y: -5, w: 4, h: 6},
    boundsOf: props => ({x: -2, y: -5, w: Math.max(4, NEOPIXEL_PITCH * props.count + 3), h: 6}),
    pins: () => rowOfPins(["5V", "DIN", "GND"]), defaults: {count: 8},
    props: [choice("count", "Pixels", [4, 8, 12, 16])],
    help: "Addressable RGB LEDs on one data wire (800 kHz). 5V, DIN, GND.",
  },
  button: {
    name: "Push button", category: "Input", bounds: {x: -1, y: -1, w: 4, h: 5},
    pins: () => [{name: "L1", x: 0, y: 0}, {name: "R1", x: 2, y: 0}, {name: "L2", x: 0, y: 3}, {name: "R2", x: 2, y: 3}],
    groups: () => [["L1", "L2"], ["R1", "R2"]], defaults: {pressed: false},
    props: [], help: "Press with the mouse. Joins the left pair of legs to the right pair.",
  },
  pot: {
    name: "Potentiometer", category: "Input", bounds: {x: -1, y: -5, w: 4, h: 6},
    pins: () => rowOfPins(["1", "W", "3"]), defaults: {ohms: 10000, position: 0.5},
    props: [choice("ohms", "Resistance", [1000, 10000, 100000]), range("position", "Knob", 0, 1, 0.01, "", true)],
    help: "Three legs: ends 1 and 3, wiper W. Wiper voltage follows the knob.",
  },
  tmp36: {
    name: "Temperature sensor", category: "Input", bounds: {x: -1, y: -3, w: 4, h: 4},
    pins: () => rowOfPins(["VS", "OUT", "GND"]), defaults: {tempC: 22},
    props: [range("tempC", "Temperature", -40, 125, 0.5, "\u00B0C", true)], // the TMP36 datasheet range: the real sensor reads nothing outside it
    help: "Analog sensor: OUT = 0.5 V + 10 mV per \u00B0C (TMP36 style). Read with analogRead.",
  },
  hcsr04: {
    name: "Ultrasonic sensor", category: "Input", bounds: {x: -7, y: -9, w: 18, h: 10},
    pins: () => rowOfPins(["VCC", "TRIG", "ECHO", "GND"]), defaults: {distanceCm: 60},
    props: [range("distanceCm", "Distance", 2, 400, 1, "cm", true)], // the HC-SR04 datasheet range: the real sensor gets no echo outside it
    help: "Distance sensor. A 10 us pulse on TRIG, then ECHO stays high 58 us per cm. Use pulseIn.",
  },
  resistor: {
    name: "Resistor", category: "Passive", bounds: {x: -1, y: -1, w: 6, h: 2},
    boundsOf: props => ({x: -1, y: -1, w: (props.span ?? 4) + 2, h: 2}),
    pins: props => [{name: "1", x: 0, y: 0}, {name: "2", x: props.span ?? 4, y: 0}], defaults: {ohms: 220, span: 4},
    props: [choice("ohms", "Resistance", RESISTOR_VALUES.map(v => ({value: v, label: v >= 1000 ? `${v / 1000}k` : `${v}`}))), choice("span", "Leg span", [3, 4, 5, 6, 7, 8])],
    help: "Limits current. 220 ohm is right for an LED on 5 V.",
  },
};

/** Part types in palette order, grouped by category. */
export const PALETTE_ORDER = ["led", "rgb_led", "resistor", "button", "pot", "buzzer", "seg7", "lcd16x2", "servo", "neopixel", "tmp36", "hcsr04"];

/**
 * Pure function. Rotates a local offset by `rot` degrees clockwise (screen space).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} rot - 0, 90, 180 or 270
 * @returns {[number, number]}
 *
 * @example rotateOffset(2, 0, 90) // [0, 2]  (2 to the right becomes 2 down)
 * @example rotateOffset(2, 1, 180) // [-2, -1]
 */
export function rotateOffset(x, y, rot) {
  const turns = ((rot % 360) + 360) % 360 / 90;
  if (turns === 0) return [x, y];
  if (turns === 1) return [-y, x];
  if (turns === 2) return [-x, -y];
  return [y, -x];
}

/**
 * Pure function. Part definition for a type; throws for an unknown type.
 *
 * @example partDef("led").name // "LED"
 */
export function partDef(type) {
  const def = PART_TYPES[type];
  if (!def) throw new Error(`Unknown part type "${type}"`);
  return def;
}

/**
 * Pure function. A part's props with the type's defaults filled in.
 *
 * @example fullProps({type: "led", props: {}}) // {color: "red"}
 */
export function fullProps(part) {
  return {...partDef(part.type).defaults, ...part.props};
}

/**
 * Pure function. World position of each pin of a part: [{name, x, y}], after rotation and translation.
 *
 * @example worldPins({type: "led", x: 5, y: 2, rot: 90, props: {}}) // [{name: "A", x: 5, y: 2}, {name: "K", x: 5, y: 3}]
 */
export function worldPins(part) {
  return partDef(part.type).pins(fullProps(part)).map(pin => {
    const [dx, dy] = rotateOffset(pin.x, pin.y, part.rot ?? 0);
    return {name: pin.name, x: part.x + dx, y: part.y + dy};
  });
}

/**
 * Pure function. World bounding box of a part [{x, y, w, h}] after rotation (for drawing handles and hit tests).
 *
 * @example worldBounds({type: "led", x: 5, y: 2, rot: 0, props: {}}) // {x: 4, y: -1, w: 3, h: 4}
 */
export function worldBounds(part) {
  const def = partDef(part.type);
  const {x, y, w, h} = def.boundsOf ? def.boundsOf(fullProps(part)) : def.bounds;
  const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([cx, cy]) => rotateOffset(cx, cy, part.rot ?? 0));
  const xs = corners.map(c => c[0]), ys = corners.map(c => c[1]);
  const left = Math.min(...xs), top = Math.min(...ys);
  return {x: part.x + left, y: part.y + top, w: Math.max(...xs) - left, h: Math.max(...ys) - top};
}

/** Pure function. Key of a grid point, used in maps. @example pointKey(3, 4) // "3,4" */
export const pointKey = (x, y) => `${x},${y}`;

/**
 * Pure function. Builds the nets of a circuit with a union-find over pins and grid points.
 *
 * Returns `{netOf(partId, pinName) -> net id or -1, nets: [{id, pins: ["partId.pin"], points: ["x,y"]}], netAtPoint(x, y)}`.
 * A net id is a small integer. Pins of the same part that are in one internal group share a net. A wire endpoint that
 * lies on no pin still forms a point node, so two wires can meet in mid-air.
 *
 * @param {{parts: object[], wires: object[]}} circuit
 *
 * @example
 * const c = {parts: [{id: "u", type: "uno", x: 0, y: 0, rot: 0, props: {}}, {id: "r", type: "resistor", x: 4, y: 0, rot: 0, props: {}}], wires: []};
 * const nets = buildNets(c);
 * nets.netOf("u", "D13") === nets.netOf("r", "1") // true: both sit on grid point (4, 0)
 */
export function buildNets(circuit) {
  const parent = new Map();
  const find = key => {
    if (!parent.has(key)) parent.set(key, key);
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root);
    while (parent.get(key) !== root) { const next = parent.get(key); parent.set(key, root); key = next; }
    return root;
  };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const pinIds = [];
  for (const part of circuit.parts) {
    const pins = worldPins(part);
    for (const pin of pins) {
      const id = `${part.id}.${pin.name}`;
      pinIds.push(id);
      union(id, `@${pointKey(pin.x, pin.y)}`);
    }
    for (const group of partDef(part.type).groups?.(fullProps(part)) ?? []) {
      for (let i = 1; i < group.length; i++) union(`${part.id}.${group[0]}`, `${part.id}.${group[i]}`);
    }
  }
  for (const wire of circuit.wires) union(`@${pointKey(...wire.a)}`, `@${pointKey(...wire.b)}`);
  const ids = new Map();
  const nets = [];
  const netOfKey = key => {
    const root = find(key);
    if (!ids.has(root)) { ids.set(root, nets.length); nets.push({id: nets.length, pins: [], points: []}); }
    return ids.get(root);
  };
  for (const id of pinIds) nets[netOfKey(id)].pins.push(id);
  for (const key of parent.keys()) if (key.startsWith("@")) nets[netOfKey(key)].points.push(key.slice(1));
  return {
    nets,
    netOf: (partId, pin) => parent.has(`${partId}.${pin}`) ? netOfKey(`${partId}.${pin}`) : -1,
    netAtPoint: (x, y) => parent.has(`@${pointKey(x, y)}`) ? netOfKey(`@${pointKey(x, y)}`) : -1,
  };
}

/**
 * Pure function. Next unused id for a part type or wire ("led1", "led2", "w3").
 *
 * @example nextId([{id: "led1"}, {id: "led2"}], "led") // "led3"
 */
export function nextId(items, prefix) {
  const used = new Set(items.map(item => item.id));
  for (let n = 1; ; n++) if (!used.has(`${prefix}${n}`)) return `${prefix}${n}`;
}
