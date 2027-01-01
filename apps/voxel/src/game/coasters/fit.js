/**
 * Coasters and buildings (owner R233, R234): what a coaster course may touch, and what happens where it must pass through a building anyway.
 * A course keeps off every standing structure (a building's footprint: `collides`, used by the planner). Where a bore still meets a building (a structure the
 * planner could not see, or a route that was laid before this rule), the tunnel is lined like a real tunnel (`sealBuildings`): the cells round the bore, under
 * its floor and over its roof that lie inside the building are filled with the building's own wall block, so no wall is left with a raw hole and no room opens onto the track.
 * Era-gated (world/era.js ERA_COASTER_FIT): older worlds keep their old coasters.
 */
import {ID} from "../blocks.js";
import {isBuildingBlock, isWallBlock, isOpen} from "./buildingblock.js";
import {boreRadius, roofOver, undersideOf, LINING} from "./tunnels.js";
import {Y_MIN} from "../structures/kit.js";

/** Kinds a coaster may cross: roads (on posts), landmark mountains (tunnels through terrain), other coasters, the rail lines (mine carts run under ground or on their own bed) and the lantern shrines and wild country (large plans, mostly empty ground). */
export const CROSSABLE = new Set(["road", "landmark", "landmark_mountain", "greatcoaster", "underworld", "railline", "deepline", "wild", "lshrine"]);
/** Samples of a course are tested this many blocks apart (the bore is 2.4 blocks wide at least, and a building is never thinner than 3). */
const TEST_SPACING = 2;
/**
 * Pure function. How far (blocks, horizontally) from a track's point the tunnel clears and lines: the bore plus its lining.
 * @example boreReach({flags: {}}) // 3.6 (the usual 2.4 bore and 1.2 of lining)
 */
export const boreReach = track => boreRadius(track) + LINING.thick;

/**
 * Pure function. Whether a point lies in the exempt strip of a city's coaster corridor (structures/city.js coasterCorridor).
 * @example inExemptStrip({exempt: [-111, 8, 111, 14]}, 0, 11) // true
 * @example inExemptStrip({exempt: [-111, 8, 111, 14]}, 0, 30) // false
 */
export const inExemptStrip = (corridor, x, z) => x >= corridor.exempt[0] && x <= corridor.exempt[2] && z >= corridor.exempt[1] && z <= corridor.exempt[3];

/**
 * Pure function. The sample indices [i, ...] of a track (every TEST_SPACING blocks) whose bore, lining included, touches a rectangle that `partsAt(x, z)` gives for its point
 * (the rectangles [x0, z0, x1, z1] of the standing structures near that point; a superset is fine). The rails' height does not count: the posts of a high track stand on the ground under it.
 *
 * @param {{n: number, h: number, P: number[][], flags?: object}} track @param {(x: number, z: number) => number[][]} partsAt
 * @returns {number[]}
 * @example collides({n: 3, h: 1, P: [[0, 5, 0], [5, 5, 0], [10, 5, 0]], flags: {}}, () => [[4, -1, 6, 1]]) // [2] (samples 0 and 2 are tested; the bore of the one at x = 10 reaches x = 6.4)
 */
export function collides(track, partsAt) {
  const R = boreReach(track), every = Math.max(1, Math.round(TEST_SPACING / track.h)), hit = [];
  for (let i = 0; i < track.n; i += every) {
    const [x, , z] = track.P[i];
    if (partsAt(x, z).some(r => x + R >= r[0] && x - R <= r[2] + 1 && z + R >= r[1] && z - R <= r[3] + 1)) hit.push(i);
  }
  return hit;
}


/**
 * Query. The highest building block of a column at or under y `from` (down to `to`), or -Infinity.
 * @param {object} b - column builder
 */
const topBuilding = (b, x, z, from, to) => { for (let y = Math.min(from, b.top); y >= to; y--) if (isBuildingBlock(b.get(x, y, z))) return y; return -Infinity; };

/** Query. The wall block of a column: the first wall block from y down in the column (the building's own material), else stone brick. */
const wallOf = (b, x, z, from, to) => { for (let y = Math.min(from, b.top); y >= to; y--) { const id = b.get(x, y, z); if (isWallBlock(id)) return id; } return ID.stone_brick; };

