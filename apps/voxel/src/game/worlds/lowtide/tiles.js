/**
 * Tile art of Low Tide: 16 x 16 painters in the style of textures/ (a calm base, darker and lighter clumps, one bold detail), in the
 * world's palette: rust orange, bone white, bottle green, on salt-grey sand and mud. `lowTideTileRecipes()` plugs into textures/recipes.js;
 * painters receive (tile, baseColour, rng). Square shapes only (no round things).
 */
import {LOWTIDE_AGE} from "./age.js";
import {hex, mix, lighten, darken, shade} from "../../textures/color.js";

const SAND = [216, 198, 144], WET = [138, 118, 86], MUD = [74, 64, 54], BONE = [236, 230, 214], SALT = [238, 240, 234], VENT = [58, 48, 46];
const SULFUR = [216, 192, 64], STAIR = [46, 58, 78], ROAD = [110, 108, 102], RUST = [176, 88, 42], RUST_DARK = [122, 58, 34], GREEN = [47, 106, 80];
const CABIN = [228, 222, 208], GLASS = [90, 160, 122], DECK = [138, 106, 70], KELP = [122, 90, 48], WHALE = [221, 212, 188], WEED = [58, 122, 74];
const PLASTER = [230, 224, 208], TILE = [47, 106, 74], BRASS = [200, 150, 58], BLANKET = [90, 106, 122], PAPER = [232, 220, 184], INK = [60, 50, 40];
const ORANGE = [240, 138, 42], GLOW = [255, 160, 70];

/** Command. A base colour with soft clumps of a darker and a lighter shade. */
function ground(t, r, c, amp = 0.25, dark = 0.14, light = 0.88) {
  const d = shade(c, -amp), l = shade(c, amp * 0.8);
  t.each(() => { const v = r(); return v < dark ? d : v > light ? l : c; });
}

/** Command. One pixel frame: light top and left, dark bottom and right. */
function bevel(t, c) {
  for (let i = 0; i < 16; i++) { t.set(i, 0, lighten(c, 0.2)); t.set(0, i, lighten(c, 0.15)); t.set(i, 15, darken(c, 0.3)); t.set(15, i, darken(c, 0.25)); }
}

/** Command. Rust streaks: short vertical runs of darker and orange pixels. */
function streaks(t, r, c, count) {
  for (let k = 0; k < count; k++) { const x = (r() * 16) | 0, y = (r() * 12) | 0, n = 2 + ((r() * 4) | 0); for (let j = 0; j < n; j++) t.set(x, y + j, j % 2 ? darken(c, 0.3) : lighten(c, 0.15)); }
}

