/**
 * Body collision against the block world: boxes of any block shape, axis-separated movement, step-up, liquids and climbing.
 * A body is {x, y, z, w, h, vx, vy, vz, onGround, ...}: (x, y, z) is the bottom centre, w is the width and depth.
 */
import {requireFinite} from "./finite.js";
import {blocks, collisionBoxes, ID} from "./blocks.js";
import {currentAt} from "./boats/current.js";
import {shapeBoxesIn} from "./shapes/runtime.js";

/** Below this size a move is a rest; also the gap kept between a body and a wall. */
const EPSILON = 1e-4;
/** How far under the feet the block that the body stands on is read, and how much lower an escalator step edge is looked for (a stair step is half a block). */
const UNDER_REACH = 0.1, STAIR_DROP = 0.5;
/** How far inside the footprint's edge (blocks) the corner samples sit: a body with only a sliver of its feet on a carrying step is still carried off it. */
const EDGE_INSET = 0.01;
/** Largest distance moved in one sub-step, so fast bodies cannot skip through a block. */
const MAX_STEP = 0.4;
/** Highest ledge (blocks) a body walks up without jumping: a slab (0.5) is a step, a full block (1) is not. Roads and paths build their rises from slabs and stairs (structures/roads.js). */
export const STEP_UP = 0.6;
/** Share of the body height at which water counts as up to the chest: from there on the body swims. A one-block-deep pond is only wading. */
export const CHEST_HEIGHT = 0.6;
/** Cell id returned by the world for blocks of columns that are not loaded: treated as a solid wall. */
const UNLOADED = -1;
/** Cells below a region that are read too: fences, rails and walls have boxes 1.5 blocks tall, so the cell under the lowest one can hold the upper half of a box. */
const TALL_BELOW = 1;
/**
 * Farthest a body is pushed out of boxes it overlaps (a door leaf or an island moving into it), blocks. A body that needs more stays where it is and can walk out
 * (moveAxis never stops a body on a box it already overlaps), so nothing ever moves a body far: the old way (snap to the far face of every box in turn) threw players across walls.
 */
export const MAX_PUSH = 2;
/** Directions tried for a push out, up first: when two are equally short, up wins (standing on what came in is the usual answer). */
const PUSH_DIRECTIONS = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];

/**
 * Query. Collision boxes (world units) of the blocks overlapping a region.
 *
 * @param {object} world - needs getBlock(x, y, z)
 * @param {number[]} lo - [x, y, z] minimum corner
 * @param {number[]} hi - [x, y, z] maximum corner
 * @param {number[][]} out - cleared and filled with [x0, y0, z0, x1, y1, z1]
 * @param {((x: number, y: number, z: number) => boolean)|null} [holes] - cells that are open for this body whatever they hold (`body.holes`:
 *   the wall cells behind a linked portal's opening, so the player can step into the opening; portals.js)
 * @returns {number[][]} out
 */
export function boxesIn(world, lo, hi, out, holes = null) {
  if (world.mirrorBoxes) return world.mirrorBoxes(lo, hi, out, holes); // a world seen mirrored for a flipped-gravity room (gravity/flip.js)
  out.length = 0;
  for (let y = Math.floor(lo[1]) - TALL_BELOW; y <= Math.floor(hi[1]); y++)
    for (let z = Math.floor(lo[2]); z <= Math.floor(hi[2]); z++)
      for (let x = Math.floor(lo[0]); x <= Math.floor(hi[0]); x++) {
        if (holes?.(x, y, z)) continue;
        const id = world.getBlock(x, y, z);
        if (id === 0) continue;
        if (id === UNLOADED) { out.push([x, y, z, x + 1, y + 1, z + 1]); continue; }
        const d = blocks[id];
        const boxes = d.dyn ? shapeBoxesIn(d, world, x, y, z).collide : collisionBoxes(id); // stairs and fences take their shape from the neighbours (shapes/)
        if (!boxes) continue;
        for (const b of boxes) out.push([x + b[0] / 16, y + b[1] / 16, z + b[2] / 16, x + b[3] / 16, y + b[4] / 16, z + b[5] / 16]);
      }
  world.extraBoxes?.(lo, hi, out);
  world.moverBoxes?.(lo, hi, out); // assemblies and tether chains (assembly/): solid things that move
  world.animBoxes?.(lo, hi, out); // doors that swing, slide or roll, and revolving doors (multiblock/manager.js)
  return out;
}

