/**
 * Tile art of the liminal places (16 x 16 painters in the style of textures/): the Yellow Rooms (mono-yellow wallpaper, damp carpet, acoustic
 * ceiling tiles, fluorescent panels), the pool halls, the hotel corridor, the office and party props, and the dead mall under the field stair.
 *
 * PALETTE (PALETTE DISCIPLINE): the Yellow Rooms are one hue family, a sick butter yellow from pale to brown-damp, with off-white ceilings and
 * the cold white of the tubes; accents only where a set piece needs one (pool white and blue, hotel maroon, party colours). The mall is cream
 * terrazzo, brushed steel and smoked glass, with the faded teal and coral of its signs.
 * `liminalTileRecipes()` plugs into textures/recipes.js; `LIMINAL_CUTOUT` and `LIMINAL_BLEND` into textures.js.
 */
import {mix, lighten, darken} from "../textures/color.js";
import {levelTileRecipes, levelCutout} from "./levels/blocks.js";

const N = 16, LAST = N - 1;
const YELLOW = [196, 178, 96], YELLOW_LINE = [176, 158, 80], YELLOW_HI = [212, 196, 118], DAMP = [128, 108, 58];
const CARPET = [170, 152, 92], CARPET_DAMP = [112, 98, 60];
const CEILING = [214, 208, 186], CEILING_SEAM = [168, 162, 140], TUBE = [250, 250, 236], TUBE_DIM = [214, 214, 196], TUBE_DEAD = [128, 128, 122];
const POOL = [226, 232, 234], POOL_GROUT = [178, 190, 196], POOL_BLUE = [60, 140, 190];
const MAROON = [112, 34, 40], MAROON_DARK = [74, 20, 28], GOLD = [196, 150, 70];
const STEEL = [160, 166, 172], STEEL_DARK = [104, 110, 118], CREAM = [222, 212, 190], TEAL = [72, 160, 150], CORAL = [222, 120, 100];
const EXIT_GREEN = [70, 230, 120], BLACK = [8, 8, 10];

/** Tiles whose alpha is exactly 0 or 255, and tiles that may be partly clear. */
export const LIMINAL_CUTOUT = ["lim_stain", "lim_grille", "lim_rail", "lim_streamer", "lim_stop", "lim_standee_lo", "lim_standee_hi", ...levelCutout()];
export const LIMINAL_BLEND = ["lim_puddle"];

/** Command. Fills a tile with a colour and per-pixel noise of +-amp (rng). */
function grain(t, r, c, amp) {
  t.each(() => { const n = (r() - 0.5) * 2 * amp; return [c[0] + n, c[1] + n, c[2] + n * 0.8]; });
}

/** Command. The yellow wallpaper: thin darker stripes every 4 pixels with a small diamond between them, and soft grain. */
function wallpaper(t, r, base = YELLOW, line = YELLOW_LINE, hi = YELLOW_HI) {
  grain(t, r, base, 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x += 4) t.set(x, y, line);
  for (let y = 1; y < N; y += 4) for (let x = 2; x < N; x += 4) { t.set(x, y, hi); t.set(x, y + 1, line); }
}

/** Command. Brown water damage that rises from the bottom edge in a ragged line. */
function dampRise(t, r, height) {
  const edge = Array.from({length: N}, () => LAST - height + Math.floor(r() * 4));
  for (let x = 0; x < N; x++) for (let y = edge[x]; y < N; y++) { const p = t.get(x, y); t.set(x, y, mix(p, DAMP, y === edge[x] ? 0.7 : 0.45)); }
}

/** Command. Carpet: dense grain in two shades with a faint diagonal weave. */
function carpet(t, r, base) {
  t.each((x, y) => { const n = (r() - 0.5) * 18, weave = (x + y) % 3 === 0 ? -6 : 0; return [base[0] + n + weave, base[1] + n + weave, base[2] + n * 0.7 + weave]; });
}

