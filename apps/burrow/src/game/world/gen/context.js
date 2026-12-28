/**
 * Shared generation context: the world, its typed arrays, depth layers, per-stage seeded random sources and progress reporting.
 * Every stage receives the same `ctx`. Stage-private randomness comes from `ctx.rngFor(stageName)`, so editing one stage never reshuffles the others.
 */
import {World} from "../world.js";
import {SIZES, BAND} from "../../consts.js";
import {hashString, rng} from "../../rng.js";
import {makeNoise, fractal} from "../../noise.js";

const REFERENCE_HEIGHT = 1200;  // the Standard height; vertical feature sizes scale by height / REFERENCE_HEIGHT
const SOIL_MEAN_DEPTH = 30;  // average depth where soil gives way to stone (layers.dirt = surface + this)
const PROGRESS_STEPS = 24;  // default number of progress calls a stage makes

/**
 * Pure function. Depth bands in tile rows for a world height.
 * @example layersFor(1200) // {sky0: 48, sky1: 192, surface: 324, dirt: 354, cavern: 456, deep: 960, cinder: 1032}
 */
export function layersFor(H) {
  const at = f => Math.round(f * H);
  return {sky0: at(BAND.skyTop), sky1: at(BAND.skyBottom), surface: at(BAND.surface), dirt: at(BAND.surface) + SOIL_MEAN_DEPTH,
    cavern: at(BAND.dirtBottom), deep: at(BAND.cavernBottom), cinder: at(BAND.deepBottom)};
}

/** Pure function. 32-bit sub-seed of a stage: `hashString(name) ^ seed`. @example stageSeed(7, "caves") // same number every run */
export const stageSeed = (seed, name) => (hashString(name) ^ seed) >>> 0;

/**
 * Command. Build the context (allocates the World).
 * @param {{seed: number, width: number, height: number, stageCount: number, onProgress?: Function}} options
 */
export function makeContext({seed, width, height, stageCount, onProgress}) {
  const world = new World(width, height, seed);
  const layers = layersFor(height);
  const ctx = {
    world, seed, W: width, H: height, layers,
    vscale: height / REFERENCE_HEIGHT,  // vertical feature scale
    tile: world.tile, wall: world.wall, liq: world.liq, liqType: world.liqType, shape: world.shape, frame: world.frame,
    meta: world.meta,
    ground: new Int16Array(width),  // top solid y per column, owned by the terrain stage, refreshed by polish
    ponds: [], reserved: [], chestSpots: [], cavePoints: [],
    stageIndex: 0, stageCount, stageLabel: "",
    rngFor: name => rng(stageSeed(seed, name)),
    noiseFor: (name, salt = "") => makeNoise(stageSeed(seed, name + salt)),
    fractalFor: (name, octaves, salt = "") => fractal(stageSeed(seed, name + salt), octaves),
    /** Command. Report progress of the running stage (fraction 0..1). */
    progress: f => { if (onProgress) onProgress(ctx.stageIndex, stageCount, ctx.stageLabel, f); },
    /** Pure-ish. Returns `tick(i)`; call it with the loop index and it reports progress `steps` times over `total` iterations. */
    ticker: (total, steps = PROGRESS_STEPS) => {
      const every = Math.max(1, Math.floor(total / steps));
      return i => { if (i % every === 0) ctx.progress(Math.min(1, i / total)); };
    },
  };
  return ctx;
}

/** Pure function. Resolve world dimensions from options. @example sizeFrom("tiny") // {w: 1400, h: 700} */
export function sizeFrom(size, width, height) {
  const preset = SIZES[size];
  if (!preset) throw new Error("generateWorld: unknown size '" + size + "'");
  return {w: width ?? preset.w, h: height ?? preset.h};
}
