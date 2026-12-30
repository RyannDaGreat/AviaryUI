/**
 * Road work of the Frontier, pure parts: in what order the cells of a stretch are laid, what stage each cell is at while a crew works on it,
 * and how much of the day's labor has been done at a time of day. The sim says a stretch is under way (snapshot.roadworks: labor days done of
 * needed, whether the stone has arrived, who has worked on it); the world shows the crew clearing, levelling and laying it cell by cell, in
 * proportion to the sim's labor. Every number here is invented, not approved by owner.
 *
 * Glossary: stretch = one sim road segment (about 10 blocks long, 3 wide); cell = one block column of it; row = the three cells across the road
 * at one step along it; laid = built path; levelled = bare soil, ready for the path; cleared = stake and growth gone; front = where the crew stands
 * (the first cell not yet laid); holes = cells of a built stretch that were dug up (or lost another way), which the crew refills.
 */
import {LEGS} from "./schedule.js";

/** Cells across a road (ROAD_HALF = 1 in paint.js: three). */
export const ROW = 3;
/** The most of a stretch a crew shows laid before the sim says it is done (the last cells come with the sim's word). */
export const LAID_MAX = 0.95;
/** Sim day start as a time of day (calendar.js START_TIME): the clock's whole numbers are the sim's day changes. */
const DAY_START = 0.1;

/**
 * Pure function. Cells of a stretch in the order a crew lays them: by distance along the stretch from the end the crew starts at, the three of a row side by side.
 *
 * @param {Array<{x: number, z: number}>} cells @param {{x0: number, z0: number, x1: number, z1: number}} seg @param {"a"|"b"} from - the end the crew starts at (a = x0, z0)
 * @returns {Array<{x: number, z: number}>} the same cells, in laying order
 * @example layOrder([{x: 8, z: 0}, {x: 2, z: 0}, {x: 5, z: 1}], {x0: 0, z0: 0, x1: 10, z1: 0}, "a").map(c => c.x) // [2, 5, 8]
 * @example layOrder([{x: 8, z: 0}, {x: 2, z: 0}, {x: 5, z: 1}], {x0: 0, z0: 0, x1: 10, z1: 0}, "b").map(c => c.x) // [8, 5, 2]
 */
export function layOrder(cells, seg, from) {
  const [sx, sz, ex, ez] = from === "a" ? [seg.x0, seg.z0, seg.x1, seg.z1] : [seg.x1, seg.z1, seg.x0, seg.z0];
  const len = Math.hypot(ex - sx, ez - sz) || 1, ux = (ex - sx) / len, uz = (ez - sz) / len;
  const along = c => (c.x - sx) * ux + (c.z - sz) * uz, across = c => -(c.x - sx) * uz + (c.z - sz) * ux;
  return [...cells].sort((p, q) => Math.floor(along(p) + 0.5) - Math.floor(along(q) + 0.5) || across(p) - across(q));
}

/**
 * Pure function. The stage of the cell at `rank` in the laying order when `laid` cells are laid: 3 laid, 2 levelled (the next row), 1 cleared (the row after), 0 not yet touched.
 *
 * @param {number} rank @param {number} laid
 * @returns {0|1|2|3}
 * @example stageOf(4, 10) // 3
 * @example stageOf(10, 10) // 2
 * @example stageOf(13, 10) // 1
 * @example stageOf(16, 10) // 0
 */
export const stageOf = (rank, laid) => (rank < laid ? 3 : rank < laid + ROW ? 2 : rank < laid + 2 * ROW ? 1 : 0);

/**
 * Pure function. The share of a day's labor done at a clock fraction (0 at the sim day's start, 1 at its end): the crews work in the schedule's work legs only.
 *
 * @param {number} dayFrac - fraction of the sim day gone, 0..1
 * @returns {number} 0..1
 * @example workShare(0) // 0
 * @example workShare(1) // 1
 * @example workShare(0.2) > 0.4 && workShare(0.2) < 0.6 // true (the morning leg is half the day's work)
 */
