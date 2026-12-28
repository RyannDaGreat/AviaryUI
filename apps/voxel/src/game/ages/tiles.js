/**
 * Tile art of the Age blocks: 16 x 16 painters in the style of textures/ (calm base, a few darker and lighter clumps, one bold
 * detail per tile). `ageTileRecipes()` plugs into textures/recipes.js. Painters receive (tile, baseColour, rng, name).
 */
import {AGES, HOME} from "./catalog.js";
import {hex, mix, lighten, darken, shade} from "../textures/color.js";
import {placeTileRecipes} from "./tilesPlaces.js";

const LAST = 15;

/** Command. Fills a tile with a base colour plus soft clumps (rng) of a darker and a lighter shade. */
function ground(t, r, c, amp = 0.3) {
  const dark = shade(c, -amp), light = shade(c, amp * 0.8);
  t.each(() => { const v = r(); return v < 0.14 ? dark : v > 0.88 ? light : c; });
}

/** Command. One pixel border (light on top and left, dark on bottom and right). */
function bevel(t, c) {
  for (let i = 0; i <= LAST; i++) { t.set(i, 0, lighten(c, 0.25)); t.set(0, i, lighten(c, 0.2)); t.set(i, LAST, darken(c, 0.3)); t.set(LAST, i, darken(c, 0.25)); }
}

/** Command. A plate of metal with four rivets. */
function plate(t, r, c) {
  ground(t, r, c, 0.2); bevel(t, c);
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) { t.set(x, y, lighten(c, 0.5)); t.set(x + 1, y + 1, darken(c, 0.4)); }
}

/** The red-hot plate of the Forge Gym (buddies/gyms/plateblocks.js): iron heated to orange, with a few white-yellow sparks of heat. */
const HOT_IRON = [224, 84, 30], HEAT_SPECKS = 14, HEAT = [255, 222, 120];
const BRASS = [190, 146, 72], COPPER = [64, 142, 130], IRON = [78, 84, 96], WOOD = [150, 112, 72], MARBLE = [226, 222, 212], GOLD = [216, 170, 66], AMBER = [236, 168, 56];

const TIE = [70, 50, 36], TIE_LIGHT = [112, 82, 56], RAIL = [150, 154, 164], RAIL_LIGHT = [200, 204, 214];
/** Tie spacing, tie width and the rail rows of an Age rail tile (pixels). */
const TIE_STEP = 4, TIE_WIDTH = 2, RAIL_EDGE_A = 3, RAIL_EDGE_B = 11, RAIL_WIDTH = 2;

/**
 * Command. An Age rail tile (a cutout: only the ties and the two rails are solid, the gaps between ties are clear, so the ground shows through).
 * Rails run along x, or along z when `alongZ` (the same picture turned).
 */
function ageRail(t, alongZ) {
  const rect = (along, across, w, h, c) => { const [x, y] = alongZ ? [across, along] : [along, across]; t.rect(x, y, alongZ ? h : w, alongZ ? w : h, c); };
  for (let a = 1; a < 16; a += TIE_STEP) { rect(a, 0, TIE_WIDTH, 16, TIE); rect(a, 0, 1, 16, TIE_LIGHT); }
  for (const edge of [RAIL_EDGE_A, RAIL_EDGE_B]) { rect(0, edge, 16, RAIL_WIDTH, RAIL); rect(0, edge, 16, 1, RAIL_LIGHT); }
}

/** Tile and bar sizes of the iron grating: two bars across each way, so four square holes (a cutout). */
const GRATE_BAR = 2, GRATE_STEP = 8;
/** Command. The iron grating tile: a lattice of dark iron bars, clear in the holes. */
function grate(t, r) {
  const iron = [78, 84, 96], lit = [118, 124, 136];
  for (let i = 0; i < 16; i += GRATE_STEP) { t.rect(i, 0, GRATE_BAR, 16, iron); t.rect(0, i, 16, GRATE_BAR, iron); t.rect(i, 0, 1, 16, lit); t.rect(0, i, 16, 1, lit); }
}

