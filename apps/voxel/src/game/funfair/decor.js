/**
 * Decor along the main walk of a funfair: a small thing every DECOR_GAP blocks, alternating sides (balloons, gravestones, palms, banners, antennas, scarecrows, stilt walkers).
 * Each is a few blocks on the verge of the walk, outside the lamp posts and clear of the walks and spurs. Every theme has two or three, used in turn, so it is
 * a detail to find and never wallpaper.
 */
import {ID} from "../blocks.js";
import {HALF, MAIN, HUB, bays, walksOf} from "./layout.js";
import {plasterOf} from "./rides.js";

/** Blocks between two decor spots along the walk, how far from the walk's middle they stand (past the lamp posts), and where along the walk the first one is. */
const DECOR_GAP = 11, DECOR_X = 4, DECOR_START = HALF - 13;
/** In a hub the main walk ends at the ring: decor stands only on the stretch south of the corner bays' first row. */
const HUB_DECOR_FROM = HUB.ringOut + 4;

/** Each builder draws one decor piece at park cell (x, z); `side` is -1 or 1 (the way it leans away from the walk) and `c` the theme's colours. */
const PIECES = {
  balloon(f, x, z, side, c) {
    f.fill(x, 1, z, x, 3, z, ID.fence);
    for (const [dx, dy, key] of [[0, 4, c.main], [side, 4, c.accent], [0, 5, c.trim], [side, 5, c.main], [side, 6, c.accent]]) f.set(x + dx, dy, z, plasterOf(key));
  },
  gravestone(f, x, z) {
    f.fill(x, 1, z, x, 2, z, ID.stone_brick); f.set(x, 3, z, ID.stone_brick_slab); f.set(x, 1, z + 1, ID.moss_patch);
  },
  deadtree(f, x, z, side) {
    f.fill(x, 1, z, x, 5, z, ID.snag_log); f.fill(x + side, 4, z, x + side, 5, z, ID.snag_log); f.set(x + 2 * side, 5, z, ID.snag_log); f.set(x - side, 3, z, ID.snag_log); f.set(x, 1, z - 1, ID.pumpkin);
  },
  palm(f, x, z, side) {
    f.fill(x, 1, z, x, 5, z, ID.palm_log); f.set(x + side, 5, z, ID.palm_log);
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) f.set(x + side + dx, 6, z + dz, ID.palm_leaves);
    f.set(x + side, 5, z + 1, ID.fruit_coconut); f.set(x + side, 5, z - 1, ID.fruit_coconut);
  },
  buoy(f, x, z, side, c) {
    f.fill(x, 1, z, x, 2, z, plasterOf(c.trim)); f.fill(x, 3, z, x, 3, z, plasterOf(c.accent)); f.set(x, 4, z, plasterOf(c.trim)); f.set(x, 5, z, ID.fairy_blue);
  },
  banner(f, x, z, side, c) {
    f.fill(x, 1, z, x, 7, z, ID.fence);
    f.fill(x + side, 3, z, x + side, 6, z, plasterOf(c.accent)); f.set(x + side, 2, z, plasterOf(c.trim)); f.set(x, 8, z, ID.lantern);
  },
  antenna(f, x, z, side) {
    f.fill(x, 1, z, x, 6, z, ID.iron_plate); f.fill(x - 1, 7, z, x + 1, 7, z, ID.plaster_white); f.set(x, 8, z, ID.glass_blue); f.set(x, 9, z, ID.moonlamp);
    f.set(x + side, 1, z, ID.plaster_gray);
  },
  scarecrow(f, x, z, side) {
    f.fill(x, 1, z, x, 3, z, ID.fence); f.fill(x - 1, 3, z, x + 1, 3, z, ID.fence); f.set(x, 4, z, ID.pumpkin); f.set(x, 5, z, ID.plaster_black_slab);
    f.fill(x - 1, 4, z, x - 1, 4, z, ID.hay_bale); f.set(x, 1, z + side, ID.hay_bale);
  },
  haystack(f, x, z, side) {
    f.fill(x, 1, z, x + side, 1, z, ID.hay_bale); f.set(x, 2, z, ID.hay_bale); f.set(x - side, 1, z, ID.barrel);
  },
  stilts(f, x, z, side, c) {
    for (const dx of [0, 1]) f.fill(x + dx * side, 1, z, x + dx * side, 5, z, ID.fence);
    for (let y = 6; y <= 8; y++) f.fill(x, y, z, x + side, y, z, plasterOf(y === 7 ? c.trim : c.main));
    f.set(x, 9, z, ID.plaster_pink); f.set(x, 10, z, plasterOf(c.accent)); f.set(x - side, 8, z, ID.fence); f.set(x + 2 * side, 8, z, ID.fence);
  },
};

/** Which pieces each theme uses (layout.js THEMES `decor`). */
const SETS = {
  balloons: ["balloon", "haystack"], graves: ["gravestone", "deadtree", "gravestone"], palms: ["palm", "buoy", "palm"], banners: ["banner", "haystack"],
  antennas: ["antenna", "antenna"], scarecrows: ["scarecrow", "haystack", "scarecrow"], stilts: ["stilts", "balloon"],
};

/**
 * Command. Draws the decor of a theme into a park frame: along the main walk from the gate, alternating sides, where there is no walk or spur.
 *
 * @param {object} f - park frame @param {object} look - the theme @param {string} layout
 * @param {number} seed - varies which side starts
 */
export function drawDecor(f, look, layout, seed) {
  const set = SETS[look.decor];
  if (!set) throw new Error(`funfair: no decor set "${look.decor}"`);
  const paved = [...walksOf(layout), ...bays(layout).flatMap(b => b.spur ? [b.spur] : [])];
  const blocked = (x, z) => paved.some(([x0, z0, x1, z1]) => x >= x0 - 1 && x <= x1 + 1 && z >= z0 - 1 && z <= z1 + 1);
  let k = 0;
  for (let z = DECOR_START; z >= -HALF + 4; z -= DECOR_GAP, k++) {
    const side = (k + (seed & 1)) & 1 ? 1 : -1, x = side * DECOR_X;
    if (layout === "hub" && z < HUB_DECOR_FROM) break; // north of that the ring and the centre stand beside the walk
    if (blocked(x, z) || Math.abs(x) <= MAIN.half) continue;
    PIECES[set[k % set.length]](f, x, z, side, look.colours);
  }
}
