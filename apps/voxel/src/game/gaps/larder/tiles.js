/**
 * Tile art of the larder (16 x 16 each): three growth stages of the carrot and the potato plant (cutouts), wet furrowed soil, and the cake
 * (frosted top, layered side, the cut face a bite leaves, the base). `larderTileRecipes()` plugs into textures/recipes.js; `LARDER_CUTOUT` joins
 * the cutout set in textures.js (every pixel of those is alpha 0 or 255). Colour rule: one hue family per thing, no pure black or white.
 * The plant tiles are drawn from the bottom row up (a plant of height h in 16ths fills the bottom h rows), like the wheat of produce/tiles.js.
 */
import {N, noise, ri, tones} from "../../textures/core.js";

/** Cutout plant tiles. */
export const LARDER_CUTOUT = new Set(["carrot_sprout", "carrot_young", "carrot_ripe", "potato_sprout", "potato_young", "potato_ripe"]);

/** Base colours. */
const CARROT_LEAF = [96, 158, 66], CARROT = [228, 128, 40], POTATO_LEAF = [70, 124, 58], POTATO = [190, 146, 88], POTATO_FLOWER = [236, 230, 246];
const SOIL_WET = [60, 44, 32], PUDDLE = [84, 88, 96];
const ICING = [246, 236, 214], SPONGE = [226, 178, 98], SPONGE_CUT = [240, 205, 135], JAM = [196, 52, 66], CRUST = [178, 124, 64], BERRY = [200, 40, 56];

/** Tone ramp shared by the painters: darkest, shadow, base, light. */
const FOUR = [-0.5, -0.22, 0, 0.26];
/** Rows of a cake side pattern; the tile repeats it, so the side reads right whichever way the face is cut from the tile. */
const SIDE_ROWS = 8;
/** Cake layers by row of the side pattern, top to bottom: icing, icing, sponge, sponge, jam, sponge, sponge, base crust. */
const SIDE_LAYERS = ["icing", "icing", "sponge", "sponge", "jam", "sponge", "sponge", "crust"];
/** Columns where the icing drips one row lower (a scalloped edge), and where wet soil shows a puddle sheen (x, y). */
const DRIPS = [1, 2, 5, 6, 7, 10, 13, 14], SHEEN = [[3, 1], [9, 6], [12, 10], [5, 13]];
/** Berries on the cake top: a ring round the middle (x, y). */
const BERRIES = [[8, 3], [11, 4], [12, 8], [11, 12], [8, 13], [5, 12], [3, 8], [4, 4]];

/** Command. A stem from the bottom row up `h` px at column x with a leaflet every other row on alternating sides, and a bright tip. */
function frond(t, x, h, sh) {
  for (let k = 0; k < h; k++) {
    const y = N - 1 - k;
    t.set(x, y, k % 3 ? sh[2] : sh[1]);
    if (k >= 2 && k % 2 === 0) t.set(x + (k % 4 === 0 ? 1 : -1), y, sh[3]);
  }
  t.set(x, N - h, sh[3]);
}

/** Command. A round clump of leaf: lit from the upper left, shaded below, with a darker vein down the middle. */
function leafBlob(t, cx, cy, rx, ry, sh) {
  t.ellipse(cx, cy, rx, ry, (nd, dx, dy) => nd > 0.75 && dy > 0 ? sh[0] : Math.abs(dx) < 0.5 && dy > -1 ? sh[1] : dx + dy < -1 ? sh[3] : sh[2]);
}

/** Command. Carrot sprout: three short feathery fronds. */
function carrotSprout(t) {
  const sh = tones(CARROT_LEAF, FOUR);
  [[4, 3], [8, 5], [11, 4]].forEach(([x, h]) => frond(t, x, h, sh));
}

/** Command. Young carrot: five taller fronds, bushier in the middle. */
function carrotYoung(t) {
  const sh = tones(CARROT_LEAF, FOUR);
  [[2, 5], [5, 8], [8, 9], [11, 7], [13, 5]].forEach(([x, h]) => frond(t, x, h, sh));
}

/** Command. Ripe carrot: tall feathery fronds, and the orange shoulders of three roots pushing out of the soil. */
function carrotRipe(t) {
  const sh = tones(CARROT_LEAF, FOUR), root = tones(CARROT, FOUR);
  [[2, 8], [5, 12], [8, 10], [11, 12], [13, 9]].forEach(([x, h]) => frond(t, x, h, sh));
  for (const x of [4, 8, 12]) {
    t.set(x - 1, N - 1, root[2]); t.set(x, N - 1, root[3]); t.set(x + 1, N - 1, root[1]);
    t.set(x, N - 2, root[2]); t.set(x - 1, N - 2, root[3]); t.set(x + 1, N - 2, root[1]);
  }
}

/** Command. Potato sprout: two small dark clusters of leaf. */
function potatoSprout(t) {
  const sh = tones(POTATO_LEAF, FOUR);
  leafBlob(t, 5, 13, 2.6, 2.2, sh); leafBlob(t, 10.5, 12.5, 3, 2.6, sh);
}

