/**
 * Where the ways between the Backrooms levels are, as the notebook and the wall marks need them: a list of {key, x, y, z} (an exit key of
 * levels.js and the cell a player stands in to meet it). The Yellow Rooms' ways are set pieces found by looking at the piece cells round the
 * player; every other level has a fixed few, given by its own `portals(seed)`.
 */
import {PIECE} from "../layout.js";
import {pieceSpot} from "../gen.js";
import {levelById} from "../levels/registry.js";

/** The exit each Yellow Rooms piece is the way to (the link pieces of levels/links.js, the white light, and the two pieces with holes in the floor). */
export const PIECE_EXIT = {
  link_fire: "yellowrooms>chasm:fire", link_elevator: "yellowrooms>hotel:elevator", link_ladder: "yellowrooms>stacks", way_out: "yellowrooms>home",
  pit: "yellowrooms>chasm:house", pit_grid: "yellowrooms>chasm:house",
};
/** The exit of each portal of the other levels (`portals(seed)` ids, see levels/<level>/index.js). */
export const PORTAL_EXIT = {
  chasm: {fire_exit: "chasm>yellowrooms", slab_door: "chasm>utility"},
  hotel: {elevator: "hotel>yellowrooms", service_door: "hotel>stacks"},
  utility: {heavy_door: "utility>chasm", freight_lift: "utility>stacks"},
  stacks: {roof_closet: "stacks>yellowrooms", utility_closet: "stacks>utility", hotel_closet: "stacks>hotel"},
};

const fixed = new Map();
/** Query (memoized per level and seed). The fixed exit spots of a level other than the Yellow Rooms. */
function fixedSpots(levelId, seed) {
  const k = `${levelId}:${seed}`;
  if (!fixed.has(k)) {
    const map = PORTAL_EXIT[levelId];
    fixed.set(k, levelById(levelId).portals(seed).filter(p => map[p.id]).map(p => ({key: map[p.id], x: Math.floor(p.at[0]), y: Math.floor(p.at[1]), z: Math.floor(p.at[2])})));
  }
  return fixed.get(k);
}

/**
 * Query. The exit spots of the Yellow Rooms in the 3 x 3 piece cells round a point.
 *
 * @param {{plan: (x: number, z: number) => {piece: {id: string}}|null}} gen - the Yellow Rooms generator
 * @param {number} x @param {number} z
 * @returns {{key: string, x: number, y: number, z: number}[]}
 */
export function yellowSpotsNear(gen, x, z) {
  const out = [];
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const plan = gen.plan(x + di * PIECE, z + dj * PIECE), key = plan && PIECE_EXIT[plan.piece.id];
    if (!key) continue;
    const s = pieceSpot(plan);
    out.push({key, x: Math.floor(s.x), y: Math.floor(s.y), z: Math.floor(s.z)});
  }
  return out;
}

/**
 * Query. The exit spots of a level near a point: all of the fixed ones for the other levels, the pieces round the point for the Yellow Rooms.
 *
 * @param {string} levelId
 * @param {object} gen - the level's generator (`terrain.liminal`)
 * @param {number} seed - integer seed of the home world
 * @param {number} x @param {number} z
 * @returns {{key: string, x: number, y: number, z: number}[]}
 */
export const spotsNear = (levelId, gen, seed, x, z) => levelId === "yellowrooms" ? yellowSpotsNear(gen, x, z) : fixedSpots(levelId, seed);
