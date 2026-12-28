/**
 * Stone, soil, sand, snow and brick tiles. Fill materials use calm noise (core.surface); details (cracks, flecks, mortar)
 * are the only pixels that reach the dark and light ends of a ramp. Light comes from the top left everywhere.
 */
import {
  BANDS_ROCK, N, OCT_FINE, OCT_SOFT, ROWS_BLOCK, ROWS_BRICK, ROWS_RUBBLE, ROWS_SQUARE, brickWall, cells, chips, clamp, emboss, fbm, grain, mix, mossOverlay,
  noise, nudge, ri, rankLevels, shade, surface, tones, wrap,
} from "./core.js";
import {lum} from "./color.js";
import {baseColor} from "./palette.js";

const FIVE = [-0.65, -0.3, 0, 0.3, 0.55];
const STONE_STD = 9; // luminance standard deviation of plain stone (families.js: stone 6..13)
const GRASS_STD = 5.5; // grass is smooth: low contrast (families.js: grain 3..9)

/* ------------------------------------------------------------------------------------------------------------- stone */

/** Command. Stone at a chosen contrast (ores use a calm one so their inclusions stand out): rock-band grain, a few clumps, one short crack. */
export function rock(t, c, r, std) {
  const s = grain(t, r, c, {bands: BANDS_ROCK, std});
  nudge(t, r, s, 3, 2); nudge(t, r, s, 3, -2);
  chips(t, r, s.sh[1], s.sh[4], 1);
}

/** Command. Plain stone: rock-band grain at medium contrast. */
export const stone = (t, c, r) => rock(t, c, r, STONE_STD);

/** Command. Cobble: embossed Voronoi lumps with dark gaps. */
export function rubble(t, c, r) {
  const cl = cells(r, 3), sh = tones(c, [-0.5, -0.25, 0, 0.2, 0.4]), tone = Array.from({length: 9}, () => 1 + ri(r, 3)), lv = Uint8Array.from(cl.id, id => tone[id]);
  emboss(t, cl.id, sh, lv);
  t.each((x, y) => cl.d2[y * N + x] - cl.d1[y * N + x] < 0.9 ? sh[0] : null);
}

/** Command. Gravel: many small pebbles, each a flat tone with a lit top-left edge, a slight warm or cool tint. */
export function gravel(t, c, r) {
  const cl = cells(r, 4), sh = tones(c, FIVE), pebble = Array.from({length: 16}, () => ({tone: 1 + ri(r, 2), tint: r() - 0.5}));
  const lv = Uint8Array.from(cl.id, id => pebble[id].tone);
  emboss(t, cl.id, sh, lv);
  t.each((x, y) => {
    const i = y * N + x, p = pebble[cl.id[i]];
    if (cl.d2[i] - cl.d1[i] < 0.8) return sh[1];
    return mix(t.get(x, y), p.tint > 0 ? [168, 132, 100] : [104, 116, 140], Math.abs(p.tint) * 0.2);
  });
}

/** Command. Deepstone: dark bluish rock with thin pale veins. */
export function deepstone(t, c, r) {
  const s = grain(t, r, c, {bands: BANDS_ROCK, std: STONE_STD}), f = fbm(r, OCT_SOFT);
  t.each((x, y) => Math.abs(f[y * N + x] - 0.5) < 0.03 ? s.sh[5] : null);
  nudge(t, r, s, 4, -2);
}

/** Command. Basalt: dark grey, finer and calmer than stone, with two vertical column cracks. */
export function basalt(t, c, r) {
  const s = grain(t, r, c, {bands: [0.1, 0.34, 0.56], std: 6, dir: 0.3});
  for (let i = 0; i < 2; i++) {
    const x = ri(r, N), y = ri(r, N), len = 5 + ri(r, 4);
    for (let k = 0; k < len; k++) { t.set(x + (k > 4 ? 1 : 0), y + k, s.sh[0]); t.set(x + 1 + (k > 4 ? 1 : 0), y + k, s.sh[4]); }
  }
  nudge(t, r, s, 4, 2);
}

