/**
 * Stage 13: spawn and polish. Smooths one-step ledges into slopes and lone bumps into half blocks (surface and caves), picks the spawn
 * (flat meadow ground, three free air cells above), and writes `meta.surface` (y of the top solid tile of every column below the sky band)
 * and `meta.spawn`. Shapes are never put on tiles that support or touch objects; decorative plants above a smoothed block are removed.
 */
import {TILES, T} from "../../data/tiles.js";
import {SHAPE} from "../../consts.js";
import {hash2} from "../../rng.js";
import {NATURAL, SOLID, EDGE_MARGIN} from "./grid.js";
import {repairWalkway} from "./walk.js";

const CAVE_SLOPE_CHANCE = 0.75;  // share of cave ledges that get smoothed (surface ledges always do)
const SURFACE_BAND = 6;  // cells this close under the surface count as surface (always smoothed)
const SPAWN_AIR_CELLS = 3;  // free air cells above the spawn standing cell, including it
const SPAWN_SEARCH = 200;  // columns searched on each side of the planned spawn column
const SPAWN_FLAT = 1;  // spawn column and its neighbours may differ by this much in height

/** Decor plants (tall grass, flowers, shells, vines, kelp) can be deleted when a block under them is reshaped; trees, herbs and objects cannot. */
const DECOR = Uint8Array.from(TILES, t => (t.kind === "plant" && t.tags?.includes("decor") ? 1 : 0));

/**
 * Pure function. Shape for a solid block from its surroundings; SHAPE.FULL when no shape fits.
 * u, d, l, r: the neighbour above, below, left, right is open. Floor cases need the block under it solid, ceiling cases the block above:
 * `dlSolid` etc. are the diagonal neighbours (down-left ...) being solid, `urOpen` etc. being open.
 * @example slopeFor({u: true, d: false, l: true, r: false, dlSolid: true, urOpen: true}) // SHAPE.SLOPE_R
 */
export function slopeFor(n) {
  if (n.u && !n.d) {
    if (n.l && n.r) return SHAPE.HALF;
    if (n.l && !n.r && n.dlSolid && n.urOpen) return SHAPE.SLOPE_R;
    if (n.r && !n.l && n.drSolid && n.ulOpen) return SHAPE.SLOPE_L;
  }
  if (n.d && !n.u) {
    if (n.l && !n.r && n.ulSolid && n.drOpen) return SHAPE.SLOPE_CR;
    if (n.r && !n.l && n.urSolid && n.dlOpen) return SHAPE.SLOPE_CL;
  }
  return SHAPE.FULL;
}

/** Command. Smooth ledges and bumps over the whole world. Returns how many cells were reshaped. */
function smooth(ctx) {
  const {W, H, tile, shape, ground} = ctx;
  const open = j => tile[j] === 0 || DECOR[tile[j]] === 1;  // air or a deletable decor plant; any other object blocks smoothing
  const solid = j => SOLID[tile[j]] === 1;
  let count = 0;
  const tick = ctx.ticker(H);
  for (let y = 1; y < H - 1; y++) {
    tick(y);
    for (let x = EDGE_MARGIN + 1; x < W - EDGE_MARGIN - 1; x++) {
      const i = y * W + x;
      if (!NATURAL[tile[i]] || shape[i] !== SHAPE.FULL) continue;
      const u = open(i - W), d = open(i + W);
      if (u === d || (u && !solid(i + W)) || (d && !solid(i - W))) continue;
      const kind = slopeFor({u, d, l: open(i - 1), r: open(i + 1), dlSolid: solid(i + W - 1), drSolid: solid(i + W + 1), ulSolid: solid(i - W - 1), urSolid: solid(i - W + 1),
        urOpen: open(i - W + 1), ulOpen: open(i - W - 1), drOpen: open(i + W + 1), dlOpen: open(i + W - 1)});
      if (kind === SHAPE.FULL) continue;
      if (y > ground[x] + SURFACE_BAND && hash2(x, y, 55) / 4294967296 > CAVE_SLOPE_CHANCE) continue;
      if (u && tile[i - W] !== 0) { tile[i - W] = 0; ctx.frame[i - W] = 0; }  // decor plant on top of a reshaped block
      shape[i] = kind;
      count++;
    }
  }
  return count;
}

/** Query. Spawn column: flat meadow grass near the planned column with SPAWN_AIR_CELLS clear cells above it and its neighbours (only decor plants allowed). */
function findSpawnColumn(ctx) {
  const {W, tile, ground, liq} = ctx;
  const clear = (x, y) => tile[y * W + x] === 0 || DECOR[tile[y * W + x]] === 1;
  for (let off = 0; off < SPAWN_SEARCH; off++) for (const x of off === 0 ? [ctx.spawnX] : [ctx.spawnX - off, ctx.spawnX + off]) {
    const g = ground[x];
    if (tile[g * W + x] !== T.grass || Math.abs(ground[x - 1] - g) > SPAWN_FLAT || Math.abs(ground[x + 1] - g) > SPAWN_FLAT) continue;
    let ok = true;
    for (let dx = -1; dx <= 1 && ok; dx++) for (let k = 1; k <= SPAWN_AIR_CELLS + 1 && ok; k++) ok = clear(x + dx, g - k) && liq[(g - k) * W + x + dx] === 0;
    if (ok) return x;
  }
  throw new Error("polish: no spawn column near x=" + ctx.spawnX);
}

/** Command. Stage entry point. */
export function runPolish(ctx) {
  const {W, tile, layers, meta} = ctx;
  meta.flags.walkwayRaised = repairWalkway(ctx, ctx.spawnX);
  for (let x = 0; x < W; x++) {  // top solid per column below the sky band (the terrain, not the sky islands)
    let y = layers.sky1;
    while (y < ctx.H && !SOLID[tile[y * W + x]]) y++;
    ctx.ground[x] = y;
  }
  ctx.progress(0.1);
  const sx = findSpawnColumn(ctx), g = ctx.ground[sx];
  for (let dx = -1; dx <= 1; dx++) for (let k = 1; k <= SPAWN_AIR_CELLS + 1; k++) {
    const i = (g - k) * W + sx + dx;
    tile[i] = 0; ctx.frame[i] = 0;
  }
  meta.spawn = {x: sx, y: g - 1};
  meta.flags.reshaped = smooth(ctx);
  meta.surface = Array.from(ctx.ground);
}