/**
 * Command. Lines the bore of a stretch of track where it runs inside a building. For every sample whose bore touches a rectangle of `parts`: each cell of the ring
 * between the bore and its lining (the walls, the floor under the ties and the roof) that is air or soft, in a column that holds a building block at or over that height
 * (the cell is inside the building), becomes the column's own wall block. Run after `carve`, which cleared the bore itself. Cells outside buildings are left as they are.
 *
 * The samples [from, to] are the stretch; the bore cells of every sample of the course (not only the stretch's neighbours: a ring cell of this stretch can be a bore cell of a sample far along the track) are kept open, so another sample's lining never fills a bore.
 *
 * Two steps, because `carve` removes the roof slab of a tower where the bore goes through it, and the lining over the bore reads the column's top from that slab: call this BEFORE `carve`
 * (it reads which columns are building and what their wall is), and call the function it returns AFTER `carve` (it fills the ring).
 *
 * @param {object} b - column builder @param {import("../rails/track.js").Track} track - the whole course @param {number} from @param {number} to - first and last sample of the stretch
 * @param {number[][]} parts - rectangles of the standing structures near the stretch
 * @returns {() => void} the lining step, to run after `carve`
 */
export function sealBuildings(b, track, from, to, parts) {
  const R = boreRadius(track), R2 = R + LINING.thick, every = Math.max(1, Math.round(0.5 / track.h)), seen = new Map(), margin = Math.ceil((R2 + 1) / track.h), lo = Math.max(0, from - margin), hi = Math.min(track.n - 1, to + margin);
  const bored = new Set(); // the cells of the bore of every sample in reach (keys by x, y, z): they stay open
  for (let i = 0; i < track.n; i += every) { // the whole course: the bore of another pass (or of a stretch that is far along the track but close in space) stays open too
    const p = track.P[i], y0 = Math.floor(undersideOf(track, i)), y1 = Math.floor(p[1] + roofOver(track));
    if (p[0] + R < b.x0 || p[0] - R > b.x1 + 1 || p[2] + R < b.z0 || p[2] - R > b.z1 + 1) continue;
    for (let z = Math.max(b.z0, Math.floor(p[2] - R)); z <= Math.min(b.z1, Math.floor(p[2] + R)); z++) for (let x = Math.max(b.x0, Math.floor(p[0] - R)); x <= Math.min(b.x1, Math.floor(p[0] + R)); x++) {
      if ((x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2 <= R * R) for (let y = y0; y <= y1; y++) bored.add(`${x},${y},${z}`);
    }
  }
  const wallFor = (x, z) => { const key = `${x},${z}`; if (!seen.has(key)) { const top = topBuilding(b, x, z, b.top, Y_MIN); seen.set(key, {top, wall: top === -Infinity ? ID.stone_brick : wallOf(b, x, z, top, Y_MIN)}); } return seen.get(key); }; // once per column, whatever height the sample is at
  /** Command. Calls `visit(x, z, y0, y1, top, wall)` for every column of the lining's reach that is in a standing structure and holds a building block, for every sample of the stretch. */
  const eachRingColumn = visit => {
  for (let i = lo; i <= hi; i += every) {
    const p = track.P[i];
    if (p[0] + R2 < b.x0 || p[0] - R2 > b.x1 + 1 || p[2] + R2 < b.z0 || p[2] - R2 > b.z1 + 1) continue;
    const y0 = Math.floor(undersideOf(track, i)), y1 = Math.floor(p[1] + roofOver(track));
    for (let z = Math.max(b.z0, Math.floor(p[2] - R2)); z <= Math.min(b.z1, Math.floor(p[2] + R2)); z++) for (let x = Math.max(b.x0, Math.floor(p[0] - R2)); x <= Math.min(b.x1, Math.floor(p[0] + R2)); x++) {
      const d2 = (x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2;
      if (d2 > R2 * R2 || !parts.some(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3])) continue;
      const {top, wall} = wallFor(x, z);
      if (top === -Infinity) continue; // open ground or air over this column: no building here
      visit(x, z, y0, y1, top, wall);
    }
  }
  };
  eachRingColumn(() => {}); // fills `seen` with the columns as they are now, before the carve
  return () => eachRingColumn((x, z, y0, y1, top, wall) => {
    for (let y = y0 - 1; y <= Math.min(y1 + 1, top + 1); y++) {
      if (bored.has(`${x},${y},${z}`)) continue; // a bore stays open (this sample's, or another's)
      if (isOpen(b.get(x, y, z))) b.set(x, y, z, wall); // air and soft things (plants, torches, furniture) become wall
    }
  });
}
