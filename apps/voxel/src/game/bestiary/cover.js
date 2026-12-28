/**
 * Cover for shooters (owner msg 295: "These AIs don't seem to understand how you're supposed to hide behind a wall and shoot at people"). A soldier looks for a block
 * to stand behind, and for a spot a step to the side of it from where he can see you again: he hides, steps out (a "peek"), shoots, and steps back.
 *
 * The choice is a pure scoring of candidate cells (`pickCover`, tested in tests/cover.mjs); `findCover` samples the world to make the candidates. Three modes:
 *   hide     the nearest cell with a block between it and the threat (shot at, suppressed, reloading);
 *   advance  hidden cells nearer to the threat than the soldier is: cover to cover (he does not walk through the open at you);
 *   retreat  hidden cells away from the threat, the farther behind a wall the better (a soldier who is low on health).
 */
import {blocks} from "../blocks.js";

/** The cells searched: rings of distance (blocks) from the soldier, and how many directions on each ring. */
const SEARCH = {rings: [2.5, 4.5, 7, 10], dirs: 12};
/** Heights (over the feet) of a crouched chest behind a wall, of a standing eye, and of the peek's eye; the soldier's walking height for the path check. */
const HEIGHT = {chest: 0.7, eyes: 1.5, walk: 1};
/** A blocker counts as cover only when it stands within this distance (blocks) of the cell (a far hill is not a wall to lean on); the ray stops this short of the threat. */
const WALL_REACH = 3.5, THREAT_MARGIN = 0.6;
/** A retreat may hide behind a bigger thing than a wall to lean on (a building, a hill): the blocker may be this far (blocks) from the cell. */
const RETREAT_REACH = 14;
/** Sidesteps (blocks) tried for the peek, from the cover cell, either side. */
const PEEK_STEPS = [1, 2];
/** Scoring weights: walking costs per block; a peek spot is worth this much; a cell this near the threat (blocks) is a bad place; hidden is worth this much (a cell not hidden is never picked). */
const SCORE = {walk: 0.8, peek: 2.5, tooNear: 4, nearPenalty: 3, hidden: 10, gain: 0.4, depth: 0.6, retreatWalk: 0.2, advanceWalk: 0.5};
/** Advance: a cover cell must be this many blocks nearer to the threat than the soldier. */
const ADVANCE_STEP = 3;

/**
 * Pure function. The score of one candidate cover cell for a mode; higher is better, -Infinity is never picked.
 *
 * @param {{hidden: boolean, walk: number, toThreat: number, peek: boolean}} c - the cell: hidden from the threat, blocks to walk, blocks from the threat, has a peek spot
 * @param {"hide"|"advance"|"retreat"} mode
 * @param {number} nowToThreat - how far the soldier now stands from the threat (blocks)
 * @returns {number}
 *
 * @example coverScore({hidden: false, walk: 2, toThreat: 20, peek: true}, "hide", 20) // -Infinity
 * @example coverScore({hidden: true, walk: 2, toThreat: 20, peek: false}, "hide", 20) // 8.4
 * @example coverScore({hidden: true, walk: 2, toThreat: 20, peek: true}, "hide", 20) // 10.9
 * @example coverScore({hidden: true, walk: 4, toThreat: 22, peek: false}, "advance", 20) // -Infinity (not nearer)
 * @example coverScore({hidden: true, walk: 4, toThreat: 14, peek: false}, "advance", 20) // 10.4
 * @example coverScore({hidden: true, walk: 5, toThreat: 30, peek: false}, "retreat", 20) // 15
 */
export function coverScore(c, mode, nowToThreat) {
  if (!c.hidden) return -Infinity;
  const peek = c.peek ? SCORE.peek : 0;
  if (mode === "advance") return c.toThreat > nowToThreat - ADVANCE_STEP ? -Infinity : SCORE.hidden + (nowToThreat - c.toThreat) * SCORE.gain - c.walk * SCORE.advanceWalk + peek;
  if (mode === "retreat") return c.toThreat <= nowToThreat ? -Infinity : SCORE.hidden + (c.toThreat - nowToThreat) * SCORE.depth - c.walk * SCORE.retreatWalk;
  return SCORE.hidden - c.walk * SCORE.walk + peek - (c.toThreat < SCORE.tooNear ? SCORE.nearPenalty : 0);
}

/**
 * Pure function. The best candidate cell for a mode, or null when none qualifies.
 *
 * @param {object[]} cells - candidates as for `coverScore` (extra fields are kept)
 * @param {"hide"|"advance"|"retreat"} mode
 * @param {number} nowToThreat
 * @returns {object|null}
 *
 * @example pickCover([{id: "a", hidden: true, walk: 6, toThreat: 20, peek: true}, {id: "b", hidden: true, walk: 2, toThreat: 20, peek: false}], "hide", 20).id // "b"
 * @example pickCover([{id: "a", hidden: true, walk: 3, toThreat: 20, peek: true}, {id: "b", hidden: true, walk: 2, toThreat: 20, peek: false}], "hide", 20).id // "a" (the peek spot is worth a step)
 * @example pickCover([{id: "a", hidden: false, walk: 1, toThreat: 20, peek: true}], "hide", 20) // null
 * @example pickCover([], "retreat", 10) // null
 */