/** Command. An acoustic ceiling tile: off-white with pin pores and a recessed seam on two edges (the grid of the suspended ceiling). */
function ceiling(t, r, stain) {
  grain(t, r, CEILING, 3);
  for (let i = 0; i < 22; i++) t.set(Math.floor(r() * N), Math.floor(r() * N), darken(CEILING, 0.18));
  for (let i = 0; i < N; i++) { t.set(i, 0, CEILING_SEAM); t.set(0, i, CEILING_SEAM); }
  if (stain) t.ellipse(9, 9, 5.5, 4.5, nd => mix(CEILING, [150, 124, 70], 0.5 * (1 - nd) + 0.15));
}

/** Command. A light panel: metal frame, diffuser with two tube glows (c) and a faint prism grid. */
function panel(t, c) {
  t.fill(mix(c, STEEL, 0.15));
  for (let y = 2; y < LAST - 1; y++) for (let x = 2; x < LAST - 1; x++) t.set(x, y, (x + y) % 4 === 0 ? mix(c, STEEL, 0.1) : c);
  for (let i = 0; i < N; i++) { t.set(i, 0, STEEL_DARK); t.set(0, i, STEEL_DARK); t.set(i, LAST, STEEL); t.set(LAST, i, STEEL); }
}

/** Command. Small square tiles of `cell` pixels with grout lines. */
function tiles(t, r, c, grout, cell = 4) {
  t.each((x, y) => (x % cell === 0 || y % cell === 0 ? grout : [c[0] + (r() - 0.5) * 6, c[1] + (r() - 0.5) * 6, c[2] + (r() - 0.5) * 6]));
}

/** 3 x 5 pixel letters for signs ("#" is ink). */
const LETTERS = {E: ["###", "#..", "##.", "#..", "###"], X: ["#.#", "#.#", ".#.", "#.#", "#.#"], I: ["###", ".#.", ".#.", ".#.", "###"], T: ["###", ".#.", ".#.", ".#.", ".#."],
  S: [".##", "#..", ".#.", "..#", "##."], O: [".#.", "#.#", "#.#", "#.#", ".#."], P: ["##.", "#.#", "##.", "#..", "#.."]};

/** Command. A word in 3 x 5 letters, left edge at x, top at y, one pixel between letters. */
function word(t, text, x, y, ink) {
  [...text].forEach((ch, k) => LETTERS[ch].forEach((row, j) => [...row].forEach((p, i) => { if (p === "#") t.set(x + k * 4 + i, y + j, ink); })));
}

/** Command. The exit sign face: a dark box with a glowing word and an arrow. Mirrored for the faces whose texture runs backwards. */
function exitSign(t, mirrored) {
  t.fill([30, 34, 32]);
  word(t, "EXIT", 0, 4, EXIT_GREEN);
  for (let i = 0; i < 5; i++) t.set(5 + i, 12, EXIT_GREEN);
  t.set(9, 11, EXIT_GREEN); t.set(9, 13, EXIT_GREEN);
  if (mirrored) t.mirrorX();
}

/** Command. Wallpaper with an outlet: a cream plate with two slots. */
function outlet(t, r) {
  wallpaper(t, r);
  t.rect(6, 9, 4, 6, [226, 220, 200]);
  for (const y of [10, 12]) { t.set(7, y, BLACK); t.set(8, y, BLACK); }
}

/** Command. Wallpaper with a steel vent grille near the top. */
function vent(t, r) {
  wallpaper(t, r);
  t.rect(3, 2, 10, 6, STEEL_DARK);
  for (let y = 3; y < 7; y += 2) t.rect(4, y, 8, 1, [40, 42, 46]);
}

