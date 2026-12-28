/**
 * Stage 11: trees, plants and decor. Surface: trees by biome (hazel, rimefir, mire, spindle cactus), tall grass, flowers, herbs; shore: shells and
 * kelp; sky islands: sky trees and flowers; Cinderdeep: ash trees and emberbuds; caves: vines under ledges, moss on stone, giant glowcap
 * mushrooms and small glowcaps in the hollows, frostbells, gloomshade; heart crystals and star crystals in the caverns.
 */
import {T} from "../../data/tiles.js";
import {growTree} from "../trees.js";
import {makeField, NATURAL, SOLID, EDGE_MARGIN} from "./grid.js";
import {putObject} from "./rooms.js";
import {LIQ} from "../../consts.js";

const MEADOW = 1, BOG = 4;  // biome codes of ctx.biomeIdx (see terrain.js)
const FOREST_FREQ = 1 / 90, FOREST_CELL = 8;  // forest density noise
const TREE_MIN_GAP = 5;  // columns between surface trees
const MEADOW_TREE = [0.05, 0.1], FROST_TREE = [0.05, 0.08], BOG_TREE = [0.07, 0.1], DUNE_TREE = 0.018, SKY_TREE = 0.05, ASH_TREE = 0.03;  // [base, extra in dense forest]
const TALLGRASS = 0.35, BOG_GRASS = 0.25, SKY_GRASS = 0.3, FLOWER = 0.06, SKY_FLOWER = 0.1, SUNPETAL = 0.012, MOONBLOOM = 0.003, FROSTBELL = 0.012, BOGCAP = 0.02, EMBERBUD = 0.04;
const SHELL_BEACH = 0.05, SHELL_FLOOR = 0.04, KELP = 0.1, KELP_HEIGHT = [2, 9], KELP_MIN_WATER = 3;
const GROWN_STYLES = [1, 2];  // herb styles: 1 grown, 2 bloom
const VINE_CHANCE = 0.05, MIRE_VINE_CHANCE = 0.1, GLOW_VINE_CHANCE = 0.08, VINE_LEN = [2, 8], MIRE_VINE_LEN = [2, 10];
const VINE_STYLE = {a: 0, b: 1, tip: 2};
const MOSS_SHALLOW = 0.14, MOSS_DEEP = 0.05, MOSS_SHALLOW_BACK = 80;  // moss chance on exposed stone (meadow and bog caves); rows below the cavern line that count as shallow
const SMALL_GLOWCAP = 0.22, GIANT_GLOWCAP = 0.05, GLOW_STEM = [3, 9], MIN_GLOW_STEM = 2, GLOW_CAP_H = 3, GLOW_CAP_HALF = 2, GLOW_MOONBLOOM = 0.006;
const CAVE_FROSTBELL = 0.012, GLOOMSHADE = 0.003, GLOOMSHADE_BACK = 100;
const HEART_PER_TILES = 120000, STAR_PER_TILES = 250000, CRYSTAL_TRIES = 600, CRYSTAL_SEARCH = 40, SKY_STAR_CRYSTALS = 4;
const HEART_BAND = [0.4, 0.86], STAR_BAND = [0.38, 0.62];  // crystals appear in these fractions of the world height

/** Query. Is (x, y) an empty cell (no tile, no liquid)? */
const free = (ctx, x, y) => x >= 0 && y >= 0 && x < ctx.W && y < ctx.H && ctx.tile[y * ctx.W + x] === 0 && ctx.liq[y * ctx.W + x] === 0;

/** Command. Put a one-cell plant with style `style` at (x, y) if the cell is free. Returns true if placed. */
function plant(ctx, x, y, key, style = 0) {
  if (!free(ctx, x, y)) return false;
  putObject(ctx, x, y, key, style);
  return true;
}

/** Command. Hang a vine of `len` cells below (x, y) (the first free cell under a ceiling): alternating a/b styles with a tip. */
function hangVine(ctx, x, y, key, len) {
  let n = 0;
  while (n < len && free(ctx, x, y + n)) n++;
  for (let k = 0; k < n; k++) putObject(ctx, x, y + k, key, k === n - 1 ? VINE_STYLE.tip : k % 2 ? VINE_STYLE.b : VINE_STYLE.a);
}

