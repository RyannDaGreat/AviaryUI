/**
 * The miner's move set over a block grid, in the way of Baritone and mineflayer-pathfinder: a search node is where the feet are, and each move from it has a
 * cost (seconds) and may BREAK blocks and PLACE blocks. Moves: traverse, ascend, descend, fall, bridge, pillar, ladder up / down (existing or placed),
 * shaft down. Every break goes through safeToBreak; light is a hard rule (a node too dark to see lets a miner do nothing but step back to a lit cell).
 * The plan is a list of moves with their edits; a body (or the headless runner) carries it out through the actor interface, and the search runs again after
 * each edit that changes what is around (moves assume the grid as it is now).
 *
 * ctx = {
 *   kindAt(x, y, z) -> K           (kinds.js)
 *   light(x, y, z) -> 0..15        the real light at a cell
 *   digSeconds(x, y, z) -> number  seconds to break that block with the pick held (Infinity when the pick cannot)
 *   has(item) -> boolean           the miner carries at least one
 *   blockItem -> string|null       what it bridges and pillars with (planks, cobblestone, dirt), null when it carries none
 *   minLight -> number             the lowest light a miner can see by
 * }
 * Move = {name, to: {x, y, z}, cost, breaks: [[x, y, z, purpose]], places: [{cell: [x, y, z], item: string}]}
 */
import {K, DIRS, passable, holds, liquid} from "./kinds.js";
import {safeToBreak, fallOk, hazardCost, FALL_OK} from "./safety.js";

/** Seconds per block walked, climbed, fallen; per block or ladder placed; extra for a hop up or a jump-place. Invented, not approved by owner (villagers walk about 4 blocks a second). */
export const T = {walk: 0.25, climb: 0.5, fall: 0.15, place: 0.5, hop: 0.2, fallPenalty: 1.5, liquidPlace: 2};

const nodeKey = n => `${n.x},${n.y},${n.z}`;
export {nodeKey};

/**
 * Query. Seconds to make `cell` passable for a body that will stand in it, with the break it needs; Infinity when it cannot be done safely.
 * @returns {{cost: number, breaks: number[][]}}
 * @example // an open cell: {cost: 0, breaks: []}; stone with a stone pick: {cost: its break time, breaks: [[x, y, z, "path"]]}
 */
function clearing(ctx, x, y, z) {
  const k = ctx.kindAt(x, y, z);
  if (passable(k)) return {cost: 0, breaks: []};
  if (!safeToBreak(ctx.kindAt, [x, y, z], "path")) return {cost: Infinity, breaks: []};
  return {cost: ctx.digSeconds(x, y, z), breaks: [[x, y, z, "path"]]};
}

/** Query. Whether some horizontal neighbour of the cell is solid and stays (not in `except`), so a ladder can be fixed to it. */
function wallFor(ctx, x, y, z, except = []) {
  return DIRS.some(([dx, dz]) => ctx.kindAt(x + dx, y, z + dz) === K.SOLID && !except.some(c => c[0] === x + dx && c[1] === y && c[2] === z + dz));
}

/** Query. The support state of a node: held by a block, by a ladder cell, or not at all. */
function supported(ctx, x, y, z) {
  return ctx.kindAt(x, y, z) === K.LADDER || holds(ctx.kindAt(x, y - 1, z)) || ctx.kindAt(x, y - 1, z) === K.LADDER;
}

/** Pure function. Joins several {cost, breaks} parts of a move; the cost is the sum. */
const join = parts => ({cost: parts.reduce((s, p) => s + p.cost, 0), breaks: parts.flatMap(p => p.breaks)});

/**
 * Query. The horizontal moves from node n in direction d to the cell one up, level or one down: traverse, ascend, descend; with a block placed under (bridge),
 * a ladder placed in the cell (ladder descent / ascent), or a fall when there is nothing to stand on.
 */
function horizontal(ctx, n, [dx, dz], dy) {
  const x = n.x + dx, y = n.y + dy, z = n.z + dz, out = [];
  const parts = [clearing(ctx, x, y, z), clearing(ctx, x, y + 1, z)];
  if (dy === 1) parts.push(clearing(ctx, n.x, n.y + 2, n.z));
  const mine = join(parts);
  if (!isFinite(mine.cost)) return out;
  const walk = T.walk + (dy === 1 ? T.hop : 0) + hazardCost(ctx.kindAt, [x, y, z]);
  const base = {to: {x, y, z}, breaks: mine.breaks, places: []};
  const below = ctx.kindAt(x, y - 1, z), feet = ctx.kindAt(x, y, z);
  const name = dy === 1 ? "ascend" : dy === -1 ? "descend" : "traverse";
  if (holds(below) || feet === K.LADDER || below === K.LADDER) { out.push({...base, name, cost: mine.cost + walk}); return out; }
  const dug = mine.breaks;
  if (dy === 0 && ctx.blockItem && (holds(ctx.kindAt(n.x, n.y - 1, n.z)) || wallFor(ctx, x, y - 1, z, dug))) { // bridge: a block laid in the gap, from the edge
    const wet = liquid(below);
    out.push({...base, name: "bridge", cost: mine.cost + walk + T.place + (wet ? T.liquidPlace : 0), places: [{cell: [x, y - 1, z], item: ctx.blockItem}]});
  }
  if (dy !== 0 && ctx.has("ladder") && wallFor(ctx, x, y, z, dug) && !liquid(below)) { // a ladder placed in the cell, climbed onto
    out.push({...base, name: dy === 1 ? "ladder_up" : "ladder_down", cost: mine.cost + T.place + T.climb, places: [{cell: [x, y, z], item: "ladder"}]});
  }
  if (dy === 0 && passable(below)) { // step off an edge: only a short fall onto something that holds
    for (let drop = 1; drop <= FALL_OK; drop++) {
      if (!passable(ctx.kindAt(x, y - drop, z))) break;
      if (fallOk(ctx.kindAt, {x, y, z}, drop)) { out.push({...base, to: {x, y: y - drop, z}, name: "fall", cost: mine.cost + walk + T.fallPenalty + drop * T.fall}); break; }
    }
  }
  return out;
}

