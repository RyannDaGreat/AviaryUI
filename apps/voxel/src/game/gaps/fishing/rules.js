/**
 * Fishing, the numbers and rules, pure (no game state): the wait for a bite, the bite window, what the line pulls up, how the bobber floats
 * and dips, the cast arc and where the rod tip is. The runtime (fishing/runtime.js) applies them in the game.
 */

/**
 * How far a cast flies, in blocks. The bobber reads the water from the loaded blocks around the player, so a longer cast could land on a column
 * that is not there yet.
 */
export const CAST_RANGE = 16;
/** Distance from the player (blocks) at which the line is pulled in: a little over the cast range, so a step back does not break a cast made at the edge of it. */
export const LINE_LIMIT = CAST_RANGE + 8;
/** Seconds of waiting for a bite: the shortest and the longest, with nothing on the hook. */
export const BITE_MIN = 5, BITE_MAX = 20;
/** The share of the wait a baited hook keeps (bait shortens the wait to 40 %). */
export const BAIT_WAIT_SHARE = 0.4;
/** Seconds a bite lasts: reel in within it to land the fish, or it gets away and the wait starts again. */
export const BITE_WINDOW = 1.4;
/** Seconds the cast takes to fly, and the height of its arc over the straight line, as a share of the distance (a long cast arcs higher). */
export const FLIGHT_SECONDS = 0.45, ARC_SHARE = 0.25;
/** The bobber's own bob on the water (blocks, radians per second), and how deep and how fast a bite pulls it under. */
export const BOB_SIZE = 0.025, BOB_RATE = 2.2, DIP_DEPTH = 0.2, TUG_RATE = 22;
/** Where the line leaves the rod, from the eye: forward, to the right and up (blocks; measured against the held rod model: its tip is out to the right and a little below the middle of the view). */
export const ROD_TIP = {forward: 0.85, right: 0.58, up: -0.06};
/** Height of a full water block's surface as a share of the block (mesher.js LIQUID_TOP), and of a block of level `n` out of 8. */
export const WATER_TOP = 0.9, WATER_LEVELS = 8;
/** Cells the water column above the first water cell is followed for, so a waterfall's column has an end. */
export const COLUMN_LIMIT = 16;

/** What a catch can be: [group, item key, fewest, most, weight]. Fish are most of it, junk and rare finds the rest. */
export const CATCHES = [
  ["fish", "raw_fish", 1, 1, 52], ["fish", "raw_salmon", 1, 1, 22],
  ["junk", "stick", 1, 2, 6], ["junk", "pebble", 2, 4, 5], ["junk", "hide", 1, 1, 4], ["junk", "bone", 1, 1, 3], ["junk", "string", 1, 1, 2],
  ["rare", "gnome_coin", 2, 6, 2.5], ["rare", "glow_dust", 2, 4, 1.5], ["rare", "tide_pearl", 1, 1, 1], ["rare", "snail_shell", 1, 2, 0.7], ["rare", "tide_coin", 1, 2, 0.5],
];

/**
 * Pure function. Seconds from the cast to the first bite.
 *
 * @param {number} u - a random number, 0 up to 1
 * @param {boolean} baited - whether the hook has bait on it
 * @returns {number}
 *
 * @example waitSeconds(0, false) // 5
 * @example waitSeconds(1, false) // 20
 * @example waitSeconds(0.5, true) // 5: bait keeps 40 % of the 12.5 seconds
 */
export const waitSeconds = (u, baited) => (BITE_MIN + u * (BITE_MAX - BITE_MIN)) * (baited ? BAIT_WAIT_SHARE : 1);

