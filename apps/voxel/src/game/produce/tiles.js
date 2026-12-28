/**
 * Tile art of the produce blocks: watermelon rind and ends, pumpkin ribs and top, hay bale, furrowed soil, and the crop plants
 * (wheat sprout, young wheat, ripe wheat, cabbage head, tall sunflower). 16 x 16 each. `produceTileRecipes()` plugs into
 * textures/recipes.js; `PRODUCE_CUTOUT` joins the cutout set in textures.js (every pixel of those is alpha 0 or 255).
 * Colour rule: one hue family per thing (green rind with darker green stripes, orange pumpkin, straw gold), no pure black or white.
 */
import {N, noise, ri, tones} from "../textures/core.js";

/** Cutout plant tiles. */
export const PRODUCE_CUTOUT = new Set(["wheat_sprout", "wheat_young", "wheat_ripe", "cabbage_head", "sunflower_tall"]);

/** Base colours. */
const RIND = [84, 150, 62], SCAR = [200, 182, 116];
const PUMPKIN = [224, 124, 38], STEM = [104, 122, 56];
const STRAW = [206, 178, 104], TWINE = [128, 90, 52];
const SOIL = [104, 76, 50];
const BLADE = [96, 158, 64], WHEAT_GOLD = [226, 184, 78], WHEAT_STALK = [190, 160, 72];
const CABBAGE = [110, 164, 80], CABBAGE_HEART = [170, 210, 124];
const PETAL = [238, 192, 42], DISK = [94, 60, 32];

/** Tone ramp shared by the painters: darkest, shadow, base, light. */
const FOUR = [-0.5, -0.22, 0, 0.26];
/** Watermelon: stripes per tile edge (16 px / 3 = 5.33 px period, so the stripes wrap), and the share of each period that is dark. */
const STRIPES = 3, STRIPE_FROM = 0.3, STRIPE_TO = 0.7, STRIPE_CORE_FROM = 0.4, STRIPE_CORE_TO = 0.6;
/** Pumpkin: ribs across a side face, radial grooves on the top. */
const RIB_PERIOD = 4, TOP_SECTORS = 8;
/** Hay twine columns (px) and the lengths of a straw run (px). */
const TWINE_AT = [4, 11], RUN_MIN = 3, RUN_SPAN = 4;

/**
 * Pure function. Stripe level of a rind pixel: 0 light rind, 1 stripe edge, 2 stripe core. `u` is the coordinate across the stripes,
 * `wave` a small wobble in px (stripes of a melon are wavy, not ruled).
 *
 * @example stripeLevel(0, 0) // 0
 * @example stripeLevel(2, 0) // 2 (2 / 5.33 = 0.375 is a stripe edge; 3 is the core)
 */
export function stripeLevel(u, wave) {
  const p = ((((u + wave) % N) + N) % N) / (N / STRIPES), f = p - Math.floor(p);
  if (f > STRIPE_CORE_FROM && f < STRIPE_CORE_TO) return 2;
  return f > STRIPE_FROM && f < STRIPE_TO ? 1 : 0;
}

/** Command. Watermelon rind: light green with wavy dark stripes. `across` says which axis the stripes cross (rows: stripes run along x). */
const melonRind = across => (t, c, r) => {
  const sh = tones(RIND, FOUR), g = noise(r, 8);
  t.each((x, y) => {
    const u = across === "rows" ? y : x, v = across === "rows" ? x : y;
    const lvl = stripeLevel(u, Math.round(Math.sin(v * 0.75)));
    const speck = g[y * N + x] > 0.86 ? 1 : 0;
    return lvl === 2 ? sh[0] : lvl === 1 ? sh[1] : sh[2 + speck];
  });
};

/** Command. Watermelon end: six radial wedges (three dark stripes) around a pale blossom scar. Centre fits the end cap of the box (z 4..12, y 1..8). */
function melonPole(t, c, r) {
  const sh = tones(RIND, FOUR), CX = 8, CY = 10.5, SCAR_R = 1.4, WEDGES = 2 * STRIPES;
  void c; void r;
  t.each((x, y) => {
    const dx = x + 0.5 - CX, dy = y + 0.5 - CY, d = Math.hypot(dx, dy);
    if (d < SCAR_R) return SCAR;
    const wedge = Math.floor((Math.atan2(dy, dx) / (2 * Math.PI) + 0.5) * WEDGES);
    return wedge % 2 === 0 ? sh[0] : sh[2];
  });
}