/** Command. Chalk: pale and soft fine grain, with a few faint strata dashes. */
export function chalk(t, c, r) {
  const s = grain(t, r, c, {std: 4.5, dir: -0.2});
  for (let i = 0; i < 3; i++) { const x = ri(r, N), y = ri(r, N); for (let k = 0; k < 5; k++) t.set(x + k, y, s.sh[1]); }
  nudge(t, r, s, 5, -2);
}

/** Command. Slate: horizontal layers with a few light flakes. */
export function slate(t, c, r) {
  const s = grain(t, r, c, {bands: [0.18, 0.4, 0.42], std: STONE_STD, dir: -0.65});
  for (let i = 0; i < 4; i++) { const x = ri(r, N), y = ri(r, N), len = 2 + ri(r, 3); for (let k = 0; k < len; k++) t.set(x + k, y, s.sh[5]); }
}

/** Command. Rust rock: warm stone with pale vertical streaks. */
export function rustrock(t, c, r) {
  const s = grain(t, r, c, {bands: BANDS_ROCK, std: STONE_STD, dir: 0.4}), f = fbm(r, [[4, 2, 1], [8, 4, 0.5]]);
  t.each((x, y) => f[y * N + x] > 0.72 ? s.sh[5] : null);
  chips(t, r, s.sh[1], s.sh[4], 1);
}

/** Command. Mesa band rock: horizontal bands, strong direction, soft contrast. */
export function mesa(t, c, r) {
  grain(t, r, c, {bands: [0.24, 0.42, 0.34], std: STONE_STD, dir: -0.8});
}

/** Command. Slagrock: dark crust with thin glowing orange seams. */
export function slagrock(t, c, r) {
  const cl = cells(r, 3), s = surface(t, r, c, {amp: 0.7}), hot = noise(r, 8);
  t.each((x, y) => {
    const i = y * N + x, seam = cl.d2[i] - cl.d1[i];
    if (seam < 0.5) return hot[i] > 0.7 ? [246, 168, 70] : [232, 124, 52];
    return seam < 0.9 ? [150, 66, 42] : null;
  });
}

/** Command. Moss stone: grey stone under green moss. */
export function mossstone(t, c, r) {
  stone(t, baseColor("stone"), r);
  mossOverlay(t, r, c, 0.58);
}

/** Command. Bedrock: dark, tight grain with a few lighter flecks. */
export function bedrock(t, c, r) {
  const s = grain(t, r, c, {bands: [0.12, 0.36, 0.52], std: 7});
  nudge(t, r, s, 6, 2);
}

/** Command. Polished stone: smooth, bevelled edge, a faint diagonal sheen. */
export function polished(t, c, r) {
  const s = surface(t, r, c, {oct: [[2, 2, 1], [4, 4, 0.4]], amp: 0.45});
  t.each((x, y) => y === 0 || x === 0 ? s.sh[2] : y === N - 1 || x === N - 1 ? s.sh[0] : Math.abs(x + y - 12) < 1.5 ? s.sh[2] : null);
}

/** Command. Pillar side: four flutes with a capital and a base. */
export function pillarSide(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => {
    const flute = [3, 2, 1, 1][x & 3], band = y < 2 || y > 13;
    return sh[clamp(band ? 2 + (x & 3 ? 0 : 1) : flute + (g[y * N + x] > 0.85 ? 1 : 0), 0, 4)];
  });
}

/** Command. Pillar top: nested square rings with a carved centre. */
export function pillarTop(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)), ring = d > 6.5 ? 3 : d > 5.5 ? 1 : d > 3.5 ? 2 : d > 2.5 ? 0 : 3;
    return sh[clamp(ring + (g[y * N + x] > 0.9 ? 1 : 0), 0, 4)];
  });
}