/** Command. Young potato: a bushy clump of three leaf masses. */
function potatoYoung(t) {
  const sh = tones(POTATO_LEAF, FOUR);
  leafBlob(t, 4.5, 12, 3.2, 3, sh); leafBlob(t, 11, 11.5, 3.6, 3.4, sh); leafBlob(t, 8, 9.5, 3.4, 3.4, sh);
}

/** Command. Ripe potato: a tall dark bush with a few small lilac flowers, and the tan backs of two potatoes showing at its foot. */
function potatoRipe(t) {
  const sh = tones(POTATO_LEAF, FOUR), tuber = tones(POTATO, FOUR), flower = tones(POTATO_FLOWER, FOUR);
  leafBlob(t, 4, 11.5, 3.4, 3.4, sh); leafBlob(t, 12, 11, 3.6, 3.6, sh); leafBlob(t, 8, 8.5, 4, 4.4, sh); leafBlob(t, 8, 12.5, 4.4, 2.4, sh);
  for (const [x, y] of [[6, 5], [10, 7], [3, 9], [13, 9]]) { t.set(x, y, flower[3]); t.set(x + 1, y, flower[2]); }
  for (const x of [2, 11]) { t.set(x, N - 1, tuber[2]); t.set(x + 1, N - 1, tuber[3]); t.set(x + 2, N - 1, tuber[2]); t.set(x + 3, N - 1, tuber[1]); t.set(x + 1, N - 2, tuber[3]); t.set(x + 2, N - 2, tuber[2]); }
}

/** Command. Wet furrowed soil: the rows of the dry soil, darker, with a sheen of water in a few troughs. */
function tilledWetTop(t, c, r) {
  const sh = tones(SOIL_WET, FOUR), g = noise(r, 8), ROWS = 4;
  void c;
  t.each((x, y) => {
    const tone = [0, 1, 3, 2][y % ROWS];
    return sh[g[y * N + x] > 0.9 ? Math.min(3, tone + 1) : g[y * N + x] < 0.08 ? Math.max(0, tone - 1) : tone];
  });
  for (const [x, y] of SHEEN) t.set(x, y, PUDDLE);
}

/** Command. Cake top: pale icing with a soft grain, and a ring of berries round the middle. */
function cakeTop(t, c, r) {
  const sh = tones(ICING, FOUR), berry = tones(BERRY, FOUR), g = noise(r, 8);
  void c;
  t.each((x, y) => sh[g[y * N + x] > 0.82 ? 3 : g[y * N + x] < 0.18 ? 1 : 2]);
  for (const [x, y] of BERRIES) { t.set(x, y, berry[2]); t.set(x + 1, y, berry[1]); t.set(x, y - 1, berry[3]); t.set(x + 1, y - 1, berry[2]); }
}

/** Shade ramps of the cake, made once. */
const CAKE_TONES = {icing: tones(ICING, FOUR), sponge: tones(SPONGE, FOUR), crumb: tones(SPONGE_CUT, FOUR), jam: tones(JAM, FOUR), crust: tones(CRUST, FOUR)};

/**
 * Query. The colour of one pixel of a cake side (`cut` false) or of the face a bite leaves (`cut` true: lighter sponge, no crust, no drips).
 * The row picks the layer; `crumb` lights a crumb of sponge.
 */
function cakeLayerAt(x, row, crumb, cut) {
  const layer = SIDE_LAYERS[row], T = CAKE_TONES, sponge = cut ? T.crumb : T.sponge;
  if (layer === "icing") return T.icing[row === 0 ? 3 : 2];
  if (layer === "jam") return T.jam[x % 3 === 0 ? 3 : 2];
  if (layer === "crust" && !cut) return T.crust[2];
  if (row === 2 && !cut && DRIPS.includes(x)) return T.icing[1];
  return sponge[crumb ? 3 : row >= 6 ? 1 : 2];
}

/** Command. Cake side: a thin crust edge round layers of icing, sponge and jam, the icing dripping over the top sponge. */
function cakeSide(t, c, r) {
  const g = noise(r, 8);
  void c;
  t.each((x, y) => cakeLayerAt(x, y % SIDE_ROWS, g[y * N + x] > 0.85, false));
}

/** Command. The face a bite leaves: the same layers, but lighter sponge with crumbs and no crust and no drips. */
function cakeCut(t, c, r) {
  const g = noise(r, 8);
  void c;
  t.each((x, y) => cakeLayerAt(x, y % SIDE_ROWS, g[y * N + x] > 0.7, true));
}

/** Command. Cake base: baked golden brown with a few darker flecks. */
function cakeBottom(t, c, r) {
  const sh = tones(CRUST, FOUR), g = noise(r, 8);
  void c;
  t.each((x, y) => sh[ri(r, 6) === 0 ? 1 : g[y * N + x] > 0.8 ? 3 : 2]);
}

/** Query. Tile name to painter for the larder tiles. */
export function larderTileRecipes() {
  return {
    carrot_sprout: carrotSprout, carrot_young: carrotYoung, carrot_ripe: carrotRipe,
    potato_sprout: potatoSprout, potato_young: potatoYoung, potato_ripe: potatoRipe,
    tilled_wet_top: tilledWetTop, cake_top: cakeTop, cake_side: cakeSide, cake_cut: cakeCut, cake_bottom: cakeBottom,
  };
}