/** Command. A wheel with spokes at (8, 8). */
function wheel(t, c, spokes = 4) {
  const rim = darken(c, 0.35);
  t.ellipse(8, 8, 6.5, 6.5, () => rim);
  t.ellipse(8, 8, 5, 5, () => darken(c, 0.55));
  for (let k = 0; k < spokes; k++) { const a = k * Math.PI * 2 / spokes + 0.4; t.line(8, 8, 8 + Math.cos(a) * 6, 8 + Math.sin(a) * 6, lighten(c, 0.1)); }
  t.ellipse(8, 8, 2, 2, () => lighten(c, 0.3));
}

/** Command. An arrow of `dir` 0 up, 1 right, 2 down, 3 left, centred, in colour c. */
function arrow(t, dir, c) {
  const pts = [[0, -5], [0, -4], [0, -3], [0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [-1, -4], [1, -4], [-2, -3], [2, -3]];
  for (const [x, y] of pts) { const [rx, ry] = [[x, y], [-y, x], [-x, -y], [y, -x]][dir]; t.set(8 + rx, 8 + ry, c); }
}

/** Command. The cover of a book on a wooden desk (the top of a lectern). */
function bookTop(t, r, cover, trim) {
  ground(t, r, WOOD, 0.25);
  t.rect(1, 1, 14, 14, darken(cover, 0.45));
  t.rect(2, 2, 12, 12, cover);
  t.rect(3, 3, 10, 1, trim); t.rect(3, 12, 10, 1, trim); t.rect(3, 3, 1, 10, trim); t.rect(12, 3, 1, 10, trim);
  t.rect(7, 5, 2, 6, trim); t.rect(5, 7, 6, 2, trim);
  t.rect(7, 7, 2, 2, lighten(trim, 0.5));
}

const PLINTH = [214, 208, 192], BRONZE = [138, 102, 58], CLOTH = [122, 44, 58];

const painters = {
  // the stand of a linking book (bookstand.js): pale stone with chiselled joints, bronze bands, a wine cloth with a gold hem, and the aim box (clear but for one texel the box faces never show)
  age_plinth: (t, c, r) => { ground(t, r, PLINTH, 0.1); t.rect(0, 7, 16, 1, darken(PLINTH, 0.25)); t.rect(0, 15, 16, 1, darken(PLINTH, 0.3)); t.rect(7, 0, 1, 8, darken(PLINTH, 0.2)); t.rect(3, 8, 1, 8, darken(PLINTH, 0.2)); t.rect(0, 0, 16, 1, lighten(PLINTH, 0.35)); },
  age_plinth_trim: (t, c, r) => { ground(t, r, BRONZE, 0.18); t.rect(0, 0, 16, 1, lighten(BRONZE, 0.4)); t.rect(0, 15, 16, 1, darken(BRONZE, 0.4)); for (const x of [2, 7, 12]) t.set(x, 7, lighten(BRONZE, 0.5)); },
  age_cloth: (t, c, r) => {
    ground(t, r, CLOTH, 0.14);
    t.rect(2, 2, 12, 1, GOLD); t.rect(2, 13, 12, 1, GOLD); t.rect(2, 2, 1, 12, GOLD); t.rect(13, 2, 1, 12, GOLD);
    t.rect(3, 3, 10, 1, darken(CLOTH, 0.3)); t.rect(3, 12, 10, 1, darken(CLOTH, 0.3));
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) t.set(x, y, lighten(GOLD, 0.5));
  },
  age_clear: t => { t.each(() => [0, 0, 0, 0]); t.set(0, 15, [0, 0, 0, 255]); },
  age_lectern_side: (t, c, r) => { ground(t, r, WOOD, 0.28); t.rect(0, 0, 16, 2, darken(WOOD, 0.35)); t.rect(0, 14, 16, 2, darken(WOOD, 0.4)); t.rect(3, 4, 10, 8, darken(WOOD, 0.2)); t.rect(4, 5, 8, 6, shade(WOOD, 0.1)); },
  age_paper: (t, c, r) => {
    ground(t, r, WOOD, 0.25); t.rect(2, 1, 12, 14, [226, 214, 182]); t.rect(2, 1, 12, 1, [186, 168, 132]);
    for (let y = 3; y < 14; y += 2) t.rect(3, y, 5 + ((y * 7) % 6), 1, [120, 96, 70]);
  },
  age_brass: (t, c, r) => plate(t, r, BRASS),
  age_hull: (t, c, r) => {
    ground(t, r, COPPER, 0.22);
    t.rect(0, 7, 16, 1, darken(COPPER, 0.35)); t.rect(0, 15, 16, 1, darken(COPPER, 0.35)); t.rect(7, 0, 1, 7, darken(COPPER, 0.3)); t.rect(3, 8, 1, 7, darken(COPPER, 0.3)); t.rect(11, 8, 1, 7, darken(COPPER, 0.3));
    for (const [x, y] of [[1, 1], [5, 1], [9, 1], [13, 1], [1, 9], [5, 9], [9, 9], [13, 9]]) t.set(x, y, lighten(COPPER, 0.5));
    for (let i = 0; i < 9; i++) t.set((r() * 16) | 0, (r() * 16) | 0, [92, 160, 120]); // verdigris
  },
  age_pipe: (t, c, r) => { ground(t, r, BRASS, 0.18); for (const y of [2, 7, 12]) { t.rect(0, y, 16, 2, darken(BRASS, 0.35)); t.rect(0, y + 2, 16, 1, lighten(BRASS, 0.25)); } t.rect(0, 0, 16, 1, lighten(BRASS, 0.3)); },
  age_pipe_hot: (t, c, r) => { ground(t, r, BRASS, 0.18); for (const y of [2, 7, 12]) { t.rect(0, y, 16, 2, [255, 150, 70]); t.rect(0, y + 2, 16, 1, [255, 214, 140]); } t.rect(0, 0, 16, 1, lighten(BRASS, 0.3)); },
  age_wheel: (t, c, r) => { plate(t, r, BRASS); wheel(t, [214, 76, 60], 6); },
  age_lever_off: (t, c, r) => { plate(t, r, IRON); t.rect(7, 8, 2, 6, [214, 196, 160]); t.rect(6, 3, 4, 5, [200, 60, 50]); },
  age_lever_on: (t, c, r) => { plate(t, r, IRON); t.rect(7, 2, 2, 6, [214, 196, 160]); t.rect(6, 8, 4, 5, [70, 190, 90]); },
  age_vent: (t, c, r) => { plate(t, r, IRON); for (let x = 3; x < 14; x += 3) { t.rect(x, 2, 1, 12, [28, 30, 38]); } for (const y of [4, 8, 12]) { t.set(7, y, [235, 235, 240]); t.set(8, y - 1, [235, 235, 240]); t.set(6, y - 1, [235, 235, 240]); } },
  age_rail_x: (t, c, r) => ageRail(t, false),
  age_rail_z: (t, c, r) => ageRail(t, true),
  age_iron: (t, c, r) => plate(t, r, IRON),
  age_iron_hot: (t, c, r) => { plate(t, r, HOT_IRON); for (let i = 0; i < HEAT_SPECKS; i++) t.set((r() * 16) | 0, (r() * 16) | 0, HEAT); },
  age_turntable: (t, c, r) => {
    ground(t, r, [96, 104, 116], 0.2);
    t.ellipse(8, 8, 7, 7, () => [126, 134, 148]); t.ellipse(8, 8, 5, 5, () => [84, 92, 104]); t.ellipse(8, 8, 1.5, 1.5, () => BRASS);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; t.line(8 + Math.cos(a) * 2, 8 + Math.sin(a) * 2, 8 + Math.cos(a) * 6, 8 + Math.sin(a) * 6, [170, 176, 190]); }
  },
  age_lamp_off: (t, c, r) => { plate(t, r, BRASS); t.rect(4, 4, 8, 8, [92, 62, 40]); t.rect(5, 5, 6, 6, [124, 84, 48]); },
  age_lamp_on: (t, c, r) => { plate(t, r, BRASS); t.rect(4, 4, 8, 8, [226, 150, 50]); t.rect(5, 5, 6, 6, [255, 214, 110]); t.rect(6, 6, 4, 4, [255, 246, 200]); },
  age_grate: (t, c, r) => grate(t, r),
  age_sap_dim: (t, c, r) => { ground(t, r, [104, 76, 52], 0.3); t.rect(5, 0, 6, 16, [70, 50, 36]); t.rect(7, 0, 2, 16, [150, 104, 48]); },
  age_sap_lit: (t, c, r) => { ground(t, r, [104, 76, 52], 0.3); t.rect(5, 0, 6, 16, [150, 100, 40]); t.rect(6, 0, 4, 16, [255, 190, 70]); t.rect(7, 0, 2, 16, [255, 244, 190]); },
  age_sap_wheel_a: (t, c, r) => { ground(t, r, [104, 76, 52], 0.3); t.ellipse(8, 8, 7, 7, () => [60, 44, 30]); t.ellipse(8, 8, 5.5, 5.5, () => [150, 104, 56]); arrow(t, 0, [255, 214, 120]); },
  age_sap_wheel_b: (t, c, r) => { ground(t, r, [104, 76, 52], 0.3); t.ellipse(8, 8, 7, 7, () => [60, 44, 30]); t.ellipse(8, 8, 5.5, 5.5, () => [150, 104, 56]); arrow(t, 1, [255, 214, 120]); },
  age_marble: (t, c, r) => {
    ground(t, r, MARBLE, 0.12);
    for (let k = 0; k < 2; k++) { let x = (r() * 16) | 0, y = 0; for (; y < 16; y++) { x += ((r() * 3) | 0) - 1; t.set(x, y, [176, 176, 184]); } }
  },
  age_marble_dial: (t, c, r) => { painters.age_marble(t, c, r); t.rect(0, 0, 16, 1, GOLD); t.rect(0, 15, 16, 1, GOLD); t.rect(0, 0, 1, 16, GOLD); t.rect(15, 0, 1, 16, GOLD); t.rect(7, 7, 2, 2, GOLD); },
  age_marble_shadow: (t, c, r) => { ground(t, r, [74, 84, 112], 0.15); for (let i = 0; i < 6; i++) t.set((r() * 16) | 0, (r() * 16) | 0, [58, 66, 92]); },
  age_notch_off: (t, c, r) => { painters.age_marble(t, c, r); t.ellipse(8, 8, 5, 5, () => [120, 110, 100]); t.ellipse(8, 8, 3.5, 3.5, () => [82, 74, 68]); },
  age_notch_on: (t, c, r) => { painters.age_marble(t, c, r); t.ellipse(8, 8, 5.5, 5.5, () => [236, 180, 60]); t.ellipse(8, 8, 3.8, 3.8, () => [255, 232, 140]); t.ellipse(8, 8, 1.8, 1.8, () => [255, 252, 224]); },
  age_gold: (t, c, r) => plate(t, r, GOLD),
  age_crank: (t, c, r) => { plate(t, r, BRASS); t.rect(7, 2, 2, 12, darken(BRASS, 0.4)); t.rect(2, 7, 12, 2, darken(BRASS, 0.4)); t.ellipse(8, 8, 2.5, 2.5, () => lighten(BRASS, 0.4)); t.rect(1, 6, 3, 4, [200, 60, 50]); },
  age_door: (t, c, r) => { painters.age_marble(t, c, r); t.ellipse(8, 8, 6.5, 6.5, () => GOLD); t.ellipse(8, 8, 5.5, 5.5, () => MARBLE); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; t.line(8, 8, 8 + Math.cos(a) * 5, 8 + Math.sin(a) * 5, GOLD); } },
};
for (let k = 0; k < 4; k++) {
  painters[`age_dial_${k}`] = (t, c, r) => {
    plate(t, r, BRASS); t.ellipse(8, 8, 6, 6, () => darken(BRASS, 0.5));
    for (let i = 0; i <= k; i++) t.rect(3 + i * 3, 7, 2, 2, [250, 232, 170]);
    t.rect(7, 2, 2, 3, [214, 76, 60]);
  };
}

/** Pure function (colour parse). Book tiles of every Age (and home): one top per destination, coloured from the catalog. */
function bookRecipes() {
  const out = {};
  for (const a of [...AGES, HOME]) out[`age_book_${a.id}`] = (t, c, r) => bookTop(t, r, mix(hex(a.cover), [0, 0, 0], 0.1), hex(a.trim));
  return out;
}

/** Tiles with clear pixels (alpha exactly 0 or 255); textures.js adds them to its cutout set. */
export const AGE_CUTOUT = new Set(["age_rail_x", "age_rail_z", "age_grate", "age_clear"]);

/**
 * Pure function (returns painters). The recipe table of every Age tile (the seven later Ages' tiles come from tilesPlaces.js): name to painter (tile, colour, rng, name).
 *
 * @example Object.keys(ageTileRecipes()).includes("age_brass") // true
 */
export function ageTileRecipes() { return {...painters, ...placeTileRecipes(), ...bookRecipes()}; }