const painters = {
  lt_wet_sand: (t, c, r) => { ground(t, r, WET, 0.18); for (let k = 0; k < 5; k++) t.rect((r() * 14) | 0, (r() * 14) | 0, 2, 1, lighten(WET, 0.35)); },
  lt_ripple_sand: (t, c, r) => { ground(t, r, SAND, 0.15); for (let y = 2; y < 16; y += 4) for (let x = 0; x < 16; x++) t.set(x, (y + (x >> 2) % 2) % 16, darken(SAND, 0.2)); },
  lt_sand_side: (t, c, r) => ground(t, r, SAND, 0.2),
  lt_mud: (t, c, r) => { ground(t, r, MUD, 0.22); for (let k = 0; k < 4; k++) t.rect((r() * 14) | 0, (r() * 14) | 0, 2, 2, darken(MUD, 0.25)); },
  lt_bone_sand: (t, c, r) => ground(t, r, BONE, 0.1),
  lt_salt_crust: (t, c, r) => { ground(t, r, SALT, 0.08); for (let k = 0; k < 3; k++) { const x = (r() * 12) | 0, y = (r() * 12) | 0; t.rect(x, y, 4, 1, darken(SALT, 0.15)); t.rect(x, y, 1, 4, darken(SALT, 0.15)); } },
  lt_vent_rock: (t, c, r) => { ground(t, r, VENT, 0.3); for (let k = 0; k < 3; k++) t.set((r() * 16) | 0, (r() * 16) | 0, [140, 60, 30]); },
  lt_vent_mouth: (t, c, r) => { t.fill(VENT); t.rect(3, 3, 10, 10, [120, 40, 20]); t.rect(5, 5, 6, 6, GLOW); t.rect(7, 7, 2, 2, [255, 230, 170]); },
  lt_sulfur: (t, c, r) => { ground(t, r, SULFUR, 0.2); for (let k = 0; k < 4; k++) t.rect((r() * 14) | 0, (r() * 14) | 0, 2, 2, lighten(SULFUR, 0.35)); },
  lt_stair_stone: (t, c, r) => { ground(t, r, STAIR, 0.12); bevel(t, STAIR); },
  lt_stair_glyph: (t, c, r) => { ground(t, r, STAIR, 0.12); bevel(t, STAIR); t.rect(4, 3, 8, 1, [140, 170, 200]); t.rect(7, 3, 1, 10, [140, 170, 200]); t.rect(4, 12, 8, 1, [140, 170, 200]); t.rect(10, 7, 2, 2, [140, 170, 200]); },
  lt_road: (t, c, r) => { ground(t, r, ROAD, 0.15); t.rect(0, 7, 16, 1, darken(ROAD, 0.35)); t.rect(7, 0, 1, 7, darken(ROAD, 0.35)); t.rect(11, 8, 1, 8, darken(ROAD, 0.35)); },
  lt_rust_plate: (t, c, r) => {
    ground(t, r, RUST, 0.25); bevel(t, RUST); streaks(t, r, RUST, 4);
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) { t.set(x, y, lighten(RUST, 0.4)); t.set(x + 1, y + 1, darken(RUST, 0.4)); }
  },
  lt_rust_ribs: (t, c, r) => { ground(t, r, RUST_DARK, 0.25); for (const x of [2, 8, 14]) t.rect(x, 0, 2, 16, darken(RUST_DARK, 0.3)); streaks(t, r, RUST, 3); },
  lt_hull_green: (t, c, r) => { ground(t, r, GREEN, 0.15); bevel(t, GREEN); for (let k = 0; k < 5; k++) t.rect((r() * 14) | 0, (r() * 14) | 0, 2, 1 + ((r() * 2) | 0), RUST); },
  lt_cabin_wall: (t, c, r) => { ground(t, r, CABIN, 0.06); bevel(t, CABIN); streaks(t, r, [190, 120, 80], 2); },
  lt_porthole: t => { t.each((x, y) => [...GLASS, x < 2 || y < 2 || x > 13 || y > 13 ? 255 : 110]); t.rect(0, 0, 16, 2, RUST_DARK); t.rect(0, 14, 16, 2, RUST_DARK); t.rect(0, 0, 2, 16, RUST_DARK); t.rect(14, 0, 2, 16, RUST_DARK); t.rect(4, 4, 3, 1, [220, 245, 230], 200); },
  lt_deck_planks: (t, c, r) => { ground(t, r, DECK, 0.12); for (const y of [3, 7, 11, 15]) t.rect(0, y, 16, 1, darken(DECK, 0.35)); for (let k = 0; k < 4; k++) t.set((r() * 16) | 0, ((r() * 4) | 0) * 4 + 1, darken(DECK, 0.5)); },
  lt_chain: t => { t.each(() => null); for (let y = 0; y < 16; y += 4) { t.rect(6, y, 4, 3, RUST); t.rect(7, y + 1, 2, 1, darken(RUST, 0.5)); t.rect(7, y + 3, 2, 1, RUST_DARK); } },
  lt_bollard_top: (t, c, r) => { ground(t, r, RUST_DARK, 0.2); t.rect(4, 4, 8, 8, darken(RUST_DARK, 0.3)); t.rect(6, 6, 4, 4, RUST); },
  lt_kelp_top: (t, c, r) => { t.fill(darken(KELP, 0.2)); for (let i = 2; i < 14; i += 3) t.rect(i, i, 14 - i, 1, KELP); },
  lt_kelp_log: (t, c, r) => { ground(t, r, KELP, 0.2); for (const x of [1, 5, 9, 13]) t.rect(x, 0, 1, 16, darken(KELP, 0.3)); for (let y = 2; y < 16; y += 5) t.rect(0, y, 16, 1, lighten(KELP, 0.2)); },
  lt_kelp_frond: (t, c, r) => t.each((x, y) => r() < 0.62 ? [...((x + y) % 5 === 0 ? darken(KELP, 0.25) : mix(KELP, [160, 130, 70], r() * 0.5)), 255] : null),
  lt_bone_coral: (t, c, r) => { ground(t, r, BONE, 0.1); for (let k = 0; k < 6; k++) { const x = (r() * 14) | 0, y = (r() * 14) | 0; t.rect(x, y, 2, 2, darken(BONE, 0.18)); t.set(x, y, lighten(BONE, 0.3)); } },
  lt_coral_branch: t => {
    t.each(() => null);
    t.rect(7, 6, 2, 10, BONE); t.rect(3, 4, 2, 6, BONE); t.rect(3, 9, 5, 2, BONE); t.rect(11, 2, 2, 7, BONE); t.rect(9, 8, 4, 2, BONE);
    t.rect(3, 4, 2, 1, lighten(BONE, 0.3)); t.rect(11, 2, 2, 1, lighten(BONE, 0.3)); t.rect(7, 14, 2, 2, darken(BONE, 0.2));
  },
  lt_whale_bone: (t, c, r) => { ground(t, r, WHALE, 0.12); for (let k = 0; k < 8; k++) t.set((r() * 16) | 0, (r() * 16) | 0, darken(WHALE, 0.3)); t.rect(0, 0, 16, 1, lighten(WHALE, 0.2)); },
  lt_weed: t => { t.each(() => null); for (const [x, h] of [[3, 9], [6, 12], [9, 8], [12, 11]]) { t.rect(x, 16 - h, 1, h, WEED); t.set(x + 1, 16 - h + 2, lighten(WEED, 0.3)); } },
  lt_plaster: (t, c, r) => { ground(t, r, PLASTER, 0.06); for (let k = 0; k < 3; k++) t.rect((r() * 13) | 0, (r() * 15) | 0, 3, 1, darken(PLASTER, 0.12)); },
  lt_roof_tile: (t, c, r) => { t.fill(TILE); for (let y = 0; y < 16; y += 4) { t.rect(0, y + 3, 16, 1, darken(TILE, 0.35)); for (let x = (y / 4) % 2 * 4; x < 16; x += 8) t.rect(x, y, 1, 3, darken(TILE, 0.25)); t.rect(0, y, 16, 1, lighten(TILE, 0.2)); } },
  lt_bottle_glass: t => { t.each((x, y) => [...GLASS, x === 0 || y === 0 || x === 15 || y === 15 ? 230 : 96]); t.rect(3, 3, 3, 1, [210, 240, 220], 180); t.rect(3, 4, 1, 2, [210, 240, 220], 180); },
  lt_orange: t => { t.each(() => null); t.rect(4, 4, 8, 8, ORANGE); t.rect(5, 5, 2, 2, lighten(ORANGE, 0.4)); t.rect(10, 9, 2, 3, darken(ORANGE, 0.25)); t.rect(7, 2, 2, 2, [70, 120, 50]); },
  lt_brass: (t, c, r) => { ground(t, r, BRASS, 0.15); bevel(t, BRASS); },
  lt_clock_face: (t, c, r) => {
    ground(t, r, BRASS, 0.12); bevel(t, BRASS); t.rect(2, 2, 12, 12, [240, 232, 210]);
    for (const [x, y] of [[7, 3], [11, 4], [12, 7], [11, 11], [7, 12], [3, 11], [2, 7], [3, 4]]) t.rect(x, y, 2, 1, INK); // eight marks round a square face
    t.rect(7, 5, 2, 4, [40, 60, 90]); t.rect(8, 8, 3, 1, RUST);
  },
  lt_blanket_top: (t, c, r) => { ground(t, r, BLANKET, 0.12); for (let y = 2; y < 16; y += 5) t.rect(0, y, 16, 1, darken(BLANKET, 0.25)); t.rect(0, 0, 16, 3, lighten(BLANKET, 0.35)); },
  lt_blanket_side: (t, c, r) => { t.fill(DECK); t.rect(0, 7, 16, 6, BLANKET); t.rect(0, 12, 16, 1, darken(BLANKET, 0.3)); },
  lt_still_top: (t, c, r) => { t.fill(BRASS); t.rect(2, 2, 12, 12, [60, 110, 130]); t.rect(4, 4, 8, 8, [150, 200, 215]); t.rect(7, 7, 2, 2, [235, 250, 255]); },
  lt_still_side: (t, c, r) => { ground(t, r, BRASS, 0.12); t.rect(3, 2, 10, 8, [150, 200, 215]); t.rect(3, 6, 10, 4, [90, 150, 180]); t.rect(7, 10, 2, 4, darken(BRASS, 0.3)); t.rect(7, 14, 2, 1, [150, 210, 230]); },
  lt_page_top: (t, c, r) => { t.fill(darken(PAPER, 0.3)); t.rect(1, 2, 14, 12, PAPER); t.rect(7, 2, 2, 12, darken(PAPER, 0.25)); for (let y = 4; y <= 11; y += 2) { t.rect(2, y, 4, 1, INK); t.rect(10, y, 4, 1, INK); } },
  lt_mural: (t, c, r) => {
    ground(t, r, STAIR, 0.1); bevel(t, STAIR);
    t.rect(2, 9, 12, 1, [120, 170, 200]); t.rect(2, 11, 12, 1, [120, 170, 200]); // the sea, two lines
    t.rect(6, 3, 4, 4, [230, 220, 190]); t.rect(7, 7, 2, 2, [230, 220, 190]); // a figure, breathing in
    t.rect(3, 4, 2, 1, [120, 170, 200]); t.rect(11, 4, 2, 1, [120, 170, 200]);
  },
};