/** Command. A breaker panel: grey steel door with two rows of switches and a warning strip. */
function breaker(t, r) {
  grain(t, r, [132, 136, 138], 5);
  for (let i = 0; i < N; i++) { t.set(i, 0, STEEL_DARK); t.set(0, i, STEEL_DARK); }
  for (const y of [4, 9]) for (let x = 3; x < 13; x += 2) { t.set(x, y, [30, 30, 30]); t.set(x, y + 1, r() < 0.2 ? [200, 60, 40] : [230, 230, 230]); }
  for (let x = 2; x < 14; x++) t.set(x, 14, x % 4 < 2 ? [220, 190, 40] : [30, 30, 30]);
}

/** Command. Two brushed steel elevator doors with a dark seam down the middle. */
function elevator(t, r) {
  t.each((x, y) => { const n = (r() - 0.5) * 8 + (y % 3 === 0 ? 4 : 0); return [STEEL[0] + n, STEEL[1] + n, STEEL[2] + n]; });
  for (let y = 0; y < N; y++) { t.set(7, y, STEEL_DARK); t.set(8, y, [70, 74, 80]); t.set(0, y, STEEL_DARK); t.set(LAST, y, STEEL_DARK); }
}

/** Command. Wallpaper with a lit call button plate. */
function callButton(t, r) {
  wallpaper(t, r);
  t.rect(6, 5, 4, 7, STEEL);
  t.rect(7, 6, 2, 2, [255, 210, 120]); t.rect(7, 9, 2, 2, [120, 110, 90]);
}

/** Command. The front of a vending machine: lit window of rows of cans (top half) or the coin panel and tray (bottom half). */
function vendingFront(t, r, top) {
  t.fill([170, 40, 44]);
  if (top) {
    t.rect(2, 1, 9, 15, [232, 236, 220]);
    for (let y = 2; y < 16; y += 4) for (let x = 3; x < 11; x += 2) t.rect(x, y, 1, 3, [[60, 120, 220], [230, 90, 60], [250, 220, 80], [90, 200, 120]][(x + y) % 4]);
    t.rect(12, 3, 3, 6, [40, 40, 44]);
    for (let y = 4; y < 9; y++) t.set(13, y, [255, 200, 90]);
  } else {
    t.rect(2, 0, 9, 4, [232, 236, 220]);
    t.rect(3, 8, 8, 5, [30, 30, 34]);
    t.rect(12, 1, 3, 4, [200, 200, 200]);
  }
}

/** Command. The black of nothing: almost no grain, so it reads as a hole rather than a material. */
function nothing(t, r) { t.each(() => { const n = r() * 3; return [BLACK[0] + n, BLACK[1] + n, BLACK[2] + n]; }); }

/** Command. The wrong wallpaper of a seam: yellow wallpaper with a band of shifted, too-bright rows, as if the picture slipped. */
function seam(t, r) {
  wallpaper(t, r);
  for (let y = 6; y < 10; y++) for (let x = 0; x < N; x++) { const p = t.get((x + 5) % N, y); t.set(x, y, lighten(p, y === 7 ? 0.5 : 0.2)); }
  for (let x = 0; x < N; x += 3) t.set(x, 11, [60, 60, 70]);
}

/** Command. The pale doorway of the way out: white with a faint warm edge. */
function wayOut(t, r) {
  t.each((x, y) => { const e = Math.min(x, y, LAST - x, LAST - y), w = 236 + r() * 12 + Math.min(e, 4) * 2; return [w, w, w - 8 + e]; });
}

/** Command. Party wallpaper: pale yellow with confetti dots. */
function party(t, r) {
  grain(t, r, [232, 220, 150], 3);
  for (let i = 0; i < 9; i++) t.set(Math.floor(r() * N), Math.floor(r() * N), [[230, 80, 90], [80, 140, 230], [90, 200, 110], [250, 180, 60]][i % 4]);
}

/** Command. Hotel carpet: maroon with a repeating gold lozenge. */
function hotelCarpet(t, r) {
  grain(t, r, MAROON, 6);
  for (let i = 0; i < N; i++) { const a = Math.abs(i - 7.5); t.set(i, Math.round(7.5 - (7.5 - a)), GOLD); t.set(i, Math.round(7.5 + (7.5 - a)), GOLD); }
  t.rect(7, 7, 2, 2, MAROON_DARK);
}