const scratch = [];

/**
 * Command. Moves a body along one axis by `d`, stopping at boxes; updates body position and returns the distance moved.
 * Only boxes the move runs into stop it: a box the body already overlapped along this axis before the move is passed (as in classic block games), so a body
 * that something moved into can walk out instead of being snapped to the far face of each box in turn (that snapping threw players blocks away).
 *
 * @param {object} world
 * @param {object} body
 * @param {number} axis - 0 x, 1 y, 2 z
 * @param {number} d
 * @returns {number} distance actually moved
 */
export function moveAxis(world, body, axis, d) {
  if (d === 0) return 0;
  const half = body.w / 2;
  const key = ["x", "y", "z"][axis];
  const before = body[key];
  const extent = axis === 1 ? body.h : half, beforeLo = axis === 1 ? before : before - half, beforeHi = before + extent; // the body's span on this axis before the move
  body[key] += d;
  const lo = [body.x - half, body.y, body.z - half], hi = [body.x + half, body.y + body.h, body.z + half];
  const boxes = boxesIn(world, [lo[0], lo[1], lo[2]], [hi[0], hi[1], hi[2]], scratch, body.holes);
  for (const b of boxes) {
    if (hi[0] <= b[0] + EPSILON || lo[0] >= b[3] - EPSILON || hi[1] <= b[1] + EPSILON || lo[1] >= b[4] - EPSILON || hi[2] <= b[2] + EPSILON || lo[2] >= b[5] - EPSILON) continue;
    if (beforeHi > b[axis] + EPSILON && beforeLo < b[axis + 3] - EPSILON) continue; // already inside this box along the axis: not run into

    if (axis === 1) { body.y = d > 0 ? b[1] - body.h - EPSILON : b[4] + EPSILON; lo[1] = body.y; hi[1] = body.y + body.h; }
    else if (axis === 0) { body.x = d > 0 ? b[0] - half - EPSILON : b[3] + half + EPSILON; lo[0] = body.x - half; hi[0] = body.x + half; }
    else { body.z = d > 0 ? b[2] - half - EPSILON : b[5] + half + EPSILON; lo[2] = body.z - half; hi[2] = body.z + half; }
  }
  return body[key] - before;
}

/**
 * Command. Moves a body by (dx, dy, dz) with collisions, stepping up low ledges when it was on the ground.
 * Sets body.onGround, body.hitWall (bool), body.hitX and body.hitZ (the blocked axes), body.hitCeiling.
 *
 * @param {object} world
 * @param {object} body
 * @param {number} dx @param {number} dy @param {number} dz
 * @param {object} [opts]
 * @param {number} [opts.step] - highest ledge to walk up (blocks)
 * @param {boolean} [opts.edgeGuard] - do not walk off ledges (sneaking)
 */
export function moveBody(world, body, dx, dy, dz, opts = {}) {
  world.movers?.carry(body); // a body riding an assembly moves with it first (assembly/mover.js)
  if (!world.movers?.ride(body, dx, dy, dz, opts, moveCore)) moveCore(world, body, dx, dy, dz, opts); // riders collide with their mover in its own frame (exact on a turning deck)
  world.movers?.track(body); // finds what the body stands on: it rides that mover from the next move on
}