/** Command. The top of the Low Tide linking book: an open book with a square picture of a ferry on dry sand. */
function bookTop(t) {
  const cover = hex(LOWTIDE_AGE.cover), trim = hex(LOWTIDE_AGE.trim);
  t.fill(darken(cover, 0.2)); t.rect(1, 2, 14, 12, cover); t.rect(2, 3, 5, 10, PAPER); t.rect(9, 3, 5, 10, PAPER); t.rect(7, 2, 2, 12, darken(cover, 0.4));
  t.rect(9, 9, 5, 4, SAND); t.rect(10, 7, 3, 2, GREEN); t.rect(9, 4, 5, 3, [150, 180, 190]);
  for (let y = 5; y <= 11; y += 2) t.rect(3, y, 3, 1, [150, 140, 120]);
  t.rect(1, 2, 14, 1, trim); t.rect(1, 13, 14, 1, trim);
}

/** Tiles with fully clear pixels (alpha-tested). */
export const LOWTIDE_CUTOUT = new Set(["lt_chain", "lt_kelp_frond", "lt_coral_branch", "lt_weed", "lt_orange"]);
/** Tiles that are partly clear (alpha-blended). */
export const LOWTIDE_BLEND = new Set(["lt_porthole", "lt_bottle_glass"]);

/** Pure function (builds painters). Every tile painter of Low Tide. @example Object.keys(lowTideTileRecipes()).includes("lt_book_top") // true */
export const lowTideTileRecipes = () => ({...painters, lt_book_top: bookTop});
