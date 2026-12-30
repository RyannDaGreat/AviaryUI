/**
 * How the watched workshop trades keep in step with the sim (the workshop twin of worksync.js, which does the same for the woods). The truth is the town's cumulative output of the trade's good
 * (snapshot `produced`) and the stocks of its good and of what it takes in (snapshot `stock`). A day's output is acted out through the next day's working hours, one piece of work at a time, only where
 * somebody watches; elsewhere the picture is what the amounts say. The pieces on the heaps are a pure function of those amounts and of what is in hands, so a jump in time (x1000) leaves the right
 * piles and nothing half-carried.
 *
 * Glossary: lot k of n = a workshop of the trade (the town's workplace lots of the job in plan order); share = a lot's equal part of a town amount (lotShare); made = pieces of work the sim says the
 * town has finished (floor of the cumulative output); done = pieces a lot's workers have acted out (monotone); pending = made but not yet acted (their product is not on the heap yet and their
 * input is still on the input heap); claimed = acted pieces under way (a worker has begun it).
 * Every constant below not taken from the game is invented and not approved by the owner.
 */
import {shownAmount, settleDone} from "./worksync.js";

/**
 * Pure function. The k-th lot's equal part of a whole number split between `lots` lots (the first lots take the remainder).
 * @param {number} total @param {number} k - 0-based lot @param {number} lots
 * @returns {number}
 * @example lotShare(7, 0, 3) // 3
 * @example lotShare(7, 2, 3) // 2
 * @example lotShare(2, 2, 3) // 0
 */
export const lotShare = (total, k, lots) => Math.floor(total / lots) + (k < total % lots ? 1 : 0);

/** One town's books for one trade. */
export class Ledger {
  constructor() { Object.assign(this, {cum: 0, prev: 0, day: null, stockOut: 0, stockIn: 0, done: [], claimed: [], lots: 1, share: 0, watched: -Infinity}); }

  /**
   * Command. Takes a snapshot of the town: the cumulative output, and (when exactly one day passed) yesterday's total, so the day's output is acted out through the day; a jump in days has no day to act.
   * @param {{produced: Object<string, number>, stock: Object<string, number>}} t - snapshot town @param {number} day - snapshot day @param {string} outGood @param {string|null} inGood
   */
  take(t, day, outGood, inGood) {
    if (t.produced?.[outGood] === undefined) throw new Error(`shopsync: the snapshot has no produced.${outGood} (the sim's cumulative output)`);
    if (this.day === null) this.prev = t.produced[outGood];
    else if (day === this.day + 1) this.prev = this.cum;
    else if (day !== this.day) this.prev = t.produced[outGood];
    this.cum = t.produced[outGood]; this.day = day; this.stockOut = t.stock[outGood] ?? 0; this.stockIn = inGood ? t.stock[inGood] ?? 0 : 0;
  }

  /** Query. Pieces of work lot k is called on to have acted out by the shown amount of the day's work. @param {number} k @param {number} lots @param {number} share - worksync.js workShare */
  target(k, lots, share) { return lotShare(Math.floor(shownAmount(this.prev, this.cum, share)), k, lots); }

  /** Query. Pieces the sim has finished in lot k. */
  made(k, lots) { return lotShare(Math.floor(this.cum), k, lots); }

  /** Command. One frame: every lot's done count follows the shown amount (settleDone: a watcher's workers act the pieces out themselves, never ahead of the sim; unwatched, it is what the sim says). @param {number} lots @param {number} share @param {boolean} watched */
  settle(lots, share, watched) {
    this.lots = lots; this.share = share;
    for (let k = 0; k < lots; k++) { const target = this.target(k, lots, share); this.done[k] = settleDone(this.done[k] ?? target, target, watched); this.claimed[k] ??= 0; }
  }

  /** Query. Pieces lot k's workers may begin now: the shown amount calls for them, nobody has begun them. */
  due(k) { return this.target(k, this.lots, this.share) - this.done[k] - this.claimed[k]; }

  /** Query. Pieces made but not yet acted in lot k (their product is not on the output heap, their input still on the input heap). */
  pending(k) { return Math.max(0, this.made(k, this.lots) - (this.done[k] ?? 0)); }

  /** Query. Pieces the output heap of lot k holds: its share of the town's stock, less what is made but not yet acted. */
  outHeld(k) { return Math.max(0, lotShare(Math.floor(this.stockOut), k, this.lots) - this.pending(k)); }

  /** Query. Pieces the input heap of lot k holds: its share of the town's stock of the input, plus what the pieces not yet acted will still take. @param {number} k @param {number} perPiece - input units one piece of work takes */
  inHeld(k, perPiece = 1) { return lotShare(Math.floor(this.stockIn), k, this.lots) + this.pending(k) * perPiece; }
}
