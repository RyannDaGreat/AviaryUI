import {CYCLES_PER_MS} from "./constants.js";

/** Length of the duty window (ms of simulated time). */
export const DUTY_WINDOW_MS = 50;
/** The window is cut into this many bins; the bin ring keeps per-edge cost constant however fast the pin toggles. */
const BIN_COUNT = 16;
const BIN_CYCLES = Math.round(DUTY_WINDOW_MS * CYCLES_PER_MS / BIN_COUNT);
const WINDOW_CYCLES = BIN_CYCLES * BIN_COUNT;

/**
 * Tracks one pin's level over the last ~50 ms of CPU time without storing edges: high time and edge count per time
 * bin in a ring. Cost per edge is O(1) even for an 800 kHz stream.
 */
export class PinTrace {
  /** Command. Starts low at cycle 0. */
  constructor() {
    this.highCycles = new Float64Array(BIN_COUNT);
    this.edgeCount = new Int32Array(BIN_COUNT);
    this.reset();
  }

  /** Command. Forgets all history: level low, time 0. */
  reset() {
    this.highCycles.fill(0);
    this.edgeCount.fill(0);
    this.level = 0;
    this.lastCycle = 0;
    this.bin = 0;
  }

  /**
   * Command. Accounts the time from the last call up to `cycle` at the current level, rolling the bin ring forward.
   *
   * @param {number} cycle - CPU cycle count, never smaller than the previous call's
   */
  advanceTo(cycle) {
    if (cycle - this.lastCycle >= WINDOW_CYCLES) { this.jumpTo(cycle); return; }
    while (this.lastCycle < cycle) {
      const binEnd = (this.bin + 1) * BIN_CYCLES;
      const stop = Math.min(cycle, binEnd);
      if (this.level) this.highCycles[this.bin % BIN_COUNT] += stop - this.lastCycle;
      this.lastCycle = stop;
      if (stop === binEnd) this.enterBin(this.bin + 1);
    }
  }

  /** Command. Fast path of advanceTo for a gap longer than the whole window: every old bin is all-high or all-low. */
  jumpTo(cycle) {
    this.highCycles.fill(this.level ? BIN_CYCLES : 0);
    this.edgeCount.fill(0);
    this.bin = Math.floor(cycle / BIN_CYCLES);
    this.highCycles[this.bin % BIN_COUNT] = this.level ? cycle - this.bin * BIN_CYCLES : 0;
    this.lastCycle = cycle;
  }

  /** Command. Makes `bin` the current bin and clears its slot. */
  enterBin(bin) {
    this.bin = bin;
    this.highCycles[bin % BIN_COUNT] = 0;
    this.edgeCount[bin % BIN_COUNT] = 0;
  }

  /**
   * Command. Records that the pin is now at `level` as of `cycle`.
   *
   * @param {number} cycle
   * @param {number} level - 0 or 1
   */
  set(cycle, level) {
    this.advanceTo(cycle);
    if (level === this.level) return;
    this.level = level;
    this.edgeCount[this.bin % BIN_COUNT]++;
  }

  /**
   * Command (advances the internal clock). Fraction of the last ~50 ms the pin was high, 0..1.
   *
   * @param {number} cycle - now
   * @returns {number}
   *
   * @example
   * const t = new PinTrace(); t.set(0, 1); t.set(400000, 0); t.duty(799999).toFixed(2) // "0.50"
   */
  duty(cycle) {
    this.advanceTo(cycle);
    const covered = Math.min(cycle, (BIN_COUNT - 1) * BIN_CYCLES + (cycle - this.bin * BIN_CYCLES));
    if (covered <= 0) return this.level;
    let high = 0;
    for (let i = 0; i < BIN_COUNT; i++) high += this.highCycles[i];
    return Math.min(1, high / covered);
  }

  /**
   * Command (advances the internal clock). Number of edges in the last ~50 ms.
   *
   * @param {number} cycle - now
   * @returns {number}
   */
  edges(cycle) {
    this.advanceTo(cycle);
    let count = 0;
    for (let i = 0; i < BIN_COUNT; i++) count += this.edgeCount[i];
    return count;
  }
}
