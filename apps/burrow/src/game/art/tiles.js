/**
 * Pixel art for blocks and walls: one 16 x 16 tileable texture per pattern, drawn in code. The renderer cuts the shape (rounded corners,
 * outlines, blends) in its shader, so these textures are plain, full squares (spikes and glass keep transparent parts).
 */
import {PixelArt, tileNoise, mix, shade, parseColor} from "./pixel.js";
import {hash2} from "../rng.js";
import {TILE} from "../consts.js";

const WALL_SHADE = 0.28;  // walls are drawn this much darker than the same pattern as a block
const BRICK_ROW = 4;  // px height of a brick row
const CRACK_ONE_IN = 3;  // only this fraction of stone variants has a crack, so repeats are less visible
const BRICK_LEN = 8;  // px length of a brick

/** Pure function. Random per-pixel value 0..1 from coordinates and a seed. @example rnd(1, 2, 3) // 0..1 */
const rnd = (x, y, seed) => (hash2(x, y, seed) % 10000) / 10000;

/** Command. Fill with the base colour and add blotches of the dark and light colours from wrapping noise. */
function blotchy(a, [base, dark, light], seed, scale = 4, threshold = 0.2) {
  const n = tileNoise(seed, scale), n2 = tileNoise(seed + 7, scale * 2);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const v = n((x / TILE) * scale, (y / TILE) * scale) * 0.7 + n2((x / TILE) * scale * 2, (y / TILE) * scale * 2) * 0.3;
    a.px(x, y, v < 0.5 - threshold ? dark : v > 0.5 + threshold ? light : base);
  }
}

/** Command. Scatter small specks of a colour. */
function specks(a, c, seed, count, size = 1) {
  for (let i = 0; i < count; i++) {
    const x = hash2(i, 1, seed) % TILE, y = hash2(i, 2, seed) % TILE;
    a.rect(x, y, size, size, c);
  }
}