export const workShare = dayFrac => legShare(["work"], dayFrac);

/**
 * Pure function. The share of the time spent in the named legs of the schedule that has gone by at a clock fraction (0 at the sim day's start, 1 at its end).
 *
 * @param {string[]} names - LEGS names that count (for example ["work", "market"]) @param {number} dayFrac - fraction of the sim day gone, 0..1
 * @returns {number} 0..1
 * @example legShare(["work"], 1) // 1
 * @example legShare(["work", "market"], 0.1) // 0.3636 (the first work leg, 0.08 of the 0.22 of the day spent in the legs, is gone)
 */
export function legShare(names, dayFrac) {
  const spans = LEGS.filter(l => names.includes(l.name)).map(l => [l.from, l.to]).map(([a, b]) => [Math.max(a, DAY_START) - DAY_START, b - DAY_START]).filter(([a, b]) => b > a);
  const total = spans.reduce((s, [a, b]) => s + b - a, 0);
  return spans.reduce((s, [a, b]) => s + Math.max(0, Math.min(dayFrac, b) - a), 0) / total;
}

/** Legs in which a builder is out at the work and lays blocks: the work legs and the market leg (a builder has no stall, buildround.js). The midday leg is not one: the builder eats there (a picnic at the post), and hands lay nothing while they eat; the sim still pays labour for it, which the next armfuls catch up. Invented, not approved by owner. */
export const BUILDER_LEGS = ["work", "market"];

/**
 * Pure function. The share of a builder's day of laying that has gone by at a clock fraction (the working time: from the first work leg to the end of the second).
 * @param {number} dayFrac @returns {number} 0..1 @example builderShare(1) // 1 @example builderShare(0) // 0
 */
export const builderShare = dayFrac => legShare(BUILDER_LEGS, dayFrac);

/**
 * Pure function. Whether a time of day is inside a work leg (the crew is at the stretch).
 * @param {number} tod @returns {boolean}
 * @example atWork(0.15) // true
 * @example atWork(0.5) // false
 */
export const atWork = tod => LEGS.some(l => l.name === "work" && tod >= l.from && tod < l.to);

/**
 * Pure function. How much of a stretch is laid at a clock: the sim's labor done plus what the crew does of today's, of the labor needed; none before the stone arrives.
 *
 * @param {{done: number, labor: number, ready: boolean}} w - snapshot.roadworks entry @param {number} crew - people at work on it @param {number} dayFrac - fraction of the sim day gone
 * @returns {number} 0..LAID_MAX
 * @example laidFraction({done: 0, labor: 2, ready: true}, 2, 1) // 0.95 (two builders do the 2 days of labor in a day)
 * @example laidFraction({done: 0, labor: 2, ready: false}, 2, 1) // 0
 * @example laidFraction({done: 1, labor: 2, ready: true}, 1, 0) // 0.5
 */
export const laidFraction = (w, crew, dayFrac) => (w.ready ? Math.min(LAID_MAX, (w.done + workShare(dayFrac) * crew) / w.labor) : 0);

/**
 * Pure function. The part of a sim day (0..1) a builder spends laying: from the first work leg to the end of the second (the market leg between).
 * @returns {number} @example builderDaySpan() > 0.2 && builderDaySpan() < 0.24 // true (about 0.22 of the day)
 */
export const builderDaySpan = () => BUILDER_LEGS.reduce((s, n) => s + LEGS.filter(l => l.name === n).reduce((a, l) => a + l.to - l.from, 0), 0);

/**
 * Pure function. The part of a sim day (0..1) of laying time a builder has left at a clock fraction.
 * @param {number} dayFrac - fraction of the sim day gone, 0..1 @returns {number}
 * @example builderSpanLeft(0) === builderDaySpan() // true
 * @example builderSpanLeft(1) // 0
 */
export const builderSpanLeft = dayFrac => (1 - builderShare(dayFrac)) * builderDaySpan();