/** Command. Pumpkin side: four rounded ribs with dark grooves between them. */
function pumpkinSide(t, c, r) {
  const sh = tones(PUMPKIN, FOUR), g = noise(r, 8);
  t.each((x, y) => {
    const rib = x % RIB_PERIOD;
    const tone = rib === 0 ? 0 : rib === 1 ? 3 : rib === 2 ? 2 : 1;
    return sh[g[y * N + x] > 0.9 ? Math.max(0, tone - 1) : tone];
  });
}

/** Command. Pumpkin top: grooves fan out from the stem in eight wedges, a dark ring where the stem sits. */
function pumpkinTop(t, c, r) {
  const sh = tones(PUMPKIN, FOUR), stem = tones(STEM, FOUR), STEM_R = 2.2, CENTRE = N / 2;
  void c; void r;
  t.each((x, y) => {
    const dx = x + 0.5 - CENTRE, dy = y + 0.5 - CENTRE, d = Math.hypot(dx, dy);
    if (d < STEM_R) return stem[1];
    const s = (Math.atan2(dy, dx) / (2 * Math.PI) + 0.5) * TOP_SECTORS, f = s - Math.floor(s);
    return f < 0.14 ? sh[0] : f < 0.35 ? sh[3] : f < 0.8 ? sh[2] : sh[1];
  });
}

/** Command. Pumpkin stem: a ridged green-brown stalk. */
function pumpkinStem(t, c, r) {
  const sh = tones(STEM, FOUR), g = noise(r, 8);
  t.each((x, y) => sh[(x + (g[y * N + x] > 0.8 ? 1 : 0)) % 3 === 0 ? 1 : 2]);
  void c;
}

/**
 * Command. Hay side: rows of straw runs in three tones, two twine bands. `across` is "rows" (strands run along x, twine in columns) or
 * "cols" (strands run along y, twine in rows).
 */
const haySide = across => (t, c, r) => {
  const sh = tones(STRAW, FOUR), tw = tones(TWINE, FOUR), lines = Array.from({length: N}, () => []);
  void c;
  for (const line of lines) for (let x = 0, tone = ri(r, 4); x < N; x += RUN_MIN + ri(r, RUN_SPAN), tone = ri(r, 4)) line.push([x, tone]);
  const toneAt = (u, v) => { let tone = 2; for (const [from, tn] of lines[v]) if (from <= u) tone = tn; return [1, 2, 2, 3][tone]; };
  t.each((x, y) => {
    const u = across === "rows" ? x : y, v = across === "rows" ? y : x;
    if (TWINE_AT.includes(u)) return tw[v % 4 === 0 ? 1 : 2];
    if (TWINE_AT.includes(u - 1)) return sh[0];
    return sh[toneAt(u, v)];
  });
};

/** Command. Hay end: rings of straw around the centre, the outermost ring ragged. */
function hayEnd(t, c, r) {
  const sh = tones(STRAW, FOUR), g = noise(r, 8), HALF = N / 2, HEART = 2, RING_W = 1.5;
  void c;
  t.each((x, y) => {
    const dx = Math.abs(x + 0.5 - HALF), dy = Math.abs(y + 0.5 - HALF), ring = Math.max(dx, dy, (dx + dy) * 0.75);
    const wobble = g[y * N + x] > 0.7 ? 1 : 0;
    if (ring < HEART) return sh[3];
    return sh[(Math.floor(ring / RING_W) + wobble) % 2 === 0 ? 2 : 1];
  });
}

/** Command. Furrowed soil: rows of ridge and trough along x, a few clods. */
function tilledTop(t, c, r) {
  const sh = tones(SOIL, FOUR), g = noise(r, 8), ROWS = 4;
  void c;
  t.each((x, y) => {
    const tone = [0, 1, 3, 2][y % ROWS];
    return sh[g[y * N + x] > 0.9 ? Math.min(3, tone + 1) : g[y * N + x] < 0.08 ? Math.max(0, tone - 1) : tone];
  });
}

/** Command. A blade of grass or grain: a stalk from the bottom row up `h` px at column x, one pixel wider at the foot. */
function blade(t, x, h, sh) {
  for (let k = 0; k < h; k++) t.set(x, N - 1 - k, k < h / 3 ? sh[1] : sh[2]);
  t.set(x, N - h, sh[3]);
}

/** Command. Wheat sprout: a few short green blades. */
function wheatSprout(t) {
  const sh = tones(BLADE, FOUR);
  [[3, 3], [5, 4], [8, 3], [10, 5], [12, 3]].forEach(([x, h]) => blade(t, x, h, sh));
}