/** Command. Hotel wallpaper: dark cream with thin maroon pinstripes. */
function hotelWall(t, r) {
  grain(t, r, [196, 178, 150], 3);
  for (let y = 0; y < N; y++) for (const x of [3, 11]) t.set(x, y, mix([196, 178, 150], MAROON, 0.45));
}

/** Command. A cutout grille: a steel lattice of thin bars (store shutters). */
function grille(t) {
  t.fill([0, 0, 0], 0);
  for (let i = 0; i < N; i += 4) { t.rect(i, 0, 1, N, STEEL); t.rect(0, i, N, 1, STEEL_DARK); }
}

/** Command. Mall terrazzo: cream chips in a cream base, with a darker border line every block. */
function terrazzo(t, r) {
  grain(t, r, CREAM, 4);
  for (let i = 0; i < 28; i++) t.set(Math.floor(r() * N), Math.floor(r() * N), [[180, 168, 150], [150, 140, 128], [240, 234, 220]][i % 3]);
  for (let i = 0; i < N; i++) { t.set(i, 0, [190, 176, 150]); t.set(0, i, [190, 176, 150]); }
}

/** Command. A glowing store band: a colour strip with a lighter middle (store signs with no words). */
function band(t, c) {
  t.each((x, y) => (y < 3 || y > 12 ? darken(c, 0.4) : y >= 6 && y <= 9 ? lighten(c, 0.45) : c));
}

/** Command. The mall's false skylight: a bright cloudy white-blue that glows. */
function falseSky(t, r) {
  t.each((x, y) => { const n = r() * 10; return [214 + n, 232 + n, 246]; });
  for (let i = 0; i < N; i++) { t.set(i, 0, STEEL); t.set(0, i, STEEL); }
}


/** Command. A stop sign: a red octagon (corners clear) with a white rim and a word. */
function stopSign(t) {
  t.fill([0, 0, 0], 0);
  const inside = (x, y, m) => x >= m && y >= m && x <= LAST - m && y <= LAST - m && x + y >= 4 + m && (LAST - x) + y >= 4 + m && x + (LAST - y) >= 4 + m && (LAST - x) + (LAST - y) >= 4 + m;
  t.each((x, y) => (inside(x, y, 1) ? [200, 30, 36] : inside(x, y, 0) ? [240, 240, 240] : null));
  word(t, "STOP", 0, 6, [244, 244, 244]);
}

/** Command. Half of a cardboard standee (a smiling figure waving), cutout. Top half: the head and a raised hand; bottom half: the body. */
function standee(t, top) {
  t.fill([0, 0, 0], 0);
  const skin = [240, 200, 160], shirt = [60, 150, 220], ink = [40, 30, 30];
  if (top) {
    t.rect(5, 2, 6, 6, skin); t.set(6, 4, ink); t.set(9, 4, ink); t.rect(6, 6, 4, 1, ink); t.set(5, 5, ink); t.set(10, 5, ink); // a wide smile
    t.rect(4, 1, 8, 1, [250, 210, 60]); t.rect(4, 9, 8, 7, shirt); t.rect(12, 4, 2, 7, shirt); t.rect(12, 2, 2, 2, skin);
  } else {
    t.rect(4, 0, 8, 6, shirt); t.rect(5, 6, 2, 9, [50, 50, 70]); t.rect(9, 6, 2, 9, [50, 50, 70]); t.rect(4, 15, 3, 1, ink); t.rect(9, 15, 3, 1, ink);
  }
}

