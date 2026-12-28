/**
 * Village work as pure rules (owner msg 253): the plowland's three-day field cycle, where the plow team, the sower and the beekeeper stand at a
 * time, the bees' flight, the dog walker's dog and the leash between them, and how much a hive speeds up the crops near it. Everything is a
 * function of the world clock, so a reload or another player shows the same field and nothing is saved.
 */

/** Rows of the field and cells (blocks) in a row. Rows run along the field's local u axis, one block apart along v. */
export const ROWS = 6, LENGTH = 12;
/** Days a field takes to go round: harvest, plow, sow, grow. */
export const CYCLE_DAYS = 3;
/** Passes over the field as {start (cycle day), per (days a row takes)}: the cut, the plow and the sowing, each row after the one before. */
export const HARVEST = {start: 0.04, per: 0.016}, PLOW = {start: 0.14, per: 0.032}, SOW = {start: 0.355, per: 0.013};
/** Share of a row's time spent walking it; the rest is the turn at the headland. */
export const PASS_FILL = 0.7;
/** Days after sowing when a crop turns young and when it is ripe. */
export const YOUNG_AFTER = 0.8, RIPE_AFTER = 1.8;
/** Blocks past the end of a row the plow swings when it turns, and the distance (blocks) the plowman walks behind the ox. */
export const HEADLAND = 2.5, PLOWMAN_BEHIND = 4.1;
/** Hours (time of day) the field workers and the beekeeper are out. */
export const WORK_HOURS = [0.03, 0.44];
/** A hive speeds crops within this many blocks up, and a crop's growth time is multiplied by this near one (0.7: 30% quicker). */
export const HIVE_REACH = 10, HIVE_GROWTH = 0.7;
/** Seconds a dog walker takes per block, how far (blocks) the leash lets the dog go, and the stretch of road (blocks) the walk covers from the road's start. */
export const LEASH_LENGTH = 2.8, DOG_WALK_LENGTH = 60, DOG_WALK_SPEED = 1.5, DOG_WALK_REST = 6;

/** Pure function. The block cycle day of a field at a world time: days since the world started plus the field's own offset, wrapped to the cycle. @example cycleDay(720, 720, 0) // 1 */
export const cycleDay = (clock, daySeconds, offset = 0) => (((clock / daySeconds + offset) % CYCLE_DAYS) + CYCLE_DAYS) % CYCLE_DAYS;

/** Pure function. The cycle day a pass reaches cell i of a row: rows follow each other, a row's direction alternates, `PASS_FILL` of its time is spent on the row. */
export function passTime(pass, row, i, len = LENGTH) {
  const along = row % 2 ? len - 1 - i : i;
  return pass.start + row * pass.per + (along + 0.5) / len * pass.per * PASS_FILL;
}

/**
 * Pure function. What a cell of the field is at a cycle day: "ripe" (last cycle's crop, until the cut), "grass" (cut, fallow), "tilled" (plowed),
 * then "sprout", "young" and "ripe" as the crop ages.
 *
 * @param {number} row 0..ROWS-1 @param {number} i cell along the row @param {number} c cycle day, 0..CYCLE_DAYS
 * @returns {"grass"|"tilled"|"sprout"|"young"|"ripe"}
 *
 * @example cellStage(0, 0, 0.01) // "ripe" (the old crop stands until the cut)
 * @example cellStage(0, 0, 0.08) // "grass"
 * @example cellStage(0, 0, 0.15) // "tilled"
 * @example cellStage(0, 0, 0.5) // "sprout"
 * @example cellStage(0, 0, 1.4) // "young"
 * @example cellStage(0, 0, 2.5) // "ripe"
 */
export function cellStage(row, i, c) {
  if (c < passTime(HARVEST, row, i)) return "ripe";
  if (c < passTime(PLOW, row, i)) return "grass";
  const sown = passTime(SOW, row, i);
  if (c < sown) return "tilled";
  const age = c - sown;
  return age < YOUNG_AFTER ? "sprout" : age < RIPE_AFTER ? "young" : "ripe";
}

/**
 * Pure function. Which pass runs at a cycle day: {pass: "harvest"|"plow"|"sow", row, u} with u 0..1 the progress through the row (turn included), or null.
 *
 * @example passAt(0.145).pass // "plow"
 * @example passAt(0.145).row // 0
 * @example passAt(0.5) // null (the passes are over; the field grows)
 */
export function passAt(c) {
  for (const [name, p] of [["harvest", HARVEST], ["plow", PLOW], ["sow", SOW]]) {
    const k = (c - p.start) / p.per;
    if (k >= 0 && k < ROWS) return {pass: name, row: Math.floor(k), u: k - Math.floor(k)};
  }
  return null;
}