/** Command. Young wheat: a dense stand of tall green blades, no heads yet. */
function wheatYoung(t) {
  const sh = tones(BLADE, FOUR);
  [[1, 6], [3, 8], [5, 7], [7, 9], [9, 8], [11, 9], [13, 7], [14, 6]].forEach(([x, h]) => blade(t, x, h, sh));
}

/** Command. Ripe wheat: five golden stalks with a pair of leaves, each topped by a two pixel wide grain ear and a thin awn. */
function wheatRipe(t) {
  const stalk = tones(WHEAT_STALK, FOUR), ear = tones(WHEAT_GOLD, FOUR), leaf = tones(BLADE, FOUR);
  const EAR_H = 5, AWN_H = 2, STALKS = [[2, 12], [5, 14], [8, 11], [11, 14], [14, 12]];
  for (const [x, h] of STALKS) {
    for (let k = 0; k < h - EAR_H; k++) t.set(x, N - 1 - k, k % 3 ? stalk[2] : stalk[1]);
    for (let k = 0; k < EAR_H; k++) {
      const y = N - 1 - (h - EAR_H) - k;
      t.set(x, y, k % 2 ? ear[2] : ear[3]); t.set(x + 1, y, k % 2 ? ear[1] : ear[2]);
    }
    for (let k = 0; k < AWN_H; k++) t.set(x, N - h - 1 - k, ear[3]);
  }
  for (const [x, y] of [[3, 12], [4, 11], [6, 13], [7, 12], [9, 12], [10, 11], [12, 13], [13, 12]]) t.set(x, y, leaf[1]);
}

/** Command. Cabbage head: ruffled outer leaves round a pale tight heart, veins running up the leaves. */
function cabbageHead(t) {
  const sh = tones(CABBAGE, FOUR), heart = tones(CABBAGE_HEART, FOUR);
  t.ellipse(8, 12, 7, 4, (nd, dx, dy) => nd > 0.78 ? sh[0] : Math.abs(dx) < 0.6 && dy < 1 ? sh[3] : (Math.floor(dx * 1.2) + Math.floor(dy)) % 3 === 0 ? sh[1] : sh[2]);
  t.ellipse(8, 11, 4.5, 3.6, (nd, dx, dy) => nd > 0.7 ? sh[1] : dx < -1 && dy < 0 ? heart[3] : Math.abs(dx) < 0.7 ? heart[1] : heart[2]);
}

/** Command. Tall sunflower: stem with two leaves, a big face of yellow petals round a brown seed disk. */
function sunflowerTall(t) {
  const stalk = tones(BLADE, FOUR), petal = tones(PETAL, FOUR), disk = tones(DISK, FOUR), CX = 8, CY = 4, PETAL_R = 4.4, TEETH = 8, TOOTH = 0.9, DISK_R = 2.3;
  for (let y = 7; y < N; y++) t.set(7, y, y % 3 ? stalk[2] : stalk[1]);
  for (const [x, y] of [[6, 11], [5, 10], [4, 10], [3, 9]]) t.set(x, y, stalk[2]);
  for (const [x, y] of [[8, 13], [9, 12], [10, 12], [11, 11]]) t.set(x, y, stalk[3]);
  t.each((x, y) => {
    const dx = x + 0.5 - CX, dy = y + 0.5 - CY, d = Math.hypot(dx, dy), edge = PETAL_R + TOOTH * Math.cos(Math.atan2(dy, dx) * TEETH);
    if (d < DISK_R) return (x + y) % 3 === 0 ? disk[3] : disk[1];
    return d < edge ? petal[(x + y) % 4 === 0 ? 1 : 2] : null;
  });
}

/** Query. Tile name to painter for the produce tiles. */
export function produceTileRecipes() {
  return {
    melon_rind: melonRind("rows"), melon_rind_v: melonRind("cols"), melon_pole: melonPole,
    pumpkin_side: pumpkinSide, pumpkin_top: pumpkinTop, pumpkin_stem: pumpkinStem,
    hay_side: haySide("rows"), hay_side_v: haySide("cols"), hay_end: hayEnd, tilled_top: tilledTop,
    wheat_sprout: wheatSprout, wheat_young: wheatYoung, wheat_ripe: wheatRipe, cabbage_head: cabbageHead, sunflower_tall: sunflowerTall,
  };
}