/** Command. Raise a giant glowcap: a stem of glowcap_stem cells and a 5 x 3 cap whose bottom centre sits on the stem top. Shortens the stem to fit. */
function growGlowcap(ctx, rnd, x, floorY) {
  for (let h = rnd.int(...GLOW_STEM); h >= MIN_GLOW_STEM; h--) {
    let ok = true;
    for (let k = 1; k <= h && ok; k++) ok = free(ctx, x, floorY - k);
    for (let y = floorY - h - GLOW_CAP_H; y < floorY - h && ok; y++) for (let cx = x - GLOW_CAP_HALF; cx <= x + GLOW_CAP_HALF && ok; cx++) ok = free(ctx, cx, y);
    if (!ok) continue;
    for (let k = 1; k <= h; k++) putObject(ctx, x, floorY - k, "glowcap_stem");
    putObject(ctx, x - GLOW_CAP_HALF, floorY - h - GLOW_CAP_H, "glowcap_cap");
    return true;
  }
  return false;
}

/** Command. Surface plants and trees on top of every column, plus shore shells and kelp. */
function surfacePass(ctx, rnd) {
  const {W, ground, tile, liq, world} = ctx, ocean = ctx.ocean;
  const forest = makeField(ctx.fractalFor("flora", 2, "forest"), W, 1, FOREST_CELL, FOREST_FREQ, FOREST_FREQ);
  const tick = ctx.ticker(W);
  let lastTree = -TREE_MIN_GAP;
  for (let x = EDGE_MARGIN + 1; x < W - EDGE_MARGIN - 1; x++) {
    tick(x);
    const g = ground[x], y = g - 1, top = tile[g * W + x], dense = Math.max(0, forest.sample(x, 0)), inOcean = x < ocean.left || x > ocean.right;
    if (inOcean || liq[y * W + x] !== 0) {
      if (liq[y * W + x] === LIQ.WATER && top === T.sand) underwater(ctx, rnd, x, g);
      continue;
    }
    if (tile[y * W + x] !== 0) continue;
    const treeAt = (kind, p) => {
      if (x - lastTree < TREE_MIN_GAP || !rnd.chance(p[0] + p[1] * dense) || !growTree(world, x, y, kind, rnd)) return false;
      lastTree = x;
      return true;
    };
    if (top === T.grass) {
      if (treeAt("hazel", MEADOW_TREE)) continue;
      const u = rnd.next();
      if (u < TALLGRASS) plant(ctx, x, y, "tallgrass", rnd.int(0, 3));
      else if (u < TALLGRASS + FLOWER) plant(ctx, x, y, "flower", rnd.int(0, 3));
      else if (u < TALLGRASS + FLOWER + SUNPETAL) plant(ctx, x, y, "herb_sunpetal", rnd.pick(GROWN_STYLES));
      else if (u < TALLGRASS + FLOWER + SUNPETAL + MOONBLOOM) plant(ctx, x, y, "herb_moonbloom", rnd.pick(GROWN_STYLES));
    } else if (top === T.snow) {
      if (treeAt("rimefir", FROST_TREE)) continue;
      if (rnd.chance(FROSTBELL)) plant(ctx, x, y, "herb_frostbell", rnd.pick(GROWN_STYLES));
    } else if (top === T.mire_grass) {
      if (treeAt("mire", BOG_TREE)) continue;
      const u = rnd.next();
      if (u < BOG_GRASS) plant(ctx, x, y, "tallgrass", rnd.int(0, 3));
      else if (u < BOG_GRASS + BOGCAP) plant(ctx, x, y, "herb_bogcap", rnd.pick(GROWN_STYLES));
    } else if (top === T.sand && ctx.biomeIdx[x] === 2) {
      if (treeAt("spindle", [DUNE_TREE, 0])) continue;
    } else if (top === T.sand) {
      if (rnd.chance(SHELL_BEACH)) plant(ctx, x, y, "shell", rnd.int(0, 3));
    }
  }
}

