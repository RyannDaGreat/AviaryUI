import {DcSolver, GROUND} from "./solver.js";
import {
  MCU_PIN_COUNT, VCC_VOLTS,
} from "./constants.js";
import {PULLUP_SIEMENS} from "./netLevel.js";

/** Series resistance of an AVR output pin (ohm). */
export const PIN_OUTPUT_OHMS = 25;
/** An LED is at full brightness at this current (A); the brightness curve saturates there. */
export const LED_FULL_BRIGHT_AMPS = 0.015;
/** A closed switch (ohm). A zero would be an infinite conductance. */
export const SWITCH_CLOSED_OHMS = 0.01;
/** Lowest resistance a resistor or pot segment may have (ohm): zero would be an infinite conductance. */
export const MIN_RESISTANCE_OHMS = 0.01;
/** A component whose PWM pins number at most this many is solved exactly (2^m combinations); more are sampled. */
export const EXACT_MAX_DYNAMIC_PINS = 4;
/** Number of sample phases when more pins than that carry PWM or a tone. */
export const SAMPLE_COUNT = 16;
/** Fractional part of the golden ratio: spaces the per-pin shifts of the sample sequence far apart. */
const GOLDEN_RATIO_FRACTION = 0.6180339887498949;

/**
 * Pure function. Radical inverse (van der Corput) of `index` in `base`: a low-discrepancy number in [0, 1).
 *
 * @param {number} index - 1, 2, 3...
 * @param {number} base - 2, 3, 5...
 * @returns {number}
 *
 * @example radicalInverse(1, 2) // 0.5
 * @example radicalInverse(3, 2) // 0.75
 * @example radicalInverse(2, 3) // 0.666...
 */
export function radicalInverse(index, base) {
  let result = 0, scale = 1 / base;
  for (let n = index; n > 0; n = Math.floor(n / base), scale /= base) result += (n % base) * scale;
  return result;
}

/**
 * Pure function. The number pin `pin` compares with its duty in sample `k`: the base-2 van der Corput value of k
 * (evenly spread, 16 samples are the multiples of 1/16) rotated by a per-pin shift so that pins do not line up.
 *
 * @param {number} pin - MCU pin index
 * @param {number} k - sample index, 0..SAMPLE_COUNT-1
 * @returns {number} in [0, 1)
 *
 * @example sampleNumber(0, 0) // 0.618...  (pin 0's shift)
 * @example new Set(Array.from({length: 16}, (_, k) => sampleNumber(3, k).toFixed(4))).size // 16
 */
export function sampleNumber(pin, k) {
  return (radicalInverse(k, 2) + GOLDEN_RATIO_FRACTION * (pin + 1)) % 1;
}

/** `SAMPLE_TABLE[pin * SAMPLE_COUNT + k]` = sampleNumber(pin, k). */
const SAMPLE_TABLE = Float64Array.from({length: MCU_PIN_COUNT * SAMPLE_COUNT}, (_, i) => sampleNumber(Math.floor(i / SAMPLE_COUNT), i % SAMPLE_COUNT));

/**
 * Pure function. Perceived LED brightness 0..1 from the mean of clamp(I / 15 mA).
 *
 * @param {number} meanLight - 0..1
 * @param {number} meanAmps - mean current, A
 * @returns {number}
 *
 * @example ledBrightness(1, 0.015) // 1
 * @example ledBrightness(0.5, 0.0075) // 0.659...
 * @example ledBrightness(0.001, 0.00001) // 0  (below 0.05 mA)
 */
export function ledBrightness(meanLight, meanAmps) {
  const DARK_BELOW_AMPS = 0.00005;
  const PERCEPTION_EXPONENT = 0.6;
  return meanAmps < DARK_BELOW_AMPS ? 0 : Math.pow(Math.min(1, meanLight), PERCEPTION_EXPONENT);
}

/**
 * Collects the elements parts add to the circuit. Endpoints are net ids; `GROUND` is the 0 V node. The same objects
 * feed the level resolver (resistors) and the solver (all), and parts edit their `g`/`i`/`burnt` fields live.
 */
export class ElementBuilder {
  /** Command. Starts empty. */
  constructor() {
    this.resistors = [];
    this.diodes = [];
    this.sources = [];
  }

