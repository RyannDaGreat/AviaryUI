/**
 * Tile art of the beanstalk, the cloud block and the harp (16 x 16 each): the stem (ribbed green bark), the vine and leaf (cutouts), the
 * sprout and the shoot (cutouts, like the crops of gaps/larder/tiles.js), a fluffy cloud, and the harp's gold and strings. `giantTileRecipes()` plugs
 * into textures/recipes.js; `GIANT_CUTOUT` joins the cutout set in textures.js (every pixel of those is alpha 0 or 255).
 */
import {N, noise, tones} from "../textures/core.js";

/** Cutout tiles. */
export const GIANT_CUTOUT = new Set(["bean_vine", "bean_leaf", "bean_sprout", "bean_shoot"]);

/** Base colours: stem, vine and leaf greens, a pale new-growth green, cloud white and its shadow, gold, string. */
const STEM = [86, 132, 58], VINE = [72, 150, 66], LEAF = [64, 142, 60], SHOOT = [140, 198, 90], CLOUD = [244, 247, 252], GOLD = [222, 176, 62], STRING = [244, 236, 214];
/** Tone ramp shared by the painters: darkest, shadow, base, light. */
const FOUR = [-0.5, -0.22, 0, 0.26];
/** Columns of the stem's ribs (a rib every this many pixels), and the rows of a leaf's side veins. */
const RIB = 4, VEIN_ROWS = [3, 7, 11];
/** Share of a cloud tile's pixels that are the shaded tone and the bright tone. */
const CLOUD_SHADE = 0.25, CLOUD_BRIGHT = 0.15;

/** Command. Stem side: vertical ribs of green bark with a darker groove between them and a few knots. */
function stemSide(t, c, r) {
  const sh = tones(STEM, FOUR), g = noise(r, 8);
  t.each((x, y) => sh[x % RIB === 0 ? 0 : x % RIB === 1 ? 3 : g[y * N + x] > 0.8 ? 1 : 2]);
}

/** Command. Stem top: pale rings round a dark pith. */
function stemTop(t) {
  const sh = tones(STEM, FOUR);
  t.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return sh[d < 2 ? 0 : d % 4 < 1.2 ? 1 : d % 4 < 2.6 ? 3 : 2]; });
}

/** Command. Vine: a wavy stem the full height with a leaf pair every few rows (the tile is a cross: both faces show it). */
function vine(t, c, r) {
  const sh = tones(VINE, FOUR);
  for (let y = 0; y < N; y++) {
    const x = 7 + Math.round(Math.sin(y * 0.9)), side = y % 5 < 2 ? 1 : -1;
    t.set(x, y, sh[2]); t.set(x + 1, y, sh[1]);
    if (y % 5 === 2) { t.set(x + side, y, sh[3]); t.set(x + 2 * side, y, sh[3]); t.set(x + 2 * side, y - 1, sh[2]); t.set(x + 3 * side, y - 1, sh[3]); }
  }
}

/** Command. Leaf: a big leaf over the whole tile with a midrib, side veins and a ragged edge (the cutout keeps its edge clear in places). */
function leaf(t, c, r) {
  const sh = tones(LEAF, FOUR), g = noise(r, 8);
  t.each((x, y) => {
    const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
    if (edge === 0 && g[y * N + x] > 0.45) return null;
    const vein = Math.abs(x - 7.5) < 1 || VEIN_ROWS.some(v => Math.abs(y - v - Math.abs(x - 7.5) * 0.5) < 0.7);
    return vein ? sh[3] : edge === 0 ? sh[0] : g[y * N + x] > 0.7 ? sh[1] : sh[2];
  });
}

/** Command. Sprout: a pale curled shoot with two seed leaves, rising from the bottom row. */
function sprout(t) {
  const sh = tones(SHOOT, FOUR);
  for (let k = 0; k < 6; k++) { t.set(8, N - 1 - k, sh[2]); t.set(7, N - 1 - k, sh[1]); }
  t.set(9, N - 7, sh[3]); t.set(10, N - 8, sh[3]);
  [[4, 9], [5, 8], [3, 9], [11, 8], [12, 7], [13, 8]].forEach(([x, y]) => t.set(x, y + 2, sh[3]));
  t.set(5, N - 6, sh[2]); t.set(11, N - 7, sh[2]);
}

/** Command. Shoot: a taller stem with a tight bud of leaves at the top. */
function shoot(t) {
  const sh = tones(SHOOT, FOUR);
  for (let k = 0; k < 11; k++) { t.set(8, N - 1 - k, sh[2]); t.set(7, N - 1 - k, sh[1]); }
  t.ellipse(7.5, 4, 3.4, 3, (nd, dx, dy) => (nd > 0.7 && dy > 0 ? sh[1] : dx + dy < -1 ? sh[3] : sh[2]));
  t.set(7, 4, sh[0]);
}

/** Command. Cloud: soft white with blue grey shade and bright puffs, in lumps (so the block reads as a cloud and not as snow). */
function cloud(t, c, r) {
  const sh = tones(CLOUD, [-0.38, -0.12, 0, 0.18]), g = noise(r, 4), f = noise(r, 8);
  const order = Array.from(g).map((v, i) => [v + f[i] * 0.3, i]).sort((a, b) => a[0] - b[0]), lv = new Uint8Array(N * N);
  order.forEach(([, i], k) => { lv[i] = k < order.length * CLOUD_SHADE ? 1 : k > order.length * (1 - CLOUD_BRIGHT) ? 3 : 2; });
  t.each((x, y) => sh[lv[y * N + x]]);
}

/** Command. Harp gold: a warm metal with fine grain and light edges. */
function harpGold(t, c, r) {
  const sh = tones(GOLD, FOUR), g = noise(r, 8);
  t.each((x, y) => sh[x === 0 || y === 0 ? 3 : g[y * N + x] > 0.75 ? 3 : g[y * N + x] < 0.2 ? 1 : 2]);
}

/** Command. Harp string: pale thread. */
function harpString(t) {
  const sh = tones(STRING, FOUR);
  t.each((x, y) => sh[x % 2 || y % 3 ? 2 : 3]);
}

/** Query. Tile name to painter for the giants' tiles. */
export function giantTileRecipes() {
  return {bean_stem_side: stemSide, bean_stem_top: stemTop, bean_vine: vine, bean_leaf: leaf, bean_sprout: sprout, bean_shoot: shoot, cloud_block: cloud, harp_gold: harpGold, harp_string: harpString};
}
