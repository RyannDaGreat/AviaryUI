/**
 * Stage 5: ore veins by depth. Copper and ferrite shallow, silvane and aurel in the middle and deep, coal scattered through the soil and stone,
 * gems from amethyst (shallow) to diamond (Glimmerdeep). Biome ores (hivesteel, rimesteel, emberite) are placed by their own stages with `scatterVeins`.
 */
import {T} from "../../data/tiles.js";
import {hostSet, EDGE_MARGIN} from "./grid.js";

const MILLION = 1e6;
const SOIL_AND_STONE = ["stone", "dirt", "clay", "deepstone", "sandstone", "mud"];
const STONE_ONLY = ["stone", "deepstone"];
const THICKEN_CHANCE = 0.4;  // chance that a vein cell also fills a neighbour, so veins are two cells wide in places
const VEIN_DRIFT = 0.7;  // how strongly a vein follows its direction versus wobbling

// Ore table: y range as fractions of world height, density = veins per million cells of the band, size = cells per vein.
const ORES = [
  {tile: "copper_ore", from: 0.29, to: 0.58, density: 150, size: [7, 15], host: SOIL_AND_STONE},
  {tile: "ferrite_ore", from: 0.34, to: 0.66, density: 100, size: [6, 13], host: SOIL_AND_STONE},
  {tile: "silvane_ore", from: 0.5, to: 0.84, density: 85, size: [6, 12], host: STONE_ONLY},
  {tile: "aurel_ore", from: 0.62, to: 0.86, density: 66, size: [5, 11], host: STONE_ONLY},
  {tile: "coal", from: 0.31, to: 0.84, density: 85, size: [5, 12], host: SOIL_AND_STONE},
  {tile: "amethyst_gem", from: 0.38, to: 0.62, density: 34, size: [3, 7], host: STONE_ONLY},
  {tile: "topaz_gem", from: 0.42, to: 0.66, density: 20, size: [3, 7], host: STONE_ONLY},
  {tile: "sapphire_gem", from: 0.5, to: 0.72, density: 18, size: [3, 7], host: STONE_ONLY},
  {tile: "emerald_gem", from: 0.52, to: 0.74, density: 18, size: [3, 7], host: STONE_ONLY},
  {tile: "ruby_gem", from: 0.64, to: 0.84, density: 15, size: [3, 7], host: STONE_ONLY},
  {tile: "diamond_gem", from: 0.72, to: 0.86, density: 13, size: [3, 7], host: STONE_ONLY},
];

/** Command. Grow one vein of `id` from (x, y): a drifting random walk that only replaces cells in the host set. Returns the number of cells changed. */
export function growVein(ctx, rnd, x, y, size, id, host) {
  const {W, H, tile} = ctx;
  let px = x, py = y, changed = 0;
  const vx = rnd.range(-1, 1), vy = rnd.range(-1, 1);
  for (let s = 0; s < size; s++) {
    const ix = Math.round(px), iy = Math.round(py);
    if (ix < EDGE_MARGIN || ix >= W - EDGE_MARGIN || iy < 0 || iy >= H) break;
    const i = iy * W + ix;
    if (host[tile[i]]) { tile[i] = id; changed++; }
    if (rnd.chance(THICKEN_CHANCE)) {
      const j = i + (rnd.chance(0.5) ? 1 : W);
      if (j < W * H && host[tile[j]]) { tile[j] = id; changed++; }
    }
    px += vx * VEIN_DRIFT + rnd.range(-1, 1);
    py += vy * VEIN_DRIFT + rnd.range(-1, 1);
  }
  return changed;
}

/**
 * Command. Scatter `count` veins of a tile inside a rectangle. Returns the number of cells changed.
 * @param {number[]} size [min, max] cells per vein
 */
export function scatterVeins(ctx, rnd, tileKey, host, count, rect, size) {
  let changed = 0;
  for (let n = 0; n < count; n++) {
    changed += growVein(ctx, rnd, rnd.int(rect.x0, rect.x1), rnd.int(rect.y0, rect.y1), rnd.int(size[0], size[1]), T[tileKey], host);
  }
  return changed;
}

/** Command. Stage entry point. */
export function runOres(ctx) {
  const rnd = ctx.rngFor("ores"), {W, H} = ctx;
  ORES.forEach((ore, k) => {
    ctx.progress(k / ORES.length);
    const y0 = Math.round(ore.from * H), y1 = Math.round(ore.to * H);
    const count = Math.round(((W * (y1 - y0)) / MILLION) * ore.density);
    scatterVeins(ctx, rnd, ore.tile, hostSet(ore.host), count, {x0: EDGE_MARGIN, x1: W - EDGE_MARGIN - 1, y0, y1}, ore.size);
  });
}