/** Command. The body of moveBody without the carrying: collision of a body moving by (dx, dy, dz) against the boxes of a world. */
function moveCore(world, body, dx, dy, dz, opts = {}) {
  requireFinite("moveBody", dx, dy, dz); // the step count below is dist / MAX_STEP: an infinite move is an endless loop
  depenetrate(world, body); // something moved into the body since its last move (a door leaf, an island): out first, a short way
  const step = opts.step ?? STEP_UP;
  const dist = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
  const n = Math.max(1, Math.ceil(dist / MAX_STEP));
  body.hitWall = false; body.hitX = false; body.hitZ = false; body.hitCeiling = false;
  const wasGround = body.onGround;
  let grounded = false;
  for (let i = 0; i < n; i++) {
    const sx = dx / n, sy = dy / n, sz = dz / n;
    const movedY = moveAxis(world, body, 1, sy);
    if (sy < 0 && Math.abs(movedY - sy) > EPSILON) grounded = true;
    if (sy > 0 && Math.abs(movedY - sy) > EPSILON) { body.hitCeiling = true; body.vy = Math.min(body.vy ?? 0, 0); }
    const ox = body.x, oz = body.z, oy = body.y;
    let mx = moveAxis(world, body, 0, sx);
    let mz = moveAxis(world, body, 2, sz);
    const blocked = Math.abs(mx - sx) > EPSILON || Math.abs(mz - sz) > EPSILON;
    if (blocked && (wasGround || grounded) && step > 0 && (sx !== 0 || sz !== 0)) {
      const walked = Math.hypot(mx, mz);
      const sx1 = body.x, sz1 = body.z, sy1 = body.y;
      body.x = ox; body.z = oz; body.y = oy;
      const up = moveAxis(world, body, 1, step);
      moveAxis(world, body, 0, sx); moveAxis(world, body, 2, sz);
      moveAxis(world, body, 1, -up - EPSILON * 2);
      const stepped = Math.hypot(body.x - ox, body.z - oz);
      if (stepped > walked + EPSILON && body.y >= oy - EPSILON) { mx = body.x - ox; mz = body.z - oz; grounded = true; }
      else { body.x = sx1; body.z = sz1; body.y = sy1; body.hitWall = true; }
    } else if (blocked) body.hitWall = true;
    if (Math.abs(mx - sx) > EPSILON) body.hitX = true;
    if (Math.abs(mz - sz) > EPSILON) body.hitZ = true;
    if (opts.edgeGuard && (wasGround || grounded) && !hasSupport(world, body)) { body.x = ox; body.z = oz; }
  }
  body.onGround = grounded || (dy <= 0 && probeGround(world, body));
  if (body.onGround && body.vy < 0) body.vy = 0;
}

/**
 * Query. Whether the body, moved by (dx, dy, dz), would overlap no collision box.
 *
 * @param {object} world
 * @param {object} body
 * @param {number} dx @param {number} dy @param {number} dz
 * @returns {boolean}
 */
export function fitsAt(world, body, dx, dy, dz) {
  const moved = {...body, x: body.x + dx, y: body.y + dy, z: body.z + dz}, half = body.w / 2;
  const boxes = boxesIn(world, [moved.x - half, moved.y, moved.z - half], [moved.x + half, moved.y + body.h, moved.z + half], [], body.holes);
  return !boxes.some(b => overlaps(moved, b));
}

/**
 * Pure function. Whether a body's box overlaps box b by more than EPSILON on every axis (a body resting against a face, EPSILON away, does not).
 *
 * @param {{x: number, y: number, z: number, w: number, h: number}} body
 * @param {number[]} b - [x0, y0, z0, x1, y1, z1]
 * @returns {boolean}
 *
 * @example deepOverlap({x: 0.5, y: 0, z: 0.5, w: 0.6, h: 1.8}, [0, 1, 0, 1, 2, 1]) // true: the head is in the block above
 * @example deepOverlap({x: 0.5, y: 1.0001, z: 0.5, w: 0.6, h: 1.8}, [0, 0, 0, 1, 1, 1]) // false: standing on it
 */
export function deepOverlap(body, b) {
  const half = body.w / 2;
  return body.x + half > b[0] + EPSILON && body.x - half < b[3] - EPSILON && body.y + body.h > b[1] + EPSILON && body.y < b[4] - EPSILON && body.z + half > b[2] + EPSILON && body.z - half < b[5] - EPSILON;
}

/**
 * Pure function. How far a body must move along a unit axis direction to leave box b (it must overlap b).
 *
 * @param {{x: number, y: number, z: number, w: number, h: number}} body
 * @param {number[]} b - [x0, y0, z0, x1, y1, z1]
 * @param {number[]} dir - one of the six axis directions, e.g. [0, 1, 0]
 * @returns {number}
 *
 * @example exitAlong({x: 0.5, y: 0.75, z: 0.5, w: 0.6, h: 1.8}, [0, 0, 0, 1, 1, 1], [0, 1, 0]) // 0.25: feet a quarter block deep, out upward
 * @example exitAlong({x: 0.5, y: 0.75, z: 0.5, w: 0.6, h: 1.8}, [0, 0, 0, 1, 1, 1], [1, 0, 0]) // 0.8: out to the east
 */