  /**
   * Command. Adds a resistor.
   *
   * @param {number} a - net
   * @param {number} b - net
   * @param {number} ohms
   * @returns {{a: number, b: number, g: number}} the element; change `g` (S) later to change the resistance
   */
  resistor(a, b, ohms) {
    const element = {a, b, g: 1 / Math.max(ohms, MIN_RESISTANCE_OHMS), switch: false};
    this.resistors.push(element);
    return element;
  }

  /** Command. Adds a switch between two nets: `g` is 0 when open; set it to `1 / SWITCH_CLOSED_OHMS` when closed. */
  switchBetween(a, b) {
    const element = {a, b, g: 0, switch: true};
    this.resistors.push(element);
    return element;
  }

  /**
   * Command. Adds an LED (piecewise-linear diode with a series resistance). `light` and `current` are written by the
   * solver (means over the sample phases); `mem` is the burn state (`burnt` removes it from the circuit, `overCycles` is the burn timer); the simulator swaps in a persistent record.
   *
   * @param {number} anode - net
   * @param {number} cathode - net
   * @param {number} forwardVolts
   * @param {number} seriesOhms
   * @param {string} owner - part id
   * @returns {object}
   */
  diode(anode, cathode, forwardVolts, seriesOhms, owner) {
    const element = {a: anode, k: cathode, g: 1 / seriesOhms, vf: forwardVolts, owner, mem: {burnt: false, overCycles: 0}, light: 0, current: 0};
    this.diodes.push(element);
    return element;
  }

  /** Command. Adds a Norton source: conductance `g` between a and b, and `i` amps pushed into a. */
  source(a, b, g, i) {
    const element = {a, b, g, i, pin: -1};
    this.sources.push(element);
    return element;
  }
}

/** Result arrays of one component solve; every entry is a time-weighted mean. */
class ComponentResult {
  /** Command. @param {number} nodeCount @param {number} diodeCount @param {number} pinCount */
  constructor(nodeCount, diodeCount, pinCount) {
    this.v = new Float64Array(nodeCount);
    this.light = new Float64Array(diodeCount);
    this.current = new Float64Array(diodeCount);
    this.pinAmps = new Float64Array(pinCount);
    this.nonConverged = 0;
  }

  /** Command. Zeroes everything before a new solve. */
  clear() {
    this.v.fill(0); this.light.fill(0); this.current.fill(0); this.pinAmps.fill(0);
    this.nonConverged = 0;
  }
}

/** A connected piece of the circuit with its own small solver; solved independently of the others. */
export class Component {
  /**
   * Command.
   *
   * @param {number[]} nets - net id of each local node (the nodes that are not fixed rails come first or not; any order)
   * @param {Float64Array} fixed - fixed voltage per local node, NaN = unknown
   * @param {{resistors: object[], diodes: object[], sources: object[], pinSources: object[]}} elements - original
   *   elements with net-id endpoints; `pinSources` are Norton sources of MCU pins (`pin` field set)
   */
  constructor(nets, fixed, {resistors, diodes, sources, pinSources}) {
    this.nets = nets;
    const local = new Map(nets.map((net, i) => [net, i]));
    const node = net => net === GROUND ? GROUND : local.get(net);
    this.resistorRefs = resistors;
    this.diodeRefs = diodes;
    this.sourceRefs = [...sources, ...pinSources];
    this.pinSources = pinSources;
    this.pinSourceStart = sources.length;
    this.solver = new DcSolver({
      nodeCount: nets.length, fixed,
      resistors: resistors.map(r => ({a: node(r.a), b: node(r.b), g: r.g})),
      diodes: diodes.map(d => ({a: node(d.a), k: node(d.k), g: d.g, vf: d.vf})),
      sources: this.sourceRefs.map(s => ({a: node(s.a), b: node(s.b), g: s.g, i: s.i})),
    });
    this.pinIndices = pinSources.map(s => s.pin);
    this.pinNodes = pinSources.map(s => local.get(s.a));
    this.highNow = new Uint8Array(pinSources.length);
    this.dynamic = new Int32Array(pinSources.length);
    this.mean = new ComponentResult(nets.length, diodes.length, pinSources.length);
    this.instant = new ComponentResult(nets.length, diodes.length, pinSources.length);
    /** Solution bookkeeping, used by the simulator to skip solves whose inputs did not change. */
    this.key = NaN;
    this.epoch = -1;
    this.solvedAtCycle = -Infinity;
    this.wasSampled = false;
    this.instantKey = NaN;
    this.instantEpoch = -1;
  }