/** Flowstone tints of cave limestone: cream, tan and rust mineral bands, and how far a pixel moves toward its band's tint (luminance kept). */
const FLOWSTONE_TINTS = [[226, 212, 180], [200, 172, 130], [184, 126, 90]];
const FLOWSTONE_SHARES = [0.45, 0.22, 0.22, 0.11]; // none, cream, tan, rust
const FLOWSTONE_PULL = 0.5;
/** Damp stain at the end of a drip streak on a stalactite (a little darker than the stone, never a bright pixel: plain rock does not sparkle) and how many streaks a tile has, and how much darker the lowest row of a tip tile is. */
const DRIP_STAIN = [138, 130, 116], DRIPS = 3, TIP_DARKEN = 0.12, TIP_DARKEN_FROM = 12, TIP_DARK = [58, 44, 36];

/** Command. Moves every pixel of a tile toward the tint of its flowstone band (a wavy, vertical band field) keeping its luminance, so the grain survives. */
function flowstoneBands(t, r) {
  const lv = rankLevels(noise(r, 4, 2), FLOWSTONE_SHARES);
  t.each((x, y) => {
    const tint = FLOWSTONE_TINTS[lv[y * N + x] - 1], p = t.get(x, y);
    if (!tint) return null;
    const k = lum(p) / lum(tint);
    return mix(p, tint.map(v => Math.min(255, v * k)), FLOWSTONE_PULL);
  });
}

/**
 * Command. Cave limestone body for stalactites: vertical grain, wavy cream, tan and rust flowstone bands, a few dark drip streaks that end in a damp stain.
 * Wraps vertically, so stacked pieces continue each other.
 */
export function stalactite(t, c, r) {
  const s = grain(t, r, c, {bands: [0.2, 0.4, 0.4], std: STONE_STD, dir: 0.8});
  flowstoneBands(t, r);
  for (let i = 0; i < DRIPS; i++) {
    const x = ri(r, N), y = ri(r, 6), len = 5 + ri(r, 6);
    for (let k = 0; k < len; k++) { t.set(x, y + k, s.sh[1]); t.set(x + 1, y + k, s.sh[5]); }
    t.set(x, y + len, DRIP_STAIN);
  }
}

/** Command. The pointed end of a stalactite: the same limestone, darkening over its lowest rows toward the tip, with a damp stain where it hangs. */
export function stalactiteTip(t, c, r) {
  stalactite(t, c, r);
  t.each((x, y) => y < TIP_DARKEN_FROM ? null : mix(t.get(x, y), TIP_DARK, TIP_DARKEN * (y - TIP_DARKEN_FROM + 1) / (N - TIP_DARKEN_FROM)));
  t.set(7 + ri(r, 3), N - 2, DRIP_STAIN);
}

/** Command. Mite hive: papery nest of round cells, a few glowing a soft orange. */
export function hive(t, c, r) {
  const s = surface(t, r, c, {oct: OCT_SOFT, amp: 0.7});
  [[3, 3], [11, 3], [7, 8], [15, 8], [3, 13], [11, 13]].forEach(([x, y], i) => {
    t.ellipse(x, y, 2.6, 2.4, (nd, dx, dy) => nd > 0.55 ? s.sh[2] : i % 3 === 1 ? (dy > 0 ? [196, 128, 76] : [214, 152, 94]) : s.sh[0]);
  });
}

/* --------------------------------------------------------------------------------------------------------------- brick */

/** Command. A brick or tile wall; the mortar is a plain darker (or for pale walls, lighter) line. */
export function bricks(t, c, r, {rows = ROWS_BLOCK, mortar = shade(c, -0.75), amp = 0.55, rough = 0.5, tone = 0.3} = {}) {
  brickWall(t, r, c, {rows, mortar, amp, rough, tone});
}

/** Command. Moss-covered brick. */
export function mossyBrick(t, c, r) {
  const base = baseColor("stone_brick");
  bricks(t, base, r);
  mossOverlay(t, r, c, 0.6);
}