const PATTERNS = {
  none() {},
  soil(a, [base, dark, light], seed) {
    a.fill(base);
    specks(a, dark, seed, 22);
    specks(a, light, seed + 1, 12);
    specks(a, dark, seed + 2, 5, 2);
  },
  rock(a, c, seed) {
    blotchy(a, c, seed, 3, 0.24);  // calm: wide soft blotches, so a large cave wall does not shimmer
    const x = hash2(1, 1, seed) % 10 + 3, y = hash2(2, 2, seed) % 10 + 3;  // one crack, blended toward the base so it stays subtle
    const crack = mix(c[0], c[1], 0.6);
    if (hash2(3, 3, seed) % CRACK_ONE_IN === 0) a.line(x, y, x + 3, y + 2, crack).line(x + 3, y + 2, x + 2, y + 5, crack);
    specks(a, mix(c[0], c[2], 0.5), seed + 3, 3);
  },
  sand(a, [base, dark, light], seed) {
    a.fill(base);
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const r = rnd(x, y, seed);
      if (r < 0.14) a.px(x, y, dark); else if (r > 0.9) a.px(x, y, light);
    }
    for (let y = 3; y < TILE; y += 5) for (let x = 0; x < TILE; x++) if (rnd(x, y, seed + 4) < 0.3) a.px(x, y, light);  // ripples
  },
  snow(a, [base, dark, light], seed) {
    a.fill(base);
    specks(a, dark, seed, 16);
    specks(a, light, seed + 1, 8);
    for (let x = 0; x < TILE; x++) if (rnd(x, 0, seed) < 0.5) a.px(x, TILE - 1 - (x % 3 === 0 ? 1 : 0), dark);
  },
  ice(a, [base, dark, light], seed) {
    a.fill(base);
    for (let i = 0; i < 3; i++) { const x = hash2(i, 5, seed) % 12; a.line(x, 0, x + 4, TILE - 1, light); }
    for (let i = 0; i < 2; i++) { const y = hash2(i, 6, seed) % 14 + 1; a.line(0, y, TILE - 1, y + 3 - (i * 5), dark); }
    specks(a, light, seed + 2, 10);
  },
  mud(a, c, seed) { PATTERNS.soil(a, c, seed); },
  cloud(a, [base, dark, light], seed) {
    a.fill(base);
    const n = tileNoise(seed, 4);
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const v = n((x / TILE) * 4, (y / TILE) * 4);
      if (v < 0.35 && y > 8) a.px(x, y, dark); else if (v > 0.65 && y < 8) a.px(x, y, light);
    }
  },
  brick(a, [base, dark, light], seed) {
    a.fill(dark);
    for (let row = 0; row < TILE / BRICK_ROW; row++) {
      const off = (row % 2) * (BRICK_LEN / 2);
      for (let k = -1; k < 3; k++) {
        const x0 = k * BRICK_LEN + off, y0 = row * BRICK_ROW;
        const tone = rnd(k + 9, row, seed);
        const body = tone < 0.33 ? shade(base, -0.06) : tone > 0.66 ? shade(base, 0.06) : base;
        a.rect(x0 + 1, y0 + 1, BRICK_LEN - 1, BRICK_ROW - 1, body);
        a.rect(x0 + 1, y0 + 1, BRICK_LEN - 1, 1, light);
      }
    }
  },
  plank(a, [base, dark, light], seed) {
    a.fill(base);
    for (let row = 0; row < TILE / BRICK_ROW; row++) {
      a.rect(0, row * BRICK_ROW + BRICK_ROW - 1, TILE, 1, dark);
      a.rect(0, row * BRICK_ROW, TILE, 1, light);
      const nail = (hash2(row, 3, seed) % 3) * 5 + 2;
      a.px(nail, row * BRICK_ROW + 1, dark);
      for (let i = 0; i < 3; i++) a.px(hash2(row, i + 10, seed) % TILE, row * BRICK_ROW + 1 + (i % 2), mix(base, dark, 0.35));  // grain
    }
  },
  metal(a, [base, dark, light], seed) {
    a.fill(base);
    a.frame(0, 0, TILE, TILE, dark);
    a.frame(1, 1, TILE - 2, TILE - 2, light);
    for (const [x, y] of [[2, 2], [TILE - 3, 2], [2, TILE - 3], [TILE - 3, TILE - 3]]) { a.px(x, y, dark); }
    a.rect(5, 7, 6, 2, dark);
    a.speckle(seed, 0.05);
  },
  glass(a, [base, dark, light], seed) {
    a.fill(mix(base, "#ffffff", 0.25));
    a.frame(0, 0, TILE, TILE, dark);
    a.line(3, 11, 11, 3, light).line(5, 13, 13, 5, light);
    a.px(2, 2, light);
  },
  hive(a, [base, dark, light], seed) {
    a.fill(base);
    for (let y = 0; y < TILE; y += 8) for (let x = 0; x < TILE; x += 8) {
      a.ellipse(x + 4, y + 4, 3.4, 3.4, dark);
      a.ellipse(x + 4, y + 4, 2.4, 2.4, mix(base, light, 0.5));
      a.ellipse(x + 4, y + 4, 1.2, 1.2, mix(base, dark, 0.35));
    }
    specks(a, light, seed, 5);
  },
  ember(a, c, seed) {
    PATTERNS.rock(a, c, seed);
    const glow = "#ff7a2a";
    for (let i = 0; i < 3; i++) {
      let x = hash2(i, 1, seed) % TILE, y = hash2(i, 2, seed) % TILE;
      for (let s = 0; s < 6; s++) { a.px(x, y, s % 2 ? glow : "#ffb347"); x = (x + (hash2(s, i, seed) % 3) - 1 + TILE) % TILE; y = (y + 1) % TILE; }
    }
  },
  crystal(a, [base, dark, light], seed) {
    a.fill(base);
    for (let i = 0; i < 4; i++) {
      const x = hash2(i, 1, seed) % TILE, y = hash2(i, 2, seed) % TILE;
      a.poly([[x, y], [x + 4, y + 2], [x + 2, y + 6]], i % 2 ? light : dark);
    }
    a.line(0, TILE - 1, TILE - 1, 0, light);
    specks(a, "#ffffff", seed, 3);
  },
  spike(a, [base, dark, light]) {
    a.rect(0, TILE - 4, TILE, 4, dark);
    for (let k = 0; k < 4; k++) a.poly([[k * 4, TILE - 4], [k * 4 + 2, 0], [k * 4 + 4, TILE - 4]], k % 2 ? base : light);
    a.rect(0, TILE - 4, TILE, 1, light);
  },
  ore(a, c, seed, def) {
    PATTERNS[def.host](a, def.c, seed, def);  // the host rock pattern (rock, hive)
    const gem = def.gem, hi = shade(gem, 0.45), lo = shade(gem, -0.35);
    const cluster = (cx, cy, s) => {
      a.rect(cx - 1, cy, 3 + s, 3, gem); a.rect(cx, cy - 1, 2 + s, 5, gem);
      a.px(cx, cy, hi); a.px(cx + 1, cy, hi); a.px(cx + 1 + s, cy + 2, lo); a.px(cx + 2 + s, cy + 2, lo);
    };
    cluster(2 + (hash2(1, 1, seed) % 3), 2 + (hash2(1, 2, seed) % 3), hash2(1, 3, seed) % 2);
    cluster(9 + (hash2(2, 1, seed) % 3), 5 + (hash2(2, 2, seed) % 3), hash2(2, 3, seed) % 2);
    cluster(4 + (hash2(3, 1, seed) % 3), 10 + (hash2(3, 2, seed) % 3), hash2(3, 3, seed) % 2);
  },
};

/** Pure function. Does pattern `name` exist? @example hasPattern("rock") // true */
export const hasPattern = name => name in PATTERNS;

/**
 * Query (draws a new image). One 16 x 16 variant of a block's texture.
 *
 * @param {object} def a TILES entry (pat, c, gem for ores)
 * @param {number} variant 0..3 picks different speck and crack positions
 * @returns {PixelArt} 16 x 16 RGBA
 *
 * @example drawBlockVariant(TILES[T.dirt], 0) // 16 x 16 brown speckled square
 */
export function drawBlockVariant(def, variant) {
  const a = new PixelArt(TILE, TILE);
  if (!PATTERNS[def.pat]) throw new Error(`no pattern "${def.pat}" for tile ${def.key}`);
  const seed = (def.key.length * 977 + def.key.charCodeAt(0) * 131 + variant * 7919) >>> 0;
  PATTERNS[def.pat](a, def.c, seed, def);
  return a;
}

/**
 * Query (draws a new image). One 16 x 16 variant of a wall texture, pre-darkened so it sits behind tiles.
 *
 * @param {object} def a WALLS entry (pat, c)
 * @param {number} variant 0..3
 * @returns {PixelArt}
 *
 * @example drawWallVariant(WALLS[W.stone_wall], 1) // darker stone texture
 */
export function drawWallVariant(def, variant) {
  const a = drawBlockVariant({...def, key: `wall_${def.key}`, gem: "#ffffff"}, variant);
  const k = 1 - WALL_SHADE;
  a.tint([k, k, k]);
  return a;
}

export {parseColor};