  /** Command. Copies the live values of parts' elements into the solver's local copies. */
  syncElements() {
    const {solver} = this;
    this.resistorRefs.forEach((r, n) => { solver.resistors[n].g = r.g; });
    this.diodeRefs.forEach((d, n) => { solver.diodes[n].g = d.mem.burnt ? 0 : d.g; });
    for (let n = 0; n < this.pinSourceStart; n++) { solver.sources[n].g = this.sourceRefs[n].g; solver.sources[n].i = this.sourceRefs[n].i; }
  }

  /**
   * Query. Number that identifies the digital state of this component's pins: mode and level of each, base 4. Equal
   * keys mean equal inputs for a static solve. Exact up to 26 pins.
   *
   * @param {Uint8Array} mode - per MCU pin 0..19: 0 in, 1 out, 2 pullup
   * @param {Uint8Array} level - per MCU pin: output level 0/1
   * @returns {number}
   */
  stateKey(mode, level) {
    let key = 0;
    for (const pin of this.pinIndices) key = key * 4 + (mode[pin] === 1 ? 2 + level[pin] : mode[pin] === 2 ? 1 : 0);
    return key;
  }

  /**
   * Command. Solves the component and writes the time-averaged result into `result`.
   *
   * Instant: pins use their current `level`. Otherwise an output pin with 0 < duty < 1 is dynamic (PWM, a tone, a
   * recent edge) and the result is the mean over its duty: exact when at most EXACT_MAX_DYNAMIC_PINS pins are
   * dynamic (all 2^m high/low combinations, weighted by the duties, pins taken as independent), else the mean of
   * SAMPLE_COUNT phases with one shifted low-discrepancy sequence per pin. Output pins with duty 0 or 1 are static.
   *
   * @param {Uint8Array} mode - per MCU pin: 0 in, 1 out, 2 pullup
   * @param {Uint8Array} level - per MCU pin: current output level
   * @param {Float64Array} duty - per MCU pin: fraction of time high (read for output pins when not instant)
   * @param {boolean} instant - use the current levels, not the duties
   * @param {ComponentResult} result
   */
  solve(mode, level, duty, instant, result) {
    this.syncElements();
    result.clear();
    const {highNow, dynamic} = this;
    let dynamicCount = 0;
    this.pinIndices.forEach((pin, n) => {
      highNow[n] = instant ? level[pin] : (duty[pin] >= 1 ? 1 : 0);
      if (!instant && mode[pin] === 1 && duty[pin] > 0 && duty[pin] < 1) dynamic[dynamicCount++] = n;
    });
    if (dynamicCount <= EXACT_MAX_DYNAMIC_PINS) {
      for (let state = 0; state < 1 << dynamicCount; state++) {
        let weight = 1;
        for (let j = 0; j < dynamicCount; j++) {
          const n = dynamic[j], on = (state >> j) & 1;
          highNow[n] = on;
          weight *= on ? duty[this.pinIndices[n]] : 1 - duty[this.pinIndices[n]];
        }
        if (weight > 0) this.solveState(mode, weight, result);
      }
      return;
    }
    for (let k = 0; k < SAMPLE_COUNT; k++) {
      for (let j = 0; j < dynamicCount; j++) {
        const pin = this.pinIndices[dynamic[j]];
        highNow[dynamic[j]] = SAMPLE_TABLE[pin * SAMPLE_COUNT + k] < duty[pin] ? 1 : 0;
      }
      this.solveState(mode, 1 / SAMPLE_COUNT, result);
    }
  }