export function exitAlong(body, b, dir) {
  const half = body.w / 2, axis = dir[0] ? 0 : dir[1] ? 1 : 2, sign = dir[axis];
  const lo = axis === 1 ? body.y : (axis === 0 ? body.x : body.z) - half, hi = axis === 1 ? body.y + body.h : lo + body.w;
  return sign > 0 ? b[axis + 3] - lo : hi - b[axis];
}

/**
 * Query. The shortest distance (blocks) a body can move along a unit axis direction to overlap no collision box, or Infinity when that is more than `max`.
 * Each pass moves the body past every box it still overlaps, so the search ends after at most as many passes as there are boxes in the way.
 *
 * @param {object} world - needs getBlock (boxesIn)
 * @param {{x: number, y: number, z: number, w: number, h: number}} body
 * @param {number[]} dir - one of the six axis directions
 * @param {number} [max] - farthest push, blocks
 * @returns {number}
 */
export function pushDistance(world, body, dir, max = MAX_PUSH) {
  const half = body.w / 2, found = [];
  for (let d = 0; ;) {
    const at = {x: body.x + dir[0] * d, y: body.y + dir[1] * d, z: body.z + dir[2] * d, w: body.w, h: body.h};
    boxesIn(world, [at.x - half, at.y, at.z - half], [at.x + half, at.y + body.h, at.z + half], found, body.holes);
    let need = 0;
    for (const b of found) if (deepOverlap(at, b)) need = Math.max(need, exitAlong(at, b, dir));
    if (need === 0) return d;
    d += need + EPSILON * 2;
    if (d > max) return Infinity;
  }
}

/**
 * Command. Pushes a body out of the collision boxes it overlaps, the shortest way along one of the six axis directions, at most MAX_PUSH blocks; when no
 * direction is that short it stays (and can walk out, see moveAxis). Called at the start of every move, so something that moves into a body a little each
 * step (a swinging door leaf, a drifting island) pushes it along the way it moves.
 *
 * @param {object} world
 * @param {object} body - {x, y, z, w, h} (x, y, z changed)
 * @returns {number[]|null} the push [dx, dy, dz], or null when nothing overlapped or no short way out exists
 */
export function depenetrate(world, body) {
  const half = body.w / 2;
  if (!boxesIn(world, [body.x - half, body.y, body.z - half], [body.x + half, body.y + body.h, body.z + half], scratch, body.holes).some(b => deepOverlap(body, b))) return null;
  let best = null, bestD = Infinity;
  for (const dir of PUSH_DIRECTIONS) { const d = pushDistance(world, body, dir, Math.min(bestD, MAX_PUSH)); if (d < bestD) { bestD = d; best = dir; } }
  if (!best) return null;
  const push = best.map(v => v * bestD);
  body.x += push[0]; body.y += push[1]; body.z += push[2];
  return push;
}

/** Query. Whether something solid is within a hair under the body (it stands on it). */
function probeGround(world, body) {
  const half = body.w / 2;
  const boxes = boxesIn(world, [body.x - half, body.y - 0.02, body.z - half], [body.x + half, body.y, body.z + half], scratch, body.holes);
  return boxes.some(b => b[4] >= body.y - 0.02 && b[1] < body.y && b[0] < body.x + half && b[3] > body.x - half && b[2] < body.z + half && b[5] > body.z - half);
}

/** Query. Whether any solid lies under the body's footprint within 0.6 blocks (used to stop sneaking off edges). */
export function hasSupport(world, body) {
  const half = body.w / 2;
  const boxes = boxesIn(world, [body.x - half, body.y - 0.6, body.z - half], [body.x + half, body.y, body.z + half], scratch, body.holes);
  return boxes.some(b => b[4] <= body.y + 0.3 && b[0] < body.x + half && b[3] > body.x - half && b[2] < body.z + half && b[5] > body.z - half);
}