/**
 * Pure function. Where a worker on a pass is, in the field's local frame: cell position along the row `x` (0..LENGTH, beyond it at the headland),
 * row position `v` (row centres at r + 0.5), and the heading `dir` along u (+1 or -1) or the turn (0 while swinging round).
 *
 * @param {{row: number, u: number}} at
 * @returns {{x: number, v: number, dir: number, turning: boolean}}
 *
 * @example passPosition({row: 0, u: 0.35}) // {x: 6, v: 0.5, dir: 1, turning: false}
 * @example passPosition({row: 1, u: 0.35}) // {x: 6, v: 1.5, dir: -1, turning: false}
 */
export function passPosition({row, u}, len = LENGTH) {
  const forward = row % 2 === 0, from = forward ? 0 : len, to = forward ? len : 0;
  if (u < PASS_FILL) return {x: from + (to - from) * (u / PASS_FILL), v: row + 0.5, dir: forward ? 1 : -1, turning: false};
  const k = (u - PASS_FILL) / (1 - PASS_FILL), out = (forward ? 1 : -1) * HEADLAND * Math.sin(Math.PI * k);
  return {x: to + out, v: row + 0.5 + k, dir: 0, turning: true};
}

/** Pure function. Whether the workers are out at a time of day. @example workingHours(0.2) // true @example workingHours(0.7) // false */
export const workingHours = tod => tod >= WORK_HOURS[0] && tod < WORK_HOURS[1];

/**
 * Pure function. Points of a leash between a hand and a collar: `n + 1` points along the line, sagging by `sag` blocks at the middle (a parabola).
 *
 * @param {number[]} a - [x, y, z] hand @param {number[]} b - [x, y, z] collar @param {number} n - segments @param {number} sag - blocks of droop at the middle
 * @returns {number[][]}
 *
 * @example leashPoints([0, 1, 0], [2, 1, 0], 2, 0.4) // [[0, 1, 0], [1, 0.6, 0], [2, 1, 0]]
 */
export function leashPoints(a, b, n, sag) {
  return Array.from({length: n + 1}, (_, k) => {
    const t = k / n;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  });
}

/**
 * Pure function. How much a leash droops: none when taut, more the slacker it is.
 *
 * @example leashSag(2.8, 2.8) // 0
 * @example leashSag(1.4, 2.8) // 0.7 (half the length is slack: drops by half of the slack)
 */
export const leashSag = (distance, length) => Math.max(0, length - distance) / 2;

/**
 * Pure function. Where the dog is, relative to the walker, at time t: a side and forward offset (blocks, forward along the heading) that wanders
 * but never beyond the leash, and whether it is sniffing (nose down, standing).
 *
 * @param {number} t - seconds, plus the walker's own phase
 * @param {number} length - leash length
 * @returns {{side: number, ahead: number, sniffing: boolean}}
 *
 * @example Math.hypot(dogOffset(5, 2.8).side, dogOffset(5, 2.8).ahead) <= 2.8 // true
 */
export function dogOffset(t, length = LEASH_LENGTH) {
  const side = 1.1 + 0.7 * Math.sin(t * 0.37), ahead = 0.9 * length / 2.8 + 1.0 * Math.sin(t * 0.23 + 1);
  const d = Math.hypot(side, ahead), k = d > length ? length / d : 1;
  return {side: side * k, ahead: ahead * k, sniffing: Math.sin(t * 0.61) > 0.8};
}

/**
 * Pure function. How much a growth time is multiplied near hives: HIVE_GROWTH when a hive is within HIVE_REACH blocks (flat distance), else 1.
 *
 * @param {number} x @param {number} z @param {Iterable<number[]>} hives - [x, z] positions
 * @example hiveFactor(0, 0, [[3, 4]]) // 0.7
 * @example hiveFactor(0, 0, [[30, 4]]) // 1
 */
export function hiveFactor(x, z, hives) {
  for (const [hx, hz] of hives) if (Math.hypot(hx - x, hz - z) <= HIVE_REACH) return HIVE_GROWTH;
  return 1;
}

/**
 * Pure function. A bee's place: it flies between a hive and a flower patch and hovers with a small wobble.
 *
 * @param {number} i - the bee's number @param {number} t - seconds @param {number[]} hive - [x, y, z] @param {number[]} flower - [x, y, z]
 * @returns {number[]} [x, y, z]
 *
 * @example beeAt(0, 0, [0, 1, 0], [10, 1, 0]).length // 3
 */
export function beeAt(i, t, hive, flower) {
  const period = 9 + (i % 4) * 2, phase = i * 1.7, u = ((t / period + phase) % 1 + 1) % 1, k = u < 0.5 ? u * 2 : 2 - u * 2, s = k * k * (3 - 2 * k);
  const w = t * (3 + i % 3) + phase;
  return [hive[0] + (flower[0] - hive[0]) * s + Math.sin(w) * 0.35, hive[1] + 0.8 + Math.sin(w * 1.3) * 0.25 + (flower[1] - hive[1]) * s, hive[2] + (flower[2] - hive[2]) * s + Math.cos(w) * 0.35];
}
