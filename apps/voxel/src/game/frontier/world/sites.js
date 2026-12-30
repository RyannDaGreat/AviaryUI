/**
 * The outdoor work sites of a town, found in the real landscape (the ground of paint.js makeGround) and not in the town: where fishers fish, where they dig bait.
 * Later steps add fields, woods and the mine here. A site is a pure function of the ground and the town's plan, so the generator (which paints it) and the
 * walking people (who use it) always agree. Runs in the world workers and on the main thread: no DOM, no three.js.
 * Every distance and count here is invented and not approved by owner.
 *
 * Glossary: shore spot = a dry cell on the lake's rim where one angler stands (`stand`), facing the water (`target`, 2 blocks out); bait patch = a small bare-earth plot
 * a few blocks back from the shore where worms are dug; landing = the planks and posts of a little jetty at the middle of the fishing arc.
 */
import {SHORE_WOBBLE} from "./lakes.js";
import {GROUND_Y} from "./paint.js";
import {laneCells} from "./streets.js";

/** Blocks between two neighbouring anglers on the shore (so rods and bodies do not overlap). */
export const FISH_SPACING = 2.6;
/** Blocks out over the water a cast lands from the angler's cell (the bobber lands about here: gear.js LINE_AT is 2.2). */
export const CAST_REACH = 2.2;
/** Blocks the bait patch lies inland of the shore line, and its width and depth in cells. */
export const BAIT_INLAND = 4, BAIT_SIZE = 3;
/** How many blocks further inland, and how many blocks to each side along the shore, the bait patch may be moved to find flat dry ground clear of lanes and lots (not approved by owner). */
const BAIT_SEARCH = 8;
/** Blocks of jetty built out over the water from the shore, and the blocks it is wide. */
export const JETTY_LENGTH = 3;
/** Blocks higher than the town's ground a bank may be for an angler to stand on it (a steeper bank is a cliff, not a place to fish from). */
export const MAX_BANK = 1;
/** Step (blocks) of the ray that looks for where the land meets the water. */
const RAY_STEP = 0.25;

/**
 * Pure function. The height an angler's shore lies at: the lake's own `level` (a lake of the varied land, land/fishing.js: one above its water's top block) or the town's ground height.
 *
 * @param {{level?: number}} lake @returns {number}
 * @example fishLevelOf({}) // 40
 * @example fishLevelOf({level: 33}) // 33
 */
export const fishLevelOf = lake => lake?.level ?? GROUND_Y;

/**
 * Pure function. The last dry point before the water along a ray from a lake's far side in to its middle, or null when the ray finds no water.
 *
 * @param {{x: number, z: number, r: number}} lake @param {number} angle - radians, from the lake's middle outward @param {(x: number, z: number) => boolean} wet
 * @returns {{land: number[], water: number[]}|null} points [x, z]: the dry point just outside the water and the first wet point
 * @example rayShore({x: 0, z: 0, r: 10}, 0, (x, z) => x < 8) // {land: [8.25, 0], water: [8, 0]}
 */
export function rayShore(lake, angle, wet) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  for (let d = lake.r * (1 + SHORE_WOBBLE) + 2; d > 0; d -= RAY_STEP) {
    const x = lake.x + dx * d, z = lake.z + dz * d;
    if (wet(Math.floor(x), Math.floor(z))) return {land: [lake.x + dx * (d + RAY_STEP), lake.z + dz * (d + RAY_STEP)], water: [x, z]};
  }
  return null;
}

/**
 * Pure function. Angles round a lake in the order a crowd of anglers fills them: the one facing the town first, then alternately either side of it, as many as the shore holds at
 * FISH_SPACING (each angle is FISH_SPACING / r radians from the next).
 *
 * @param {number} facing - radians @param {number} r - mean radius @returns {number[]}
 * @example fishAngles(0, 10).slice(0, 3).map(a => +a.toFixed(2)) // [0, 0.26, -0.26]
 */
export function fishAngles(facing, r) {
  const step = FISH_SPACING / r, n = Math.floor(2 * Math.PI / step), out = [facing];
  for (let k = 1; out.length < n; k++) { out.push(facing + k * step); if (out.length < n) out.push(facing - k * step); }
  return out;
}

/**
 * Pure function. The fishing site of a town: shore spots on its lake from the town's side round, the bait patch just inland of the first one, and the jetty. Null when the town
 * has no lake.
 *
 * @param {{id: number, cx: number, cz: number}} town - plan town
 * @param {{lakes: Array<{x: number, z: number, r: number, town: number}>, waterAt: (x: number, z: number) => boolean, heightAt: (x: number, z: number) => number}} ground - makeGround result
 * @returns {{lake: object, spots: Array<{stand: number[], target: number[]}>, bait: {cells: number[][], stands: Array<{stand: number[], target: number[]}>}, jetty: number[][], facing: number}|null} cells and points [x, z]; stand and target are cell centres or points
 * @example fishSite({id: 0, cx: 0, cz: 0}, {lakes: [{x: 40, z: 0, r: 10, town: 0, seed: 0}], waterAt: (x, z) => Math.hypot(x - 40, z) < 10, heightAt: () => 40}).spots[0].stand // [30.5, 0.5] (about)
 */