/** Command. Wallpaper with marks on it: tally marks, handprints or a child's drawing of a window with a sun. */
function marks(t, r, kind) {
  wallpaper(t, r);
  const ink = [70, 54, 40];
  if (kind === "tally") for (let g = 0; g < 3; g++) { const x0 = 1 + g * 5, y0 = 3 + (g % 2) * 6; for (let i = 0; i < 4; i++) t.line(x0 + i, y0, x0 + i, y0 + 4, ink); t.line(x0 - 1, y0 + 4, x0 + 4, y0, ink); }
  else if (kind === "hands") for (const [x, y] of [[3, 3], [10, 8]]) { t.rect(x, y + 2, 4, 4, [120, 60, 40]); for (let f = 0; f < 4; f++) t.rect(x + f, y, 1, 2, [120, 60, 40]); t.rect(x - 1, y + 3, 1, 2, [120, 60, 40]); }
  else { for (let i = 2; i <= 13; i++) { t.set(i, 2, ink); t.set(i, 13, ink); t.set(2, i, ink); t.set(13, i, ink); t.set(i, 7, ink); t.set(7, i, ink); } t.rect(9, 3, 3, 3, [240, 190, 40]); t.line(3, 11, 6, 9, [60, 140, 220]); }
}

/**
 * Query. Painters for every tile of the liminal blocks: tile name -> (tile, colour, rng, name) painter.
 * @returns {Record<string, Function>}
 */
