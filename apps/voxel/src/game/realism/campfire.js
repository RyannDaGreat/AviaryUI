/**
 * Campfire model, from the realism review: a ring of stones, two crossed logs, a stepped flame. It replaces the flat 6/16 slab the campfire used to be.
 * Boxes are in 16ths; the 7th element is the tile name of each face (+x -x +y -y +z -z), turned into tile layers by `campfireBoxes`.
 */
import {N, tones, noise} from "../textures/core.js";

/** Tile name of the flame side, flame top and ash bed. */
export const FIRE_TILES = {side: "fire_side", top: "fire_top", ash: "campfire_ash"};

/** Flame colours from the foot of the flame to its tip: ember red, orange, amber, pale yellow. */
const FLAME_RAMP = [[214, 84, 36], [240, 140, 44], [255, 196, 70], [255, 232, 150]];
/** First tile row of each flame colour (rows count from the top; the flame boxes sit at y 8..13, which is rows 2..7). */
const FLAME_ROW_FROM = [6, 5, 3, 0];
/** Ash bed colours and the ember fleck. */
const ASH = [88, 84, 86], EMBER = [226, 96, 40];

/**
 * Pure function. The boxes of the campfire with tile names.
 *
 * @example campfireBoxes().length // 15
 * @example campfireBoxes()[0].slice(0, 6) // [1, 0, 1, 15, 1, 15]
 */
export function campfireBoxes() {
  const stone = Array(6).fill("rubble"), ash = [FIRE_TILES.ash, FIRE_TILES.ash, FIRE_TILES.ash, FIRE_TILES.ash, FIRE_TILES.ash, FIRE_TILES.ash];
  const flame = [FIRE_TILES.side, FIRE_TILES.side, FIRE_TILES.top, FIRE_TILES.side, FIRE_TILES.side, FIRE_TILES.side];
  const logX = ["oak_log_top", "oak_log_top", "oak_log_side_h", "oak_log_side_h", "oak_log_side_h", "oak_log_side_h"];
  const logZ = ["oak_log_side_h", "oak_log_side_h", "oak_log_side", "oak_log_side", "oak_log_top", "oak_log_top"];
  const ring = [[1, 0, 1, 5, 3, 5], [11, 0, 1, 15, 3, 5], [1, 0, 11, 5, 3, 15], [11, 0, 11, 15, 3, 15],
    [6, 0, 1, 10, 2, 3], [6, 0, 13, 10, 2, 15], [1, 0, 6, 3, 2, 10], [13, 0, 6, 15, 2, 10]];
  return [
    [1, 0, 1, 15, 1, 15, ash], ...ring.map(b => [...b, stone]),
    [2, 1, 5, 14, 4, 8, logX], [5, 4, 2, 8, 7, 14, logZ],
    [6, 7, 6, 10, 10, 10, flame], [7, 10, 7, 9, 12, 9, flame], [4, 7, 7, 6, 9, 9, flame],
  ];
}

/** Command. Flame side: a gradient from ember red at the foot to pale yellow at the tip, in hard steps. */
export function fireSide(t) {
  t.each((x, y) => FLAME_RAMP[FLAME_ROW_FROM.findIndex(from => y >= from)]);
}

/** Command. Flame top: the hot centre colour. */
export function fireTop(t) { t.fill(FLAME_RAMP[3]); }

/** Command. Ash bed: grey ash with a few red embers. */
export function campfireAsh(t, c, r) {
  const sh = tones(ASH, [-0.3, 0, 0.3]), g = noise(r, 8);
  void c;
  t.each((x, y) => (g[y * N + x] > 0.93 ? EMBER : sh[g[y * N + x] > 0.7 ? 2 : g[y * N + x] < 0.2 ? 0 : 1]));
}