/** Command. Shells and kelp on the sea floor under water at column x (floor row g). */
function underwater(ctx, rnd, x, g) {
  let depth = 0;
  while (depth < ctx.H && ctx.liq[(g - 1 - depth) * ctx.W + x] === LIQ.WATER && ctx.tile[(g - 1 - depth) * ctx.W + x] === 0) depth++;
  if (rnd.chance(SHELL_FLOOR)) { putObject(ctx, x, g - 1, "shell", rnd.int(0, 3)); return; }
  if (depth < KELP_MIN_WATER || !rnd.chance(KELP)) return;
  const len = Math.min(rnd.int(...KELP_HEIGHT), depth - 1);
  for (let k = 0; k < len; k++) putObject(ctx, x, g - 1 - k, "kelp", k === len - 1 ? VINE_STYLE.tip : k % 2 ? VINE_STYLE.b : VINE_STYLE.a);
}

/** Command. Sky islands: sky trees, grass and flowers on the grass tops. */
function skyPass(ctx, rnd) {
  const {W, tile, world} = ctx;
  let lastTree = -TREE_MIN_GAP * 2;
  for (const isl of ctx.meta.skyIslands) {
    for (let x = isl.x; x < isl.x + isl.w; x++) {
      let y = isl.y - 2;
      while (y < isl.y + isl.h && tile[y * W + x] === 0) y++;
      if (tile[y * W + x] !== T.grass || !free(ctx, x, y - 1)) continue;
      if (x - lastTree > TREE_MIN_GAP && rnd.chance(SKY_TREE) && growTree(world, x, y - 1, "sky", rnd)) { lastTree = x; continue; }
      const u = rnd.next();
      if (u < SKY_GRASS) plant(ctx, x, y - 1, "tallgrass", rnd.int(0, 3));
      else if (u < SKY_GRASS + SKY_FLOWER) plant(ctx, x, y - 1, "flower", rnd.int(0, 3));
    }
  }
}

/** Command. Cinderdeep ash floors: dead ash trees and emberbuds. */
function ashPass(ctx, rnd) {
  const {W, H, tile, world, layers} = ctx;
  for (let x = EDGE_MARGIN + 1; x < W - EDGE_MARGIN - 1; x++) {
    let lastTree = -TREE_MIN_GAP;
    for (let y = layers.cinder; y < H - 2; y++) {
      if (tile[y * W + x] !== T.ash || !free(ctx, x, y - 1)) continue;
      if (x - lastTree > TREE_MIN_GAP && rnd.chance(ASH_TREE) && growTree(world, x, y - 1, "ash", rnd)) lastTree = x;
      else if (rnd.chance(EMBERBUD)) plant(ctx, x, y - 1, "herb_emberbud", rnd.pick(GROWN_STYLES));
    }
  }
}