export function pickCover(cells, mode, nowToThreat) {
  let best = null, top = -Infinity;
  for (const c of cells) { const s = coverScore(c, mode, nowToThreat); if (s > top) { top = s; best = c; } }
  return best;
}

/**
 * Pure function. The cells a soldier may sidestep to from a cover cell: perpendicular to the line to the threat, `PEEK_STEPS` blocks either side.
 *
 * @param {number} x @param {number} z - the cover cell
 * @param {number} toX @param {number} toZ - the direction to the threat (any length)
 * @returns {number[][]} [x, z] pairs, nearest steps first
 *
 * @example peekCells(0, 0, 10, 0) // [[0, 1], [0, -1], [0, 2], [0, -2]]
 * @example peekCells(5, 5, 0, -3) // [[6, 5], [4, 5], [7, 5], [3, 5]]
 */
export function peekCells(x, z, toX, toZ) {
  const len = Math.hypot(toX, toZ) || 1, px = -toZ / len, pz = toX / len, out = [];
  for (const s of PEEK_STEPS) for (const side of [1, -1]) out.push([Math.round(x + px * s * side), Math.round(z + pz * s * side)]);
  return out;
}

/** Pure function. A unit vector of [x, y, z]. @example unit([0, 3, 4]) // [0, 0.6, 0.8] */
export const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** Query. Whether a body fits standing at a cell column near height y: solid ground under, two free cells. Returns the feet y or null. */
export function standAt(world, x, y, z) {
  for (const fy of [y, y + 1, y - 1]) {
    const under = world.getBlock(x, fy - 1, z), feet = world.getBlock(x, fy, z), head = world.getBlock(x, fy + 1, z);
    if (under > 0 && blocks[under].solid && (feet === 0 || !blocks[feet].solid) && (head === 0 || !blocks[head].solid)) return fy;
  }
  return null;
}

/** Query. Whether a ray from a to b is free of blocks (stopping `margin` short of b). */
const clearLine = (world, a, b, margin) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d);
  return len <= margin || !world.raycast(a, unit(d), len - margin);
};

/**
 * Query. Cover cells around a soldier against a threat, as the best pick for a mode: where to stand and where to peek from.
 * A cell qualifies when a block within WALL_REACH of it (RETREAT_REACH for a retreat) stands between its crouched chest and the threat's eyes, a straight walk from the soldier reaches it, and a
 * body fits on it. The peek spot is a sidestep of it with a clear line to the threat.
 *
 * @param {object} world - needs getBlock and raycast
 * @param {{x: number, y: number, z: number}} from - the soldier's feet
 * @param {{x: number, y: number, z: number}} threat - the threat's feet (its eyes are EYES over them)
 * @param {"hide"|"advance"|"retreat"} mode
 * @param {{home?: number[], leash?: number}} [leash] - stay within `leash` blocks of `home` [x, z]
 * @returns {{spot: number[], peek: number[]|null, y: number}|null} cell centres [x, z]; `y` the feet height of the spot
 */
export function findCover(world, from, threat, mode, {home = null, leash = Infinity} = {}) {
  const eyes = [threat.x, threat.y + HEIGHT.eyes, threat.z], now = Math.hypot(threat.x - from.x, threat.z - from.z), cells = [];
  for (const r of SEARCH.rings) for (let k = 0; k < SEARCH.dirs; k++) {
    const t = k / SEARCH.dirs * Math.PI * 2, x = Math.floor(from.x + Math.cos(t) * r), z = Math.floor(from.z + Math.sin(t) * r);
    if (home && Math.hypot(x - home[0], z - home[1]) > leash) continue;
    const y = standAt(world, x, Math.floor(from.y), z);
    if (y === null) continue;
    const chest = [x + 0.5, y + HEIGHT.chest, z + 0.5], toEyes = [eyes[0] - chest[0], eyes[1] - chest[1], eyes[2] - chest[2]], len = Math.hypot(...toEyes);
    const wall = len > THREAT_MARGIN ? world.raycast(chest, unit(toEyes), len - THREAT_MARGIN) : null;
    if (!wall || wall.t > (mode === "retreat" ? RETREAT_REACH : WALL_REACH)) continue;
    if (!clearLine(world, [from.x, from.y + HEIGHT.walk, from.z], [x + 0.5, y + HEIGHT.walk, z + 0.5], 0)) continue;
    const peek = peekCells(x, z, threat.x - x, threat.z - z).find(([px, pz]) => {
      const py = standAt(world, px, y, pz);
      return py !== null && clearLine(world, [px + 0.5, py + HEIGHT.eyes, pz + 0.5], eyes, THREAT_MARGIN);
    });
    cells.push({hidden: true, walk: Math.hypot(x + 0.5 - from.x, z + 0.5 - from.z), toThreat: Math.hypot(x + 0.5 - threat.x, z + 0.5 - threat.z), peek: !!peek, spot: [x + 0.5, z + 0.5], peekAt: peek ? [peek[0] + 0.5, peek[1] + 0.5] : null, y});
  }
  const best = pickCover(cells, mode, now);
  return best && {spot: best.spot, peek: best.peekAt, y: best.y};
}