/** Query. The vertical moves from node n: climb an existing ladder up or down, place a ladder above and climb, dig a shaft down with a ladder, pillar up. */
function vertical(ctx, n) {
  const {x, y, z} = n, out = [], k = ctx.kindAt;
  const up = {x, y: y + 1, z}, dn = {x, y: y - 1, z};
  if (k(x, y + 1, z) === K.LADDER && passable(k(x, y + 2, z))) out.push({name: "climb_up", to: up, cost: T.climb, breaks: [], places: []});
  if (k(x, y - 1, z) === K.LADDER) out.push({name: "climb_down", to: dn, cost: T.climb, breaks: [], places: []});
  if (k(x, y + 1, z) !== K.LADDER && ctx.has("ladder")) { // a ladder in the cell above, fixed to a wall, then up it
    const mine = join([clearing(ctx, x, y + 1, z), clearing(ctx, x, y + 2, z)]);
    if (isFinite(mine.cost) && wallFor(ctx, x, y + 1, z, mine.breaks)) out.push({name: "ladder_up", to: up, cost: mine.cost + T.place + T.climb, breaks: mine.breaks, places: [{cell: [x, y + 1, z], item: "ladder"}]});
  }
  if (ctx.blockItem && holds(k(x, y - 1, z)) && !liquid(k(x, y, z))) { // pillar: jump and set a block under the feet
    const mine = join([clearing(ctx, x, y + 1, z), clearing(ctx, x, y + 2, z)]);
    if (isFinite(mine.cost) && k(x, y, z) === K.AIR) out.push({name: "pillar", to: up, cost: mine.cost + T.place + T.hop, breaks: mine.breaks, places: [{cell: [x, y, z], item: ctx.blockItem}]});
  }
  // shaft down: break the floor, put a ladder in the hole, climb down. The cell under the hole must hold, so that the one block of fall (the miner is in the air
  // until the ladder is up) ends on something. A hole already open (a shaft or chasm cell) only needs the ladder.
  if (ctx.has("ladder") && k(x, y - 1, z) !== K.LADDER) {
    const floor = k(x, y - 1, z);
    if (floor === K.AIR && wallFor(ctx, x, y - 1, z)) out.push({name: "ladder_down", to: dn, cost: T.place + T.climb, breaks: [], places: [{cell: [x, y - 1, z], item: "ladder"}]});
    if ((floor === K.SOLID || floor === K.FALL) && holds(k(x, y - 2, z)) && safeToBreakFloor(ctx, x, y - 1, z) && wallFor(ctx, x, y - 1, z)) {
      out.push({name: "shaft_down", to: dn, cost: ctx.digSeconds(x, y - 1, z) + T.place + T.climb, breaks: [[x, y - 1, z, "path"]], places: [{cell: [x, y - 1, z], item: "ladder"}]});
    }
  }
  return out;
}

/** Query. Whether the block under the miner's feet may be broken: no liquid beside it, and nothing above it but the miner (the cell above is the miner's own). */
function safeToBreakFloor(ctx, x, y, z) {
  return safeToBreakAbove(ctx, x, y, z);
}
function safeToBreakAbove(ctx, x, y, z) {
  const probe = (px, py, pz) => (px === x && py === y + 1 && pz === z) ? K.AIR : ctx.kindAt(px, py, pz); // the cell above is the miner
  return safeToBreak(probe, [x, y, z], "path");
}

/**
 * Query. All moves from node n, with the light rule applied: a node too dark to see lets the miner only step (no break, no place) onto a cell that is lit; and no move enters an open cell that is too dark.
 * @param {object} ctx - see the top of this file
 * @param {{x: number, y: number, z: number}} n
 * @returns {object[]} moves
 * @example // on a flat stone floor with air above, movesFrom(ctx, {x: 0, y: 1, z: 0}) holds four "traverse" moves of cost 0.25
 */
export function movesFrom(ctx, n) {
  // A node is supported by construction (the move that reached it ensured that), even when it is a cell the plan digs: the grid is read as it is now.
  // The light rule reads real light, so it applies to a node that is open now; a cell the plan will dig is taken as lit from where the miner stood (the executor puts a torch when it gets dim).
  const dark = passable(ctx.kindAt(n.x, n.y, n.z)) && ctx.light(n.x, n.y, n.z) < ctx.minLight, all = [];
  for (const d of DIRS) for (const dy of [0, 1, -1]) all.push(...horizontal(ctx, n, d, dy));
  all.push(...vertical(ctx, n));
  return all.filter(m => {
    const dug = m.breaks.some(b => b[0] === m.to.x && (b[1] === m.to.y || b[1] === m.to.y + 1) && b[2] === m.to.z);
    if (dark && (m.breaks.length || m.places.length)) return false; // cannot see: no digging, no placing
    // an open cell too dark to see is entered only by a miner who is in the light and carries a torch to set down there at once (the executor does); a cell the miner digs is lit from where it stands
    return dug || ctx.light(m.to.x, m.to.y, m.to.z) >= ctx.minLight || (!dark && ctx.has("torch") && !m.places.length);
  });
}
