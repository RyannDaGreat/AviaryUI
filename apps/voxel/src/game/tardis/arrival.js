/**
 * Where the player is put when they walk into or out of the Tardis, and the check that makes sure it is a safe place. Pure functions over a block lookup, so node tests can run them
 * over generated columns and the game can run them over the loaded world.
 *
 * Why this exists: the first version put the visitor at the plane of the inner door, 0.04 blocks from the wall, with a body 0.6 wide. The wall cells are solid, so when the new world finished
 * loading the game found the player "inside blocks" and lifted them up to the nearest open air: ABOVE THE ROOF of the building, where the only things are the roof and the void
 * round it. The rule now: a spot is used only when its floor is solid, the body fits, and (inside) the room round it is closed in on every side; the first spot of a list that passes is used.
 */
import {blocks} from "../blocks.js";
import {STEP_CELLS} from "./plan.js";

/** The player's body (player.js PLAYER): width and height in blocks. */
export const BODY = {w: 0.6, h: 1.8};
/** Distance (blocks) from the middle of a box to where a visitor who steps out of its door is put: the plane of the door is 0.5 out, the body is 0.3 deep, and a little more so the feet are clear of the box. */
export const EXIT_DISTANCE = 1.35;
/** Sideways steps (blocks) of the places tried in front of the door, and the steps up and down (blocks) of the floor tried at each: ground in front of a door is often a step higher or lower. */
const EXIT_SIDES = [0, 0.7, -0.7, 1.4, -1.4], EXIT_RISES = [0, 1, -1, 2, -2];
/** How many blocks a check looks for a wall in each direction before it calls the place open to the void. */
export const ENCLOSE_LIMIT = 64;

/**
 * Pure function. Whether a block id is solid for the purposes of an arrival check (air and unknown are not).
 *
 * @example isSolidId(0) // false
 * @example isSolidId(-1) // false (an unloaded cell is not known to be solid; the checks treat it as a problem of its own)
 */
export const isSolidId = id => id > 0 && !!blocks[id]?.solid;

/**
 * Query. Why a spot is not a safe place to stand, as a list of plain reasons (empty when it is safe): the body does not fit, there is no solid floor under the feet, a cell is not loaded.
 *
 * @param {(x: number, y: number, z: number) => number} get - block id at a cell (negative when not loaded)
 * @param {{x: number, y: number, z: number}} spot - feet position
 * @param {{solid?: Function}} [opts] - `solid(id)` tells solid blocks (default: the registry)
 * @returns {string[]}
 */
export function standProblems(get, {x, y, z}, {solid = isSolidId} = {}) {
  const half = BODY.w / 2, out = [];
  for (let cy = Math.floor(y); cy < y + BODY.h; cy++) for (let cz = Math.floor(z - half); cz <= Math.floor(z + half - 1e-6); cz++) for (let cx = Math.floor(x - half); cx <= Math.floor(x + half - 1e-6); cx++) {
    const id = get(cx, cy, cz);
    if (id < 0) out.push(`block ${cx},${cy},${cz} is not loaded`);
    else if (solid(id)) out.push(`the body would be inside the block at ${cx},${cy},${cz}`);
  }
  const under = get(Math.floor(x), Math.ceil(y) - 1, Math.floor(z));
  if (under < 0) out.push("the floor is not loaded");
  else if (!solid(under) || Math.abs(y - Math.round(y)) > 0.02) out.push("there is no solid floor under the feet");
  return out;
}

/**
 * Query. Whether the room round a spot is closed in: a wall within `limit` blocks to the four sides, a ceiling above and a floor below, all inside `bounds`. Looks at the height of the head, along the four
 * flat directions, and straight up and down. Returns the directions that run out of the bounds (or out of the limit) without meeting a solid block, i.e. where the void would be.
 *
 * @param {(x: number, y: number, z: number) => number} get
 * @param {{x: number, y: number, z: number}} spot
 * @param {number[]} bounds - [x0, y0, z0, x1, y1, z1] cells the building occupies, inclusive
 * @returns {string[]} for example ["north", "up"]; empty when closed in
 */
export function openDirections(get, {x, y, z}, bounds, {solid = isSolidId, limit = ENCLOSE_LIMIT} = {}) {
  const [x0, y0, z0, x1, y1, z1] = bounds, sx = Math.floor(x), sy = Math.floor(y + BODY.h / 2), sz = Math.floor(z);
  const dirs = {north: [0, 0, -1], east: [1, 0, 0], south: [0, 0, 1], west: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0]}, open = [];
  for (const [name, [dx, dy, dz]] of Object.entries(dirs)) {
    let hit = false;
    for (let i = 1; i <= limit; i++) {
      const cx = sx + dx * i, cy = sy + dy * i, cz = sz + dz * i;
      if (cx < x0 || cx > x1 || cy < y0 || cy > y1 || cz < z0 || cz > z1) break; // left the building without a wall: that is the void
      if (solid(get(cx, cy, cz))) { hit = true; break; }
    }
    if (!hit) open.push(name);
  }
  return open;
}

/**
 * Query. The first of a list of spots that is a safe place to stand (and, when `bounds` is given, closed in), or null; and what was wrong with each spot that was passed over.
 *
 * @param {(x: number, y: number, z: number) => number} get
 * @param {{x: number, y: number, z: number, yaw?: number}[]} spots - in order of preference
 * @param {{bounds?: number[], solid?: Function}} [opts]
 * @returns {{spot: object|null, rejected: {spot: object, why: string[]}[]}}
 */
export function pickSpot(get, spots, {bounds = null, solid = isSolidId} = {}) {
  const rejected = [];
  for (const spot of spots) {
    const why = standProblems(get, spot, {solid});
    if (bounds) why.push(...openDirections(get, spot, bounds, {solid}).map(d => `open to the void to the ${d}`));
    if (!why.length) return {spot, rejected};
    rejected.push({spot, why});
  }
  return {spot: null, rejected};
}

/**
 * Pure function. The places to try when someone steps out of a box's door, in order: straight in front of the door, then to its sides, each at the box's own floor height, then a step up or down.
 * `yaw` looks away from the box, the way the visitor walks out (yaw 0 looks toward -z, yaw PI toward +z).
 *
 * @param {{x: number, y: number, z: number, f: number}} box - the anchor cell (base of the box) and the facing of its door (0 north, 1 east, 2 south, 3 west)
 * @returns {{x: number, y: number, z: number, yaw: number}[]}
 *
 * @example exitSpots({x: 10, y: 64, z: 20, f: 2})[0].z // 21.85 (south of a box whose door faces south)
 * @example exitSpots({x: 10, y: 64, z: 20, f: 3})[0].x // 8.15
 * @example exitSpots({x: 10, y: 64, z: 20, f: 0}).length // 25
 */
export function exitSpots(box) {
  const [nx, nz] = STEP_CELLS[box.f], yaw = Math.atan2(-nx, -nz);
  const out = [];
  for (const rise of EXIT_RISES) for (const side of EXIT_SIDES) out.push({x: box.x + 0.5 + nx * EXIT_DISTANCE - nz * side, y: box.y + rise, z: box.z + 0.5 + nz * EXIT_DISTANCE + nx * side, yaw});
  return out;
}