export function fishSite(town, ground) {
  const lake = ground.lakes.find(l => l.town === town.id);
  if (!lake) return null;
  const level = fishLevelOf(lake), flatness = lake.level === undefined ? 0 : MAX_BANK; // a lake of the varied land lies at its own height, and its shore is natural ground, not a flat plate
  const facing = Math.atan2(town.cz - lake.z, town.cx - lake.x), wet = (x, z) => ground.waterAt(x, z);
  const spots = [], seen = new Set();
  for (const a of fishAngles(facing, lake.r)) {
    const hit = rayShore(lake, a, wet);
    if (!hit) continue;
    const cell = [Math.floor(hit.land[0]), Math.floor(hit.land[1])], key = cell.join(",");
    if (seen.has(key) || wet(cell[0], cell[1]) || ground.heightAt(cell[0], cell[1]) > level + MAX_BANK) continue;
    seen.add(key);
    const stand = [cell[0] + 0.5, cell[1] + 0.5], toward = Math.atan2(lake.z - stand[1], lake.x - stand[0]); // the water lies toward the lake's middle
    const target = [stand[0] + Math.cos(toward) * CAST_REACH, stand[1] + Math.sin(toward) * CAST_REACH];
    if (!wet(Math.floor(target[0]), Math.floor(target[1]))) continue; // a bend of the shore: the cast would land on dry ground
    spots.push({stand, target});
  }
  if (!spots.length) return null;
  const first = rayShore(lake, facing, wet);
  if (!first && lake.level !== undefined) return null; // the ray toward the town missed the water of a natural shore: the caller tries another shore
  const inward = [Math.cos(facing), Math.sin(facing)]; // `inward` points from the lake toward the town
  const patchAt = (back, side = 0) => { // the patch's corner cell, `back` blocks inland of the shore and `side` blocks along it, and its cells
    const corner = [first.land[0] + inward[0] * back - inward[1] * side, first.land[1] + inward[1] * back + inward[0] * side].map(Math.floor), cells = [];
    for (let dz = 0; dz < BAIT_SIZE; dz++) for (let dx = 0; dx < BAIT_SIZE; dx++) cells.push([corner[0] + dx, corner[1] + dz]);
    return {centre: corner, cells};
  };
  const lanes = new Set((town.lanes ?? []).flatMap(l => laneCells(l, l.from, l.to).map(([x, z]) => x + "," + z))), onLot = (x, z) => (town.lots ?? []).some(l => x >= l.x0 - 1 && x <= l.x1 + 1 && z >= l.z0 - 1 && z <= l.z1 + 1); // the town's footpaths and the lots with their margins: bait is not dug in them
  const flatDry = ({cells}) => cells.every(([x, z]) => !wet(x, z) && !lanes.has(x + "," + z) && !onLot(x, z) && Math.abs(ground.heightAt(x, z) - level) <= flatness);
  let patch = patchAt(BAIT_INLAND);
  const sideways = [0, ...Array.from({length: BAIT_SEARCH}, (_, i) => [i + 1, -(i + 1)]).flat()]; // along the shore: 0, 1, -1, 2, -2 ...
  for (const side of sideways) for (let back = BAIT_INLAND; !flatDry(patch) && back <= BAIT_INLAND + BAIT_SEARCH; back++) patch = patchAt(back, side); // a curved or hilly shore, or houses on it: move the patch inland, then along the shore, until it is flat, dry and clear
  if (!flatDry(patch) && lake.level !== undefined) return null; // natural ground may have no level plot at this shore: the caller tries another shore
  if (!flatDry(patch)) throw new Error(`fishSite: no flat dry bait patch within ${BAIT_SEARCH} blocks inland or along the shore of town ${town.id}'s shore`);
  const {centre, cells} = patch;
  // diggers stand on the patch's ring and face its middle cell
  const mid = [centre[0] + (BAIT_SIZE >> 1) + 0.5, centre[1] + (BAIT_SIZE >> 1) + 0.5], ring = [];
  for (let dz = -1; dz <= BAIT_SIZE; dz++) for (let dx = -1; dx <= BAIT_SIZE; dx++) if (dx < 0 || dz < 0 || dx >= BAIT_SIZE || dz >= BAIT_SIZE) {
    const stand = [centre[0] + dx + 0.5, centre[1] + dz + 0.5];
    if (!wet(Math.floor(stand[0]), Math.floor(stand[1])) && Math.abs(dx - (BAIT_SIZE >> 1)) + Math.abs(dz - (BAIT_SIZE >> 1)) <= BAIT_SIZE) ring.push({stand, target: mid});
  }
  const jetty = [];
  for (let i = 0; i < JETTY_LENGTH; i++) jetty.push([Math.floor(first.land[0] - inward[0] * (i + 0.5)), Math.floor(first.land[1] - inward[1] * (i + 0.5))]);
  return {lake, spots, bait: {cells, stands: ring}, jetty, facing};
}