/**
 * Pure function. One step of the line in the water. While it waits, time runs down to a bite; a bite lasts BITE_WINDOW and then the fish gets
 * away and the wait starts again.
 *
 * @param {{phase: "wait"|"bite", left: number, baited: boolean}} line - `left` is seconds left in the phase
 * @param {number} dt - seconds
 * @param {number} u - a random number, 0 up to 1, for the next wait
 * @returns {{line: object, event: "bite"|"escaped"|null}} a new line (the input is not changed)
 *
 * @example stepLine({phase: "wait", left: 3, baited: false}, 1, 0.5) // {line: {phase: "wait", left: 2, baited: false}, event: null}
 * @example stepLine({phase: "wait", left: 0.5, baited: false}, 1, 0.5).event // "bite"
 * @example stepLine({phase: "bite", left: 0.2, baited: true}, 1, 0).line // {phase: "wait", left: 2, baited: true}: the fish got away; the next wait is 5 s x 0.4
 */
export function stepLine(line, dt, u) {
  const left = line.left - dt;
  if (left > 0) return {line: {...line, left}, event: null};
  if (line.phase === "wait") return {line: {...line, phase: "bite", left: BITE_WINDOW}, event: "bite"};
  return {line: {...line, phase: "wait", left: waitSeconds(u, line.baited)}, event: "escaped"};
}

/**
 * Pure function. What reeling in does: lands a fish while it bites, nothing otherwise.
 *
 * @param {{phase: "wait"|"bite"}} line
 * @returns {"catch"|"empty"}
 *
 * @example reelResult({phase: "bite"}) // "catch"
 * @example reelResult({phase: "wait"}) // "empty"
 */
export const reelResult = line => line.phase === "bite" ? "catch" : "empty";

/**
 * Pure function. What the line pulls up: a row of CATCHES chosen by weight, and how many.
 *
 * @param {number} u - a random number, 0 up to 1, that picks the row
 * @param {number} v - a random number, 0 up to 1, that picks how many
 * @param {Array<Array>} [table] - rows of [group, key, fewest, most, weight]
 * @returns {{group: string, key: string, n: number}}
 *
 * @example pickCatch(0, 0) // {group: "fish", key: "raw_fish", n: 1}
 * @example pickCatch(0.6, 0) // {group: "fish", key: "raw_salmon", n: 1}
 * @example pickCatch(0.999, 0.999) // {group: "rare", key: "sunstone", n: 1}
 * @example pickCatch(0.9, 0.999, [["junk", "pebble", 2, 4, 1]]) // {group: "junk", key: "pebble", n: 4}
 */
export function pickCatch(u, v, table = CATCHES) {
  const total = table.reduce((sum, row) => sum + row[4], 0);
  let at = u * total;
  const row = table.find(r => (at -= r[4]) < 0) ?? table.at(-1);
  return {group: row[0], key: row[1], n: row[2] + Math.min(row[3] - row[2], Math.floor(v * (row[3] - row[2] + 1)))};
}

/**
 * Pure function. The line of text that says what came up.
 *
 * @param {"fish"|"junk"|"rare"} group
 * @param {string} name - item name
 * @param {number} n
 * @returns {string}
 *
 * @example catchLine("fish", "Salmon", 1) // "You caught: Salmon"
 * @example catchLine("junk", "Pebble", 3) // "Junk on the line: Pebble x3"
 * @example catchLine("rare", "Sunstone", 1) // "A rare find: Sunstone"
 */
export function catchLine(group, name, n) {
  const what = n > 1 ? `${name} x${n}` : name;
  return group === "fish" ? `You caught: ${what}` : group === "junk" ? `Junk on the line: ${what}` : `A rare find: ${what}`;
}

/**
 * Pure function. How far the bobber sits above (or below) the water surface at a moment: it bobs a little while it waits, and a bite tugs it
 * under in quick dips.
 *
 * @param {"wait"|"bite"} phase
 * @param {number} clock - seconds since the cast
 * @returns {number} blocks, negative is under the surface
 *
 * @example bobberOffset("wait", 0) // 0
 * @example bobberOffset("wait", Math.PI / 2 / BOB_RATE) // 0.025: the top of a bob
 * @example bobberOffset("bite", Math.PI / 2 / TUG_RATE) // -0.2: pulled right under
 */