/** Command. Cave decor on every exposed natural block between the surface and Cinderdeep. */
function cavePass(ctx, rnd) {
  const {W, tile, ground, layers} = ctx, tick = ctx.ticker(W);
  for (let x = EDGE_MARGIN + 1; x < W - EDGE_MARGIN - 1; x++) {
    tick(x);
    const wet = ctx.biomeIdx[x] === MEADOW || ctx.biomeIdx[x] === BOG;
    for (let y = ground[x]; y < layers.cinder - 2; y++) {
      const i = y * W + x, t = tile[i];
      if (!NATURAL[t]) continue;
      const above = tile[i - W] === 0 && ctx.liq[i - W] === 0, below = tile[i + W] === 0 && ctx.liq[i + W] === 0;
      if (above) {
        if (t === T.glowcap_mud) {
          const u = rnd.next();
          if (u < GIANT_GLOWCAP) growGlowcap(ctx, rnd, x, y);
          else if (u < GIANT_GLOWCAP + SMALL_GLOWCAP) plant(ctx, x, y - 1, "small_glowcap", rnd.int(0, 3));
          else if (u < GIANT_GLOWCAP + SMALL_GLOWCAP + GLOW_MOONBLOOM) plant(ctx, x, y - 1, "herb_moonbloom", rnd.pick(GROWN_STYLES));
        } else if (t === T.snow && y > layers.cavern) { if (rnd.chance(CAVE_FROSTBELL)) plant(ctx, x, y - 1, "herb_frostbell", rnd.pick(GROWN_STYLES)); }
        else if ((t === T.stone || t === T.deepstone) && y > layers.cavern + GLOOMSHADE_BACK && rnd.chance(GLOOMSHADE)) plant(ctx, x, y - 1, "herb_gloomshade", rnd.pick(GROWN_STYLES));
      }
      if (below) {
        if (t === T.mud || t === T.mire_grass || t === T.clay && ctx.biomeIdx[x] === BOG) { if (rnd.chance(MIRE_VINE_CHANCE)) hangVine(ctx, x, y + 1, "mire_vine", rnd.int(...MIRE_VINE_LEN)); }
        else if (t === T.dirt || t === T.grass || t === T.clay || t === T.moss_stone) { if (rnd.chance(VINE_CHANCE)) hangVine(ctx, x, y + 1, "vine", rnd.int(...VINE_LEN)); }
        else if (t === T.glowmoss && rnd.chance(GLOW_VINE_CHANCE)) hangVine(ctx, x, y + 1, "vine", rnd.int(...VINE_LEN));
      }
      if (t === T.stone && wet && (above || below || tile[i - 1] === 0 || tile[i + 1] === 0) && rnd.chance(y < layers.cavern + MOSS_SHALLOW_BACK ? MOSS_SHALLOW : MOSS_DEEP)) tile[i] = T.moss_stone;
    }
  }
}

/** Command. Place `count` 2 x 2 crystals of `key` on cave floors between the two height fractions. Returns how many were placed. */
function crystalPass(ctx, rnd, key, count, band) {
  const {W, H, world, tile} = ctx;
  let placed = 0;
  for (let n = 0; n < count * CRYSTAL_TRIES && placed < count; n++) {
    const x = rnd.int(EDGE_MARGIN + 2, W - EDGE_MARGIN - 3), y = rnd.int(Math.round(band[0] * H), Math.round(band[1] * H));
    if (tile[y * W + x] !== 0 || ctx.liq[y * W + x] !== 0) continue;
    let f = y;
    while (f < y + CRYSTAL_SEARCH && f < H - 1 && tile[f * W + x] === 0) f++;
    if (!SOLID[tile[f * W + x]] || !world.canPlaceObject(x, f - 2, key)) continue;
    putObject(ctx, x, f - 2, key);
    placed++;
  }
  return placed;
}

/** Command. A few star crystals on sky islands (mana without a long descent). */
function skyStars(ctx, rnd) {
  const islands = ctx.meta.skyIslands;
  for (let n = 0, placed = 0; n < islands.length * 4 && placed < SKY_STAR_CRYSTALS && islands.length; n++) {
    const isl = islands[rnd.int(0, islands.length - 1)], x = isl.x + rnd.int(2, isl.w - 3);
    let y = isl.y - 2;
    while (y < isl.y + isl.h && ctx.tile[y * ctx.W + x] === 0) y++;
    if (ctx.world.canPlaceObject(x, y - 2, "starcrystal")) { putObject(ctx, x, y - 2, "starcrystal"); placed++; }
  }
}

/** Command. Stage entry point. */
export function runFlora(ctx) {
  const rnd = ctx.rngFor("flora"), area = ctx.W * ctx.H;
  surfacePass(ctx, rnd);
  ctx.progress(0.35);
  skyPass(ctx, rnd);
  ashPass(ctx, rnd);
  ctx.progress(0.5);
  cavePass(ctx, rnd);
  ctx.progress(0.9);
  ctx.crystals = {hearts: crystalPass(ctx, rnd, "heartcrystal", Math.max(1, Math.floor(area / HEART_PER_TILES)), HEART_BAND),
    stars: crystalPass(ctx, rnd, "starcrystal", Math.max(1, Math.floor(area / STAR_PER_TILES)), STAR_BAND)};
  skyStars(ctx, rnd);
}