export const BRICK_LOOKS = {
  rubble_brick: {rows: ROWS_RUBBLE, rough: 0.8, tone: 0.5},
  stone_brick: {rows: ROWS_BLOCK},
  basalt_brick: {rows: ROWS_BRICK, amp: 0.7},
  deep_brick: {rows: ROWS_BLOCK, amp: 0.65},
  chalk_brick: {rows: ROWS_BLOCK, amp: 0.4, rough: 0.4},
  slate_tile: {rows: ROWS_SQUARE, rough: 0.7},
  red_brick: {rows: ROWS_BRICK, tone: 0.2, rough: 0.35, amp: 0.35, mortar: [168, 156, 140]},
  salt_brick: {rows: ROWS_BLOCK, amp: 0.35},
  snow_brick: {rows: ROWS_BLOCK, amp: 0.35, mortar: [170, 190, 212]},
};

/* ---------------------------------------------------------------------------------------------------------------- soil */

/** Command. Dirt: fine warm grain, low contrast, a few lighter pebbles. */
export function dirt(t, c, r) {
  const s = grain(t, r, c, {bands: [0.08, 0.28, 0.64], std: 6.5, dir: 0.15});
  nudge(t, r, s, 5, 2);
}

/** Command. Mud: dark, fine and smooth, a few wet glints. */
export function mud(t, c, r) {
  const s = grain(t, r, c, {std: 4.5});
  for (let i = 0; i < 4; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, s.sh[5]); t.set(x + 1, y, s.sh[4]); }
}

/** Command. Clay: very smooth fine grain close to one tone. */
export function clay(t, c, r) {
  const s = grain(t, r, c, {std: 3.5});
  nudge(t, r, s, 5, 2); nudge(t, r, s, 4, -2);
}

/** Command. Sand: fine bright grain, low contrast, a few lighter and darker grains. */
export function sand(t, c, r) {
  const s = grain(t, r, c, {bands: [0.05, 0.22, 0.73], std: 4.5, dir: -0.2});
  nudge(t, r, s, 5, 2); nudge(t, r, s, 3, -2);
}

/** Command. Salt crust: pale crystals, darker along the edges between them. */
export function salt(t, c, r) {
  const cl = cells(r, 4), sh = tones(c, [-0.4, -0.12, 0.12, 0.38]);
  t.each((x, y) => {
    const i = y * N + x, edge = cl.d2[i] - cl.d1[i] < 0.9;
    return sh[edge ? 0 : 2 + (cl.id[i] % 3 === 0 ? 1 : 0) - (cl.id[i] % 4 === 1 ? 1 : 0)];
  });
}

/** Command. Snow: soft blue-white fine grain at very low contrast, with a few sparkles. */
export function snow(t, c, r) {
  const s = grain(t, r, c, {bands: [0.07, 0.26, 0.67], std: 4});
  nudge(t, r, s, 4, -2); nudge(t, r, s, 3, 2);
}

/** Command. Packed snow: fine grain pressed into thin horizontal layers, a little bluer in contrast than snow. */
export function packedsnow(t, c, r) {
  const s = grain(t, r, c, {bands: [0.06, 0.3, 0.64], std: 5, dir: -0.5});
  for (let i = 0; i < 4; i++) { const x = ri(r, N), y = ri(r, N); for (let k = 0; k < 4; k++) t.set(x + k, y, s.sh[1]); }
}

/** Command. Peat: dark matted fibre. */
export function peat(t, c, r) {
  const s = grain(t, r, c, {bands: [0.1, 0.32, 0.58], std: 6});
  for (let i = 0; i < 6; i++) {
    const x = ri(r, N), y = ri(r, N), horizontal = r() < 0.5, col = r() < 0.5 ? s.sh[4] : s.sh[1];
    for (let k = 0; k < 3; k++) t.set(horizontal ? x + k : x, horizontal ? y : y + k, col);
  }
}

/** Command. Top of a grassy block: fine grain with a lean to vertical blades, low contrast, a few lighter blade tips. */
export function grassTop(t, c, r) {
  const s = grain(t, r, c, {std: GRASS_STD, dir: 0.35});
  for (let i = 0; i < 8; i++) {
    const x = ri(r, N), y = ri(r, N), light = i % 2 === 0;
    t.set(x, y, light ? s.sh[5] : s.sh[1]); t.set(x, y + 1, light ? s.sh[4] : s.sh[2]);
  }
  return s;
}

