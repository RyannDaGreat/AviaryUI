/**
 * The stall detector of the hang watchdog: a plain state machine that the watchdog worker (worker.js) feeds with the messages of the page and asks, on a timer, whether the page has
 * stopped. It has no clock and no storage of its own (the caller passes `now`), so it runs the same in the worker and in a node test.
 *
 * Message kinds (what the page posts, index.js):
 *   - a number: the page entered that phase (phases.js); it counts as a sign of life
 *   - {ctx}: where the player is (world, seed, position ...), a sign of life
 *   - {event}: something that happened (a menu opened, a world loaded), a sign of life
 *   - {pause: true|false}: the page is hidden or the game loop is stopped (the browser stops frames of a hidden tab): no stall is judged while paused
 */
import {phaseName} from "./phases.js";

/**
 * Milliseconds without a sign of life from the page before it counts as frozen. A frame takes 16 ms; the page posts a phase at every step of a frame, so a gap this long means one
 * synchronous step ran for 5 s. The slowest honest step seen (world load on a software renderer, about 1 frame per second) is under 3 s; Chrome itself offers "Page unresponsive" after about 10 s.
 */
export const STALL_MS = 5000;
/** How often the worker looks at the clock, in milliseconds. */
export const CHECK_MS = 1000;
/** A check that comes this many times later than planned means the whole browser process slept (a closed laptop, a frozen tab group): the gap says nothing about the page. */
export const SUSPEND_FACTOR = 3;
/** How many phase changes and events the worker remembers for the report. A freeze report with the last 20 events is what the owner asked for; the trail of phases is longer because a frame posts about 25 of them. */
export const EVENTS_KEPT = 20;
export const TRAIL_KEPT = 64;

/** Command. Appends `item` to `list` and drops the oldest beyond `keep`. @returns {Array} the same list */
const push = (list, item, keep) => { list.push(item); if (list.length > keep) list.shift(); return list; };

export class StallDetector {
  constructor() {
    this.meta = {};          // version and the like, set once by the page ({meta})
    this.ctx = null;         // the last {ctx} of the page
    this.phase = 0;
    this.lastAt = null;      // time of the last sign of life, null until the page said anything
    this.lastCheck = null;   // time of the last check()
    this.paused = false;
    this.trail = [];         // [{phase, at}] the last phase changes
    this.events = [];        // [{text, at}] the last events
    this.stalled = null;     // the report of the stall in progress, or null
  }

  /**
   * Command. Takes one message of the page. A sign of life after a stall ends the stall.
   *
   * @param {number|object} msg - see the file comment
   * @param {number} now - ms on the worker's clock
   * @returns {object|null} the finished report ({recovered: true, recoveredAfterMs}) when this message ended a stall, else null
   */
  message(msg, now) {
    if (typeof msg === "number") { this.phase = msg; push(this.trail, {phase: msg, at: now}, TRAIL_KEPT); }
    else if (msg.pause !== undefined) { this.paused = msg.pause; if (!msg.pause) this.lastAt = now; return this.recover(now); }
    else if (msg.meta) { Object.assign(this.meta, msg.meta); return null; }
    else if (msg.ctx) this.ctx = msg.ctx;
    else if (msg.event) push(this.events, {text: msg.event, at: now}, EVENTS_KEPT);
    else throw new Error(`hang watchdog: unknown message ${JSON.stringify(msg)}`);
    this.lastAt = now;
    return this.recover(now);
  }

  /** Command. If a stall is in progress, ends it and returns its report with the time it lasted. @param {number} now @returns {object|null} */
  recover(now) {
    if (!this.stalled) return null;
    const done = {...this.stalled, stalledMs: now - this.lastStallFrom, recovered: true};
    this.stalled = null;
    return done;
  }

  /**
   * Command. Looks at the clock. Returns a report when the page has just stopped and again at every later check while it stays stopped (with the time so far), else null.
   *
   * @param {number} now - ms on the worker's clock
   * @returns {object|null} {recovered: false, stalledMs, phase, ...} (see `buildReport`)
   *
   * @example // d.message(15, 0); d.check(STALL_MS - 1) // null; d.check(STALL_MS + 1).phase // "render"
   */
  check(now) {
    const slept = this.lastCheck !== null && now - this.lastCheck > CHECK_MS * SUSPEND_FACTOR;
    this.lastCheck = now;
    if (slept && !this.stalled) { this.lastAt = now; return null; }
    if (this.paused || this.lastAt === null || now - this.lastAt < STALL_MS) return null;
    this.lastStallFrom = this.lastAt;
    this.stalled = buildReport(this, now);
    return this.stalled;
  }
}

/**
 * Pure function (reads the detector). The report of a stall at time `now`: where it stuck and what led up to it. Times are "ms before now".
 *
 * @param {StallDetector} d
 * @param {number} now - ms on the worker's clock
 * @returns {{phase: string, phaseId: number, stalledMs: number, recovered: boolean, meta: object, ctx: object|null, trail: {phase: string, agoMs: number}[], events: {text: string, agoMs: number}[]}}
 *
 * @example // buildReport(d, 6000) // {phase: "render", phaseId: 15, stalledMs: 5000, recovered: false, ...}
 */
export function buildReport(d, now) {
  return {
    phase: phaseName(d.phase), phaseId: d.phase, stalledMs: now - d.lastAt, recovered: false, meta: {...d.meta}, ctx: d.ctx,
    trail: d.trail.map(t => ({phase: phaseName(t.phase), agoMs: Math.round(now - t.at)})),
    events: d.events.map(e => ({text: e.text, agoMs: Math.round(now - e.at)})),
  };
}
