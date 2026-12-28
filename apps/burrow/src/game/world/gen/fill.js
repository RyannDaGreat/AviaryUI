/**
 * Stage 2: fill layers. Turns the height map into soil, rock and background walls.
 * Soil per biome (grass over dirt, snow over frozen stone, sand over hardsand over sandstone, mire grass over mud), stone below,
 * deepstone in the Glimmerdeep, blobs of dirt/clay/ice mixed in, soil types blending across biome borders.
 */
import {T, W as WALL} from "../../data/tiles.js";
import {hash2} from "../../rng.js";
import {makeField} from "./grid.js";

const WALL_DEPTH = 5;  // walls start this many tiles below the surface (so the open sky is never shaded by walls)
const JITTER_SPAN = 4;  // soil/rock boundaries are dithered by +-JITTER_SPAN/2 tiles per cell: a soft blend instead of a hard line
const BLOB_CELL = 6;  // coarse grid step of the blob fields
const MIX_FREQ = 1 / 14, DIRT_FREQ = 1 / 24, CLAY_FREQ = 1 / 12, ICE_FREQ = 1 / 14, STONE_FREQ = 1 / 18;  // blob sizes (1 / wavelength in tiles)
const DIRT_BLOB_DEPTH = 6;  // dirt/mud blobs reach this far below the cavern layer line
const DEEP_JITTER = 4;  // rows of random ragged edge on the deepstone boundary
const STRATA_AMP = 22, STRATA_FREQ = 1 / 55;  // the soil/cavern layer line wanders this many rows up and down, over this wavelength (1 / tiles)
const COL_NOISE_FREQ = 0.035;  // per-column soil depth variation
const ICE_BLOB_MIN = 0.4, DIRT_BLOB_MIN = 0.35, CLAY_BLOB_MIN = 0.55, STONE_BLOB_MIN = 0.55, ICE_WALL_DEPTH = 30;

const SHORE = 0, MEADOW = 1, DUNES = 2, FROST = 3, BOG = 4;
const DIRT_WALL = [WALL.sandstone_wall, WALL.dirt_wall, WALL.sandstone_wall, WALL.snow_wall, WALL.mud_wall];

/** Command. Stage entry point. */
export function runFill(ctx) {
  const {W, H, tile, wall, ground, layers} = ctx;
  const seed = ctx.seed & 0xffff;
  const colNoise = ctx.noiseFor("fill", "col");
  const fieldOf = (salt, freq) => makeField(ctx.fractalFor("fill", 2, salt), W, H, BLOB_CELL, freq, freq);
  const mixField = fieldOf("mix", MIX_FREQ), dirtField = fieldOf("dirt", DIRT_FREQ), clayField = fieldOf("clay", CLAY_FREQ);
  const iceField = fieldOf("ice", ICE_FREQ), stoneField = fieldOf("stone", STONE_FREQ), strataField = fieldOf("strata", STRATA_FREQ);
  const tick = ctx.ticker(W);

  /** Query. Rock under the soil at row y (stone, deepstone below the Glimmerdeep line with a ragged edge). */
  const rock = (y, h) => (y + (h % (2 * DEEP_JITTER + 1)) - DEEP_JITTER >= layers.deep ? T.deepstone : T.stone);

  for (let x = 0; x < W; x++) {
    tick(x);
    const g = ground[x], cv = 0.5 + 0.5 * colNoise(x * COL_NOISE_FREQ, 0.5);
    const main = ctx.biomeIdx[x], alt = ctx.altIdx[x], mix = ctx.mix[x];
    for (let y = g; y < H; y++) {
      const h = hash2(x, y, seed), d = y - g, dd = d + (h & (JITTER_SPAN - 1)) - JITTER_SPAN / 2 + 0.5;
      const b = mix > 0 && (mixField.sample(x, y) + 1) * 0.5 < mix ? alt : main;
      const cavernY = layers.cavern + STRATA_AMP * strataField.sample(x, y), shallow = y < cavernY + DIRT_BLOB_DEPTH;
      let id;
      switch (b) {
        case SHORE: id = dd < 14 + 6 * cv ? T.sand : y < cavernY ? T.sandstone : rock(y, h >>> 8); break;
        case MEADOW:
          if (d === 0) id = T.grass;
          else if (dd > 6 && dd < 40 && stoneField.sample(x, y) > STONE_BLOB_MIN) id = T.stone;
          else if (dd < 14 + 22 * cv) id = clayField.sample(x, y) > CLAY_BLOB_MIN ? T.clay : T.dirt;
          else id = shallow && dirtField.sample(x, y) > DIRT_BLOB_MIN ? T.dirt : rock(y, h >>> 8);
          break;
        case DUNES: {
          const sandTh = 14 + 10 * cv, hardTh = sandTh + 22 + 10 * cv;
          id = dd < sandTh ? T.sand : dd < hardTh ? T.hardsand : y < cavernY ? (stoneField.sample(x, y) > STONE_BLOB_MIN ? T.hardsand : T.sandstone) : rock(y, h >>> 8);
          break;
        }
        case FROST:
          if (dd < 9 + 8 * cv) id = T.snow;
          else if (y < cavernY) id = iceField.sample(x, y) > ICE_BLOB_MIN ? T.ice : dirtField.sample(x, y) > DIRT_BLOB_MIN ? T.snow : T.frozen_stone;
          else id = rock(y, h >>> 8);
          break;
        default:  // BOG
          if (d === 0) id = T.mire_grass;
          else if (dd < 24 + 16 * cv) id = clayField.sample(x, y) > CLAY_BLOB_MIN ? T.clay : T.mud;
          else id = shallow && dirtField.sample(x, y) > DIRT_BLOB_MIN ? T.mud : rock(y, h >>> 8);
      }
      const i = y * W + x;
      tile[i] = id;
      if (d >= WALL_DEPTH + ((h >>> 4) & 3)) {
        const edge = ((h >>> 12) & 15) - 8;  // ragged wall layer borders
        wall[i] = y >= layers.cinder ? WALL.ash_wall : y + edge >= layers.deep ? WALL.deep_wall
          : y + edge < cavernY ? (b === FROST && d > ICE_WALL_DEPTH ? WALL.ice_wall : DIRT_WALL[b]) : WALL.stone_wall;
      }
    }
  }
}