/**
 * Command. Side of a block with a covered top: dirt below, a ragged fringe of cap colour above.
 *
 * @param {number[]} cap - cap colour (grass, snow, spores)
 * @param {object} o - depth (typical fringe depth in px), drip (extra random drops)
 * @returns {number[][]} the cap tones
 */
export function cappedSide(t, r, cap, {depth = 4, drip = 2} = {}) {
  dirt(t, baseColor("dirt"), r);
  const cover = Array.from({length: N}, () => depth - 1 + ri(r, drip + 1)), sh = tones(cap, [-0.55, 0, 0.42, 0.8]), g = noise(r, 4);
  for (let x = 0; x < N; x++) {
    const h = Math.round((cover[x] * 2 + cover[wrap(x - 1)] + cover[wrap(x + 1)]) / 4);
    for (let y = 0; y <= h; y++) t.set(x, y, y === h ? sh[0] : sh[g[y * N + x] > 0.6 && y < h - 1 ? 2 : 1]);
    if (x % 3) t.set(x, h + 1, shade(t.get(x, h + 1).slice(0, 3), -0.45));
  }
  return sh;
}

/** Command. Grass side: dirt with a green fringe. */
export function grassSide(t, c, r) { cappedSide(t, r, c, {depth: 3}); }

/** Command. Snowy side: dirt with a thick snow cap. */
export function snowdirtSide(t, c, r) { cappedSide(t, r, c, {depth: 5, drip: 3}); }

/** Command. Spore turf top: purple moss with a few pale spore clusters. */
export function sporeturfTop(t, c, r) {
  const s = grassTop(t, c, r);
  for (let i = 0; i < 3; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, shade(c, 0.6)); t.set(x + 1, y, s.sh[5]); t.set(x, y + 1, s.sh[5]); }
}

/** Command. Spore turf side. */
export function sporeturfSide(t, c, r) { cappedSide(t, r, c, {depth: 3, drip: 3}); }

/** Command. Glow turf top: teal moss with a few soft glowing clusters. */
export function glowturfTop(t, c, r) {
  const s = grain(t, r, shade(c, -0.55), {std: GRASS_STD, dir: 0.2});
  for (let i = 0; i < 3; i++) {
    const x = ri(r, N), y = ri(r, N);
    t.set(x, y, shade(c, 0.05)); t.set(x + 1, y, shade(c, -0.3));
  }
  return s;
}

/** Command. Glow turf side. */
export function glowturfSide(t, c, r) {
  cappedSide(t, r, shade(c, -0.5), {depth: 3, drip: 3});
  for (let i = 0; i < 4; i++) { const x = ri(r, N), y = ri(r, 3); t.set(x, y, shade(c, 0.7)); t.set(x, y + 1, c); }
}

/** Command. Bone block side: fibrous cream with two joint lines. */
export function boneSide(t, c, r) {
  const s = grain(t, r, c, {bands: [0.14, 0.4, 0.46], std: STONE_STD - 1, dir: -0.3});
  for (const jy of [0, 8]) for (let x = 0; x < N; x++) { t.set(x, jy, s.sh[1]); t.set(x, jy + 1, s.sh[4]); }
  nudge(t, r, s, 5, -2);
}

/** Command. Rings (log top, stem top, bone top) inside a square rim of bark. */
export function ringTop(t, r, wood, bark) {
  const f = noise(r, 4), sh = tones(wood, [-0.55, -0.2, 0.2, 0.45]), bs = tones(bark, [-0.6, 0, 0.5]), g = noise(r, 8);
  t.each((x, y) => {
    const dx = x - 7.5, dy = y - 7.5, d = Math.hypot(dx, dy), i = y * N + x;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 6.6 || d > 8.4) return bs[g[i] > 0.7 ? 2 : g[i] < 0.25 ? 0 : 1];
    if (d < 1.6) return sh[0];
    return sh[Math.floor(d * 1.15 + f[i] * 1.6) & 1 ? 1 : 2];
  });
}