  /** Command. One solve with the pins at `highNow`; adds `weight` times its quantities into `result`. */
  solveState(mode, weight, result) {
    const {solver} = this;
    this.pinSources.forEach((source, n) => {
      const s = solver.sources[this.pinSourceStart + n], pin = source.pin;
      if (mode[pin] === 1) { s.g = 1 / PIN_OUTPUT_OHMS; s.i = this.highNow[n] ? VCC_VOLTS / PIN_OUTPUT_OHMS : 0; }
      else if (mode[pin] === 2) { s.g = PULLUP_SIEMENS; s.i = VCC_VOLTS * PULLUP_SIEMENS; }
      else { s.g = 0; s.i = 0; }
    });
    solver.solve();
    if (!solver.converged) result.nonConverged++;
    for (let i = 0; i < solver.nodeCount; i++) result.v[i] += weight * solver.v[i];
    for (let n = 0; n < this.diodeRefs.length; n++) {
      const amps = solver.diodeCurrent[n];
      result.light[n] += weight * Math.min(1, Math.max(0, amps / LED_FULL_BRIGHT_AMPS));
      result.current[n] += weight * amps;
    }
    for (let n = 0; n < this.pinSources.length; n++) {
      const s = solver.sources[this.pinSourceStart + n];
      result.pinAmps[n] += weight * (s.i - s.g * solver.voltage(this.pinNodes[n]));
    }
  }

  /** Command. Copies the mean result into the elements parts read (`light`, `current`) and into `netVolts`. */
  publish(result, netVolts) {
    this.diodeRefs.forEach((d, n) => { d.light = result.light[n]; d.current = result.current[n]; });
    this.nets.forEach((net, i) => { netVolts[net] = result.v[i]; });
  }
}

/**
 * Pure function. Cuts the elements into independent components: nets joined by elements form one, rails (fixed
 * voltage) and ground do not join anything. Lone MCU pin sources on a bare net are dropped (nothing reads them).
 *
 * @param {{netCount: number, fixedVolts: Float64Array}} wiring
 * @param {ElementBuilder} builder
 * @param {object[]} pinSources - Norton sources of the MCU pins, `pin` set, a = the pin's net, b = GROUND
 * @returns {Component[]}
 *
 * @example
 * // builder with one resistor between net 1 (5 V rail) and net 2: one component with the single unknown node 2
 */
export function buildComponents(wiring, builder, pinSources) {
  const {netCount, fixedVolts} = wiring;
  const parent = Int32Array.from({length: netCount}, (_, i) => i);
  /** Command. Union-find root of net n (halves paths as it goes). */
  const find = n => { while (parent[n] !== n) { parent[n] = parent[parent[n]]; n = parent[n]; } return n; };
  /** Pure function. True for a net whose voltage the solver must find (not ground, not a rail). */
  const isUnknown = net => net !== GROUND && Number.isNaN(fixedVolts[net]);
  /** Command. Joins the unknown nets a and b. */
  const union = (a, b) => { if (isUnknown(a) && isUnknown(b)) parent[find(a)] = find(b); };
  /** Pure function. The two nets an element connects (diodes: anode, cathode). */
  const endpoints = element => element.k === undefined ? [element.a, element.b] : [element.a, element.k];
  const all = [...builder.resistors, ...builder.diodes, ...builder.sources, ...pinSources];
  for (const element of all) { const [a, b] = endpoints(element); union(a, b); }
  /** Command. Root of the component an element belongs to, or -1 when all its ends are rails. */
  const anchor = element => { const [a, b] = endpoints(element); return isUnknown(a) ? find(a) : isUnknown(b) ? find(b) : -1; };
  const groups = new Map();
  /** Command. The group record for a component root (created on first use). */
  const group = root => {
    if (!groups.has(root)) groups.set(root, {unknown: new Set(), resistors: [], diodes: [], sources: [], pinSources: [], fixedNets: new Set()});
    return groups.get(root);
  };
  let loneId = netCount;
  /** Command. Files an element into its component group. */
  const place = (element, kind) => {
    const root = anchor(element);
    const g = group(root === -1 ? loneId++ : root);
    g[kind].push(element);
    for (const net of endpoints(element)) { if (isUnknown(net)) g.unknown.add(net); else if (net !== GROUND) g.fixedNets.add(net); }
  };
  builder.resistors.forEach(e => place(e, "resistors"));
  builder.diodes.forEach(e => place(e, "diodes"));
  builder.sources.forEach(e => place(e, "sources"));
  pinSources.forEach(e => place(e, "pinSources"));
  const components = [];
  for (const g of groups.values()) {
    const lonePin = g.resistors.length + g.diodes.length + g.sources.length === 0 && g.pinSources.length === 1 && isUnknown(g.pinSources[0].a);
    if (lonePin) continue;
    const nets = [...g.unknown, ...g.fixedNets];
    const fixed = Float64Array.from(nets, net => fixedVolts[net]);
    components.push(new Component(nets, fixed, g));
  }
  return components;
}