export const bobberOffset = (phase, clock) => phase === "bite" ? -DIP_DEPTH * Math.abs(Math.sin(clock * TUG_RATE)) : BOB_SIZE * Math.sin(clock * BOB_RATE);

/**
 * Pure function. A point of the cast on its way from the rod tip to the water: a straight line with a parabola of height added.
 *
 * @param {number[]} from - [x, y, z]
 * @param {number[]} to - [x, y, z]
 * @param {number} k - 0 (at `from`) to 1 (at `to`)
 * @param {number} apex - extra height at the middle of the flight (blocks)
 * @returns {number[]} [x, y, z]
 *
 * @example arcPoint([0, 2, 0], [10, 1, 0], 0.5, 2) // [5, 3.5, 0]
 * @example arcPoint([0, 2, 0], [10, 1, 0], 1, 2) // [10, 1, 0]
 */
export const arcPoint = (from, to, k, apex) => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k + 4 * apex * k * (1 - k), from[2] + (to[2] - from[2]) * k];

/**
 * Pure function. Where the line leaves the rod, from the eye and the view direction (the tip of the rod held at the lower right).
 *
 * @param {number[]} eye - [x, y, z]
 * @param {number[]} dir - unit view direction [x, y, z]
 * @returns {number[]} [x, y, z]
 *
 * @example rodTip([0, 0, 0], [0, 0, -1]) // [0.58, -0.06, -0.85]: ahead, to the right and a little low
 * @example rodTip([1, 2, 3], [1, 0, 0]).map(v => +v.toFixed(2)) // [1.85, 1.94, 3.58]: facing +x, "right" is +z
 */
export function rodTip(eye, dir) {
  const flat = Math.hypot(dir[0], dir[2]) || 1, right = [-dir[2] / flat, 0, dir[0] / flat];
  const up = [right[1] * dir[2] - right[2] * dir[1], right[2] * dir[0] - right[0] * dir[2], right[0] * dir[1] - right[1] * dir[0]];
  return eye.map((e, i) => e + dir[i] * ROD_TIP.forward + right[i] * ROD_TIP.right + up[i] * ROD_TIP.up);
}

/**
 * Pure function (reads cells through `levelAt`). The height of the water surface in the column of a water cell: the top water cell of the
 * column, a share of it by its level.
 *
 * @param {(x: number, y: number, z: number) => number} levelAt - water level of a cell, 0 for no water up to 8 for a full block
 * @param {number} x @param {number} y @param {number} z - a water cell
 * @returns {number|null} the height, or null when the cell holds no water
 *
 * @example columnSurface((x, y, z) => y <= 5 ? 8 : 0, 3, 2, 3) // 5.9: the pool's top cell is y = 5 and its surface 0.9 up it
 * @example columnSurface((x, y, z) => y === 5 ? 4 : 0, 3, 5, 3) // 5.45: a half-level cell
 * @example columnSurface(() => 0, 3, 5, 3) // null
 */
export function columnSurface(levelAt, x, y, z) {
  if (levelAt(x, y, z) === 0) return null;
  let top = y;
  while (top - y < COLUMN_LIMIT && levelAt(x, top + 1, z) > 0) top++;
  return top + levelAt(x, top, z) / WATER_LEVELS * WATER_TOP;
}

/**
 * Pure function. Whether the line is still within reach of the player (it is pulled in beyond LINE_LIMIT).
 *
 * @param {number[]} player - [x, y, z]
 * @param {number[]} bobber - [x, y, z]
 * @returns {boolean}
 *
 * @example lineHolds([0, 0, 0], [10, 0, 5]) // true
 * @example lineHolds([0, 0, 0], [30, 0, 0]) // false
 */
export const lineHolds = (player, bobber) => Math.hypot(bobber[0] - player[0], bobber[1] - player[1], bobber[2] - player[2]) <= LINE_LIMIT;