export function liminalTileRecipes() {
  return {
    ...levelTileRecipes(), // the other Backrooms levels (levels/)
    lim_wallpaper: (t, c, r) => wallpaper(t, r),
    lim_wallpaper_damp: (t, c, r) => { wallpaper(t, r); dampRise(t, r, 7); },
    lim_wallpaper_peel: (t, c, r) => { wallpaper(t, r); for (let y = 3; y < 12; y++) for (let x = 4 + (y % 3); x < 11 - (y % 2); x++) t.set(x, y, [176, 172, 160]); t.line(4, 3, 10, 2, DAMP); },
    lim_wallpaper_party: (t, c, r) => party(t, r),
    lim_carpet: (t, c, r) => carpet(t, r, CARPET),
    lim_carpet_damp: (t, c, r) => { carpet(t, r, CARPET_DAMP); t.ellipse(6, 9, 4, 3, () => darken(CARPET_DAMP, 0.15)); },
    lim_ceiling: (t, c, r) => ceiling(t, r, false),
    lim_ceiling_stain: (t, c, r) => ceiling(t, r, true),
    lim_fluoro: t => panel(t, TUBE),
    lim_fluoro_dim: t => panel(t, TUBE_DIM),
    lim_fluoro_dead: t => panel(t, TUBE_DEAD),
    lim_pool_tile: (t, c, r) => tiles(t, r, POOL, POOL_GROUT),
    lim_pool_trim: (t, c, r) => { tiles(t, r, POOL, POOL_GROUT); t.rect(0, 6, N, 4, POOL_BLUE); },
    lim_drywall: (t, c, r) => grain(t, r, [214, 210, 196], 4),
    lim_hotel_carpet: (t, c, r) => hotelCarpet(t, r),
    lim_hotel_wall: (t, c, r) => hotelWall(t, r),
    lim_void: (t, c, r) => nothing(t, r),
    lim_seam: (t, c, r) => seam(t, r),
    lim_way_out: (t, c, r) => wayOut(t, r),
    lim_outlet: (t, c, r) => outlet(t, r),
    lim_vent: (t, c, r) => vent(t, r),
    lim_breaker: (t, c, r) => breaker(t, r),
    lim_elevator: (t, c, r) => elevator(t, r),
    lim_call: (t, c, r) => callButton(t, r),
    lim_vending_hi: (t, c, r) => vendingFront(t, r, true),
    lim_vending_lo: (t, c, r) => vendingFront(t, r, false),
    lim_vending_side: (t, c, r) => grain(t, r, [150, 34, 40], 5),
    lim_exit_sign: t => exitSign(t, false),
    lim_exit_sign_m: t => exitSign(t, true),
    lim_puddle: (t, c, r) => t.each((x, y) => { const v = r(); return [120 + v * 30, 130 + v * 30, 132 + v * 30, (x * 7 + y * 3) % 11 === 0 ? 150 : 90]; }),
    lim_stain: (t, c, r) => { t.fill([0, 0, 0], 0); t.ellipse(8, 8, 6.5, 5, (nd, dx, dy) => (nd < 0.8 || r() < 0.5 ? [90, 76, 44] : null)); },
    lim_balloon_red: (t, c, r) => grain(t, r, [214, 52, 60], 6),
    lim_balloon_blue: (t, c, r) => grain(t, r, [60, 110, 214], 6),
    lim_balloon_yellow: (t, c, r) => grain(t, r, [240, 200, 60], 6),
    lim_string: (t, c, r) => grain(t, r, [236, 236, 230], 2),
    lim_streamer: (t, c, r) => { t.fill([0, 0, 0], 0); for (let x = 0; x < N; x++) { const y = 3 + Math.round(2 * Math.sin(x * 0.8)); t.set(x, y, [230, 80, 160]); t.set(x, y + 6, [80, 200, 220]); } },
    lim_cake_top: (t, c, r) => { grain(t, r, [246, 236, 226], 4); for (const [x, y] of [[4, 4], [11, 5], [7, 10]]) t.set(x, y, [230, 70, 90]); },
    lim_cake_side: (t, c, r) => { grain(t, r, [246, 236, 226], 4); t.rect(0, 7, N, 3, [230, 140, 170]); },
    lim_dark_metal: (t, c, r) => grain(t, r, [44, 46, 50], 6),
    lim_camera: (t, c, r) => { grain(t, r, [30, 30, 34], 5); t.rect(5, 5, 6, 6, [70, 80, 96]); t.set(13, 2, [230, 40, 40]); },
    lim_phone: (t, c, r) => { grain(t, r, [210, 200, 176], 4); for (let y = 4; y < 13; y += 3) for (let x = 4; x < 13; x += 3) t.set(x, y, [90, 86, 80]); },
    lim_pipe: (t, c, r) => { grain(t, r, [128, 132, 128], 6); for (let i = 0; i < N; i++) t.set(i, 7, [96, 100, 96]); },
    lim_grille: t => grille(t),
    lim_rail: t => { t.fill([0, 0, 0], 0); t.rect(0, 0, N, 3, STEEL); for (let x = 1; x < N; x += 5) t.rect(x, 0, 1, N, STEEL_DARK); },
    lim_stop: t => stopSign(t),
    lim_standee_hi: t => standee(t, true),
    lim_standee_lo: t => standee(t, false),
    lim_plaster: (t, c, r) => grain(t, r, [236, 232, 222], 3),
    lim_shoe: (t, c, r) => grain(t, r, [52, 44, 40], 6),
    lim_tally: (t, c, r) => marks(t, r, "tally"),
    lim_hands: (t, c, r) => marks(t, r, "hands"),
    lim_drawing: (t, c, r) => marks(t, r, "drawing"),
    lim_red_lamp: (t, c, r) => t.each(() => [236 + r() * 14, 40 + r() * 20, 36]),
    mall_terrazzo: (t, c, r) => terrazzo(t, r),
    mall_steel: (t, c, r) => t.each((x, y) => { const n = (r() - 0.5) * 8 + (y % 2 ? 3 : 0); return [STEEL[0] + n, STEEL[1] + n, STEEL[2] + n]; }),
    mall_band_teal: t => band(t, TEAL),
    mall_band_coral: t => band(t, CORAL),
    mall_band_gold: t => band(t, GOLD),
    mall_sky: (t, c, r) => falseSky(t, r),
    mall_planter: (t, c, r) => { grain(t, r, [176, 150, 116], 5); for (let i = 0; i < N; i++) t.set(i, 2, [140, 116, 86]); },
    mall_directory: (t, c, r) => { t.fill([40, 46, 54]); for (let y = 2; y < 15; y += 2) t.rect(2, y, 6 + Math.floor(r() * 6), 1, [210, 220, 230]); t.rect(11, 3, 3, 3, CORAL); },
  };
}
