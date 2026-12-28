import {
  DRIVE_HIGH, DRIVE_LOW, DRIVE_PULLUP, LEVEL_FLOATING, LOGIC_THRESHOLD_VOLTS, VCC_VOLTS,
} from "./constants.js";

/** Conductance of the internal pull-up (S): 30 kohm. */
export const PULLUP_SIEMENS = 1 / 30_000;

/**
 * Pure function. Combines two strong drive levels on one net; "no drive" is -1 and loses to anything. When a high and
 * a low drive meet, low wins (a short; the solver reports it, here we only need a defined answer).
 *
 * @param {number} a - 1, 0 or -1
 * @param {number} b - 1, 0 or -1
 * @returns {number}
 *
 * @example mergeLevels(-1, 1) // 1
 * @example mergeLevels(1, 0) // 0
 */
export function mergeLevels(a, b) {
  if (a < 0) return b;
  if (b < 0) return a;
  return Math.min(a, b);
}

/**
 * The fast structural level query. A net's level is decided by what drives it, with no matrix solve:
 *  1. strong drive on the net itself or on nets joined to it by a closed switch: rails, output pins, parts that drive
 *     (the ultrasonic ECHO). A high and a low together resolve low.
 *  2. otherwise one resistor hop: resistors to nets that are strongly driven, together with the internal pull-up
 *     (30 kohm to 5 V), form a divider; the level is whether its voltage is above half of VCC.
 *  3. otherwise floating (-1).
 * Resistors flagged `switch` are closed when g > 0 and merge the two nets; all others are resistive links.
 * Allocation-free after construction.
 */
export class LevelResolver {
  /**
   * Command.
   *
   * @param {{netCount: number, fixedLevel: Int8Array, mcuPinsOnNet: number[][], resistors: {a: number, b: number, g: number, switch?: boolean}[], pinDrive: Int8Array}} wiring
   *   `resistors` are the shared element objects: their `g` is read live; `pinDrive` is the shared per-pin drive array (MCU pins 0..19)
   */
  constructor({netCount, fixedLevel, mcuPinsOnNet, resistors, pinDrive}) {
    this.fixedLevel = fixedLevel;
    this.mcuPinsOnNet = mcuPinsOnNet;
    /** Drive of each MCU pin: DRIVE_LOW, DRIVE_HIGH, DRIVE_HIZ or DRIVE_PULLUP. Set by the simulator. */
    this.pinDrive = pinDrive;
    /** Level a part drives onto a net (the ultrasonic ECHO), or -1. Set by parts. */
    this.partDrive = new Int8Array(netCount).fill(-1);
    this.touch = Array.from({length: netCount}, () => []);
    for (const r of resistors) { this.touch[r.a].push(r); this.touch[r.b].push(r); }
    /** For a net with exactly one MCU pin and nothing else around it: that pin, else -1 (the fast path). */
    this.simplePin = Int16Array.from({length: netCount}, (_, net) =>
      mcuPinsOnNet[net].length === 1 && this.touch[net].length === 0 && fixedLevel[net] < 0 ? mcuPinsOnNet[net][0] : -1);
    this.seen = new Int32Array(netCount);
    this.stamp = 0;
    this.stack = new Int32Array(netCount);
    this.group = new Int32Array(netCount);
  }

  /**
   * Query. Strong drive of one net by itself: rail, output pins, part drive. -1 when nothing drives it.
   *
   * @param {number} net
   * @returns {number}
   */
  drivenLevel(net) {
    let level = mergeLevels(this.fixedLevel[net], this.partDrive[net]);
    for (const pin of this.mcuPinsOnNet[net]) {
      const drive = this.pinDrive[pin];
      if (drive === DRIVE_LOW || drive === DRIVE_HIGH) level = mergeLevels(level, drive);
    }
    return level;
  }

  /** Query. True when an MCU pin on the net has its pull-up on. */
  hasPullup(net) {
    for (const pin of this.mcuPinsOnNet[net]) if (this.pinDrive[pin] === DRIVE_PULLUP) return true;
    return false;
  }

  /**
   * Query. Logic level of a net: 1, 0 or LEVEL_FLOATING.
   *
   * @param {number} net
   * @returns {number}
   */
  level(net) {
    const simple = this.simplePin[net];
    if (simple >= 0 && this.partDrive[net] < 0) {
      const drive = this.pinDrive[simple];
      if (drive === DRIVE_LOW || drive === DRIVE_HIGH) return drive;
    }
    const groupSize = this.walkGroup(net);
    let strong = -1, pullupG = 0;
    for (let i = 0; i < groupSize; i++) {
      strong = mergeLevels(strong, this.drivenLevel(this.group[i]));
      if (this.hasPullup(this.group[i])) pullupG += PULLUP_SIEMENS;
    }
    if (strong >= 0) return strong;
    let weighted = pullupG * VCC_VOLTS, total = pullupG;
    for (let i = 0; i < groupSize; i++) {
      for (const r of this.touch[this.group[i]]) {
        if (r.switch || r.g <= 0) continue;
        const neighbour = this.drivenLevel(r.a === this.group[i] ? r.b : r.a);
        if (neighbour >= 0) { weighted += r.g * neighbour * VCC_VOLTS; total += r.g; }
      }
    }
    if (total === 0) return LEVEL_FLOATING;
    return weighted / total >= LOGIC_THRESHOLD_VOLTS ? 1 : 0;
  }

  /** Command. Collects `net` and every net joined to it by closed switches into `this.group`; returns the count. */
  walkGroup(net) {
    const {seen, stack, group} = this;
    const stamp = ++this.stamp;
    let top = 0, count = 0;
    stack[top++] = net;
    seen[net] = stamp;
    while (top > 0) {
      const current = stack[--top];
      group[count++] = current;
      for (const r of this.touch[current]) {
        if (!r.switch || r.g <= 0) continue;
        const other = r.a === current ? r.b : r.a;
        if (seen[other] !== stamp) { seen[other] = stamp; stack[top++] = other; }
      }
    }
    return count;
  }

  /**
   * Query. MCU pins whose drive can change `level(net)`: pins on the net, on nets joined by any switch (open or
   * closed), and on nets one resistor away from those. A rail net is a boundary: nothing is followed out of it.
   * Used to know whom to tell when a pin changes.
   *
   * @param {number} net
   * @returns {number[]} pin indices, no duplicates
   */
  influencingPins(net) {
    const joined = new Set([net]);
    const queue = [net];
    while (queue.length) {
      const current = queue.pop();
      if (this.fixedLevel[current] >= 0) continue;
      for (const r of this.touch[current]) {
        if (!r.switch) continue;
        for (const n of [r.a, r.b]) if (!joined.has(n)) { joined.add(n); queue.push(n); }
      }
    }
    const reach = new Set(joined);
    for (const n of joined) {
      if (this.fixedLevel[n] >= 0) continue;
      for (const r of this.touch[n]) if (!r.switch) { reach.add(r.a); reach.add(r.b); }
    }
    const pins = new Set();
    for (const n of reach) for (const p of this.mcuPinsOnNet[n]) pins.add(p);
    return [...pins];
  }
}
