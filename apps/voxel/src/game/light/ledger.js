/**
 * The Lumen Ledger: an off-hand overlay that reads only parts you have inspected. Inspecting is holding use on a part for
 * INSPECT_SECONDS (the sealed housing opens). A reading shows milli-lumens in and out and the rule acting on the part, never a
 * direction and never a cause. Every finished inspection stamps the reading: the one before it is kept, so the overlay can show
 * before and after of a change you made in between.
 */
import {INSPECT_SECONDS} from "./constants.js";
import {fmtLm} from "./parts.js";

/** Parts listed in the overlay (nearest first); the panel is this many rows tall on screen. */
const LIST_ROWS = 6;
/** Inspected parts farther than this (blocks) are not listed. */
const LIST_RADIUS = 32;

/**
 * Pure function. A reading as the short strings the overlay prints.
 *
 * @param {{inMlm: number, outMlm: number}} r
 * @returns {{in: string, out: string}}
 *
 * @example formatReading({inMlm: 5200, outMlm: 4900}) // {in: "5.2", out: "4.9"}
 */
export const formatReading = r => ({in: fmtLm(r.inMlm), out: fmtLm(r.outMlm)});

export class Ledger {
  /** @param {import("./net.js").LightNet} net */
  constructor(net) {
    this.net = net;
    this.progress = 0;
    this.target = -1;
    this.done = null;
  }

  /**
   * Command. Advances the inspection while the Ledger is held and use is held on a part; returns the key of a part that was just opened.
   *
   * @param {number} dt - seconds
   * @param {object|null} part - the part under the crosshair
   * @param {boolean} active - ledger in hand and use held
   * @returns {number|null}
   */
  update(dt, part, active) {
    if (!active) this.done = null; // releasing use allows the next inspection of the same part
    if (!active || !part || part.key === this.done) { this.progress = 0; this.target = -1; return null; }
    if (part.key !== this.target) { this.target = part.key; this.progress = 0; }
    this.progress += dt / INSPECT_SECONDS;
    if (this.progress < 1) return null;
    this.progress = 0;
    this.stamp(part);
    this.done = part.key; // one stamp per press
    return part.key;
  }

  /** Command. Marks a part inspected and stamps its reading (the stamp before it becomes "before"). */
  stamp(part) {
    const r = this.net.reading(part), prev = this.net.stamps.get(part.key);
    this.net.inspected.add(part.key);
    this.net.stamps.set(part.key, {before: prev ? prev.after : null, after: {inMlm: r.inMlm, outMlm: r.outMlm}});
  }

  /**
   * Query. What the overlay shows: the inspection progress, the part under the crosshair, and the inspected parts near the player.
   * Sealed (never inspected) parts show nothing but their name.
   *
   * @param {object|null} aimed - part under the crosshair
   * @param {number[]} at - player position [x, y, z]
   * @returns {{progress: number, aimed: object|null, rows: object[]}}
   */
  view(aimed, at) {
    const row = part => {
      const key = part.key, open = this.net.inspected.has(key), stamp = this.net.stamps.get(key);
      if (!open) return {key, name: this.net.reading(part).name, sealed: true};
      const r = this.net.reading(part);
      return {key, name: r.name, sealed: false, in: fmtLm(r.inMlm), out: fmtLm(r.outMlm), rule: r.rule,
        before: stamp?.before ? formatReading(stamp.before) : null, after: stamp?.after ? formatReading(stamp.after) : null, dIn: stamp?.before ? fmtLm(r.inMlm - stamp.before.inMlm) : null};
    };
    const rows = [];
    for (const key of this.net.inspected) {
      const part = this.net.parts.get(key);
      if (!part || Math.hypot(part.x - at[0], part.z - at[2]) > LIST_RADIUS) continue;
      rows.push({d: Math.hypot(part.x - at[0], part.y - at[1], part.z - at[2]), row: row(part)});
    }
    rows.sort((a, b) => a.d - b.d);
    return {progress: this.progress, aimed: aimed ? row(aimed) : null, rows: rows.slice(0, LIST_ROWS).map(r => r.row)};
  }
}
