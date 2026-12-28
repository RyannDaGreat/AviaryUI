/**
 * The Tank Arena's ground (B11, agents/plans/voxel3.md): a grassy valley between two mountains, out in the home world between ring 1 and
 * ring 2 of the universe atlas (universe/regions.js). It is a fixed site (a forced structure request in the atlas row), so the world
 * generator shapes it in every world of the universe seed and nothing of it is saved until a shell digs into it.
 *
 * Local frame: u runs east, v runs south, heights are blocks above the valley floor ARENA.floor. The field is an ellipse (half axes
 * fieldU along u, fieldV along v) of rolling ground with a low mound in the middle; a rim rises round it; the two mountains stand at
 * u = -mountU and u = +mountU, so their inner slopes close the valley at both ends. Past the rim the ground blends back to the natural land.
 * Pure module (no three.js): the world workers import it through structures/kinds.js.
 */
import {ID} from "../blocks.js";
import {hash3} from "../noise.js";
import {Y_MAX} from "../structures/kit.js";
import {ARENA} from "./place.js";

export {ARENA};
export {SPOTS, startSpots, maxTanks, insideArena} from "./place.js";

/** Blocks above the new ground that are cleared to air (trees, bushes, the old hill tops). */
const CLEAR_ABOVE = 16;
/** Depth of the dirt layer under the top block (then stone). */
const DIRT_DEPTH = 3;
/** Hash salts: sand patches, mountain roughness, stone outcrops on the slopes. */
const SALT_SAND = 8801, SALT_ROUGH = 8802, SALT_ROCK = 8803;

/**
 * Pure function. Hermite smooth step of t clamped to 0..1.
 * @example smooth(0.5) // 0.5
 * @example smooth(2) // 1
 */
export const smooth = t => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

/**
 * Pure function. Rolling ground of the field (blocks above the floor): two crossing swells and a low mound in the middle, so a shell aimed
 * straight at a tank across the field often meets a rise on the way.
 *
 * @example fieldHeight(0, 0) > 5 // true  (the middle mound)
 * @example Math.abs(fieldHeight(40, 20)) < 4 // true
 */
export function fieldHeight(u, v) {
  const swell = 1.8 * Math.sin(u * 0.13 + 1.1) * Math.cos(v * 0.17) + 1.3 * Math.sin(u * 0.07 - v * 0.11);
  const mound = 7 * Math.exp(-(u * u / 140 + v * v / 260));
  return swell + mound;
}

/**
 * Pure function. Height of a mountain (blocks above the floor) at distance d from its middle, with a hashed roughness of up to 3 blocks,
 * 0 at and past its foot.
 *
 * @param {number} d - flat distance from the mountain's middle
 * @param {number} rough - 0..1 hash at the cell
 * @example mountainHeight(0, 0) // 42
 * @example mountainHeight(31, 0.5) // 0
 */
export function mountainHeight(d, rough) {
  if (d >= ARENA.mountR) return 0;
  const t = 1 - d / ARENA.mountR;
  return Math.round(ARENA.peak * Math.pow(t, 1.15) + (rough - 0.5) * 6 * Math.min(1, t * 3));
}

/**
 * Pure function. The arena's shape at a local cell: the target height above the floor and the share (0..1) by which the natural ground
 * takes over (1 = untouched), or null outside the arena's influence.
 *
 * @param {number} u @param {number} v - local cell
 * @param {number} rough - 0..1 hash at the cell (mountain roughness)
 * @returns {{h: number, keep: number, mountain: boolean}|null}
 *
 * @example arenaShape(0, 0, 0.5).keep // 0
 * @example arenaShape(0, 80, 0.5) // null
 * @example arenaShape(-70, 0, 0.5).mountain // true
 */
export function arenaShape(u, v, rough) {
  const {fieldU, fieldV, rim, rimWidth, blend, mountU} = ARENA;
  const e = Math.hypot(u / fieldU, v / fieldV), r = Math.hypot(u, v);
  const out = e <= 1 ? 0 : r * (1 - 1 / e); // blocks outside the field's edge, along the ray from the middle
  let h = null, keep = 1;
  if (e <= 1) { h = fieldHeight(u, v) * (1 - smooth((e - 0.8) / 0.2)) + rim * 0.25 * smooth((e - 0.8) / 0.2); keep = 0; }
  else if (out <= rimWidth) { h = rim * (0.25 + 0.75 * smooth(out / rimWidth)); keep = 0; }
  else if (out <= rimWidth + blend) { h = rim; keep = smooth((out - rimWidth) / blend); }
  const m = mountainHeight(Math.hypot(Math.abs(u) - mountU, v), rough);
  if (m > 0 && (h === null || m > h * (1 - keep))) return {h: m, keep: 0, mountain: true};
  return h === null ? null : {h, keep, mountain: false};
}

/**
 * Pure function. The top block of a cell of the arena from its height above the floor and its kind.
 *
 * @example topBlock(40, true, 0.1) === ID.snow // true
 * @example topBlock(2, false, 0.99) === ID.sand // true
 */
export function topBlock(h, mountain, patch) {
  if (h >= ARENA.snow) return ID.snow;
  if (mountain && h > 14 && patch < 0.55) return ID.stone;
  if (!mountain && patch > 0.93) return ID.sand;
  return ID.grass;
}

/** Pure function. A 0..1 hash of a world cell and a salt. @example hashUnit(1, 2, 3, 4) >= 0 // true */
const hashUnit = (seed, x, z, salt) => (hash3(seed, x, z, salt) % 10007) / 10007;

/**
 * Query. The arena's forced plan for a request {kind: "tank_arena", x, z}: one part that reshapes every column it touches (the generator
 * clips the drawing to each column).
 *
 * @param {object} gen - terrain generator (seed)
 * @param {{x: number, z: number}} req
 * @returns {{rect: number[], parts: object[]}}
 */
export function forcedArena(gen, req) {
  const {floor, reach} = ARENA, rect = [req.x - reach, req.z - reach, req.x + reach, req.z + reach];
  const draw = b => {
    for (let z = Math.max(b.z0, rect[1]); z <= Math.min(b.z1, rect[3]); z++) for (let x = Math.max(b.x0, rect[0]); x <= Math.min(b.x1, rect[2]); x++) {
      const s = arenaShape(x - req.x, z - req.z, hashUnit(gen.seed, x, z, SALT_ROUGH));
      if (!s) continue;
      const g = b.groundAt(x, z), t = Math.min(Y_MAX - 1, Math.round(floor + s.h + (g - floor - s.h) * s.keep));
      const top = topBlock(t - floor, s.mountain, hashUnit(gen.seed, x >> 2, z >> 2, s.mountain ? SALT_ROCK : SALT_SAND));
      const lo = Math.min(g, t - DIRT_DEPTH - 1);
      for (let y = lo; y < t; y++) b.set(x, y, z, y >= t - DIRT_DEPTH && top !== ID.stone ? ID.dirt : ID.stone);
      b.set(x, t, z, top);
      b.fill(x, t + 1, z, x, Math.max(g, t) + CLEAR_ABOVE, z, 0, id => id !== 0);
      b.setGround(x, z, t);
    }
  };
  return {rect, parts: [{rect, draw}]};
}