/**
 * Query. What the body is touching: liquid at the feet (standing on the ground in water that only reaches the legs is wading, not swimming) and the head, climbable block at the centre, and block flags under the feet.
 *
 * @param {object} world
 * @param {object} body
 * @returns {{water: boolean, feetWater: boolean, lava: boolean, headWater: boolean, headLava: boolean, climb: boolean, climbBlock: object|null, slow: number, damage: number, under: object|null, carry: number[]|null, stream: number[]|null}} carry = [vx, vz] an escalator step moves the body; stream = [vx, vz] blocks per second the running water under the chest carries it (null in still water and out of water)
 */
export function surroundings(world, body) {
  // world.overlayLiquid (optional): water that is a level, not blocks (Low Tide's tide, worlds/lowtide/runtime.js); asked only for air cells
  const blockAt = (dy) => { const x = Math.floor(body.x), y = Math.floor(body.y + dy), z = Math.floor(body.z), id = world.getBlock(x, y, z); return id > 0 ? blocks[id] : id === 0 && world.overlayLiquid ? world.overlayLiquid(x, y, z) : null; };
  const feet = blockAt(0.15), mid = blockAt(body.h * 0.5), chest = blockAt(body.h * CHEST_HEIGHT), head = blockAt(body.h - 0.12);
  const underAt = dy => { const id = world.getBlock(Math.floor(body.x), Math.floor(body.y - dy), Math.floor(body.z)); return id > 0 ? blocks[id] : null; };
  const under = underAt(UNDER_REACH);
  // A body standing on the edge of a stair step has its centre over the step below: also look half a block lower for a carrying block (escalator)
  // A body with its centre already past the last step but its feet still on the step's lip (centre over air) is carried too, so it rides off the escalator instead of parking on the lip
  const half = body.w / 2 - EDGE_INSET;
  const cornerCarry = () => { for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const id = world.getBlock(Math.floor(body.x + cx * half), Math.floor(body.y - UNDER_REACH), Math.floor(body.z + cz * half)); if (id > 0 && blocks[id].carry) return blocks[id].carry; } return null; };
  const carry = under?.carry ?? underAt(UNDER_REACH + STAIR_DROP)?.carry ?? (under ? null : cornerCarry());
  const liquid = (b, kind) => !!b && b.liquid === kind;
  // running water (rapids, the foot of a fall) carries a body the way it carries a boat (boats/current.js); an unloaded cell counts as stone
  const solidIfUnloaded = (x, y, z) => { const id = world.getBlock(x, y, z); return id < 0 ? ID.stone : id; };
  const flow = liquid(chest, "water") ? currentAt(solidIfUnloaded, Math.floor(body.x), Math.floor(body.y + body.h * CHEST_HEIGHT), Math.floor(body.z)) : null;
  // world.streamAt (optional): a current a biome sets by its own table, not by water levels (the Flooded Caves' tubes, deep/biomes/drowned.js)
  const stream = flow && (flow.x || flow.z) ? [flow.x, flow.z] : liquid(chest, "water") ? world.streamAt?.(Math.floor(body.x), Math.floor(body.y + body.h * CHEST_HEIGHT), Math.floor(body.z)) ?? null : null;
  const slow = Math.min(...[feet, mid].map(b => b ? b.slow : 1));
  const damage = Math.max(...[feet, mid].map(b => b ? b.damage : 0));
  return {
    water: liquid(chest, "water") || liquid(feet, "water") && !body.onGround, feetWater: liquid(feet, "water"), lava: liquid(feet, "lava") || liquid(mid, "lava"),
    headWater: liquid(head, "water"), headLava: liquid(head, "lava"),
    climb: !!(mid?.climb || feet?.climb), climbBlock: mid?.climb ? mid : feet?.climb ? feet : null, slow, damage, under, carry, stream,
  };
}

/** Query. Whether a body's box overlaps a box [x0,y0,z0,x1,y1,z1]. */
export function overlaps(body, b) {
  const half = body.w / 2;
  return body.x + half > b[0] && body.x - half < b[3] && body.y + body.h > b[1] && body.y < b[4] && body.z + half > b[2] && body.z - half < b[5];
}
