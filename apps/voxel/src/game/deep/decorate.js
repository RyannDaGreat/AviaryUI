/**
 * Decorations of the deep layers, grown into a painted window (paint.js) from the shape mask (shape.js). The layers only decorate their PLAIN background; the
 * rest is a region biome's SIGNATURE (biomes/regions.js), grown where the cell lies in that biome at any depth (owner msg 282i: "not how Terraria works"):
 * - background of the Flooded Deep: stone drips (formations/gen.js), seaweed and kelp on lake beds, teal crystal buds as the accent; mine timber, rails and lanterns.
 * - background of the Basalt Deep and the underworld: ember lilies on dry floors and ash.
 * - signature "forest" / "spores" (Glowcap Forest, Spore Maze): spore grass, glow bells, glowcaps, danglers on turf; the forest adds giant fungus (fungus.js) and mushroom trees (biomes2/worldgen.js).
 * - signature "flooded" / "dripstone" (Drowned Galleries, Dripstone Grove, Still Cenote): the Flooded Deep's drips, seaweed and kelp, many times thicker in a grove.
 *
 * Slab independence: every decision reads only the shape mask (a pure function of position) and seeded rolls of the cell, and the window
 * reaches DEEP_PAD blocks beyond the slab on both sides, more than any decoration is tall, so a slab sees every decoration that reaches it.
 * Things that scan for room look at most SCAN_MAX blocks, which also stays inside the window.
 */
import {ID, blocks} from "../blocks.js";
import {CS, colIndex} from "../constants.js";
import {hash3, rand01, rng} from "../noise.js";
import {mushroomTree, moonTreeKind} from "../biomes2/worldgen.js";
import {columnContext as formationContext, growCluster} from "../formations/gen.js";
import {AREA, FEATURES, ctxIndex} from "./column.js";
import {AIR, WATER, isSolidCode, maskIndex} from "./shape.js";
import {layerAt} from "./paint.js";
import {mineFitting, mineStyle, MINE_TOP, MINE_STEP, MINE_LEVELS} from "./mine.js";
import {deepLunch} from "../vignettes/worlds.js";
import {giantFungus, GIANT_HEIGHT} from "./fungus.js";
import {biomeOf} from "./biomes/index.js";
import {CAMPS} from "./folk/camps.js";
import {growCamps} from "./folk/site.js";

/** The longest look for room up or down from a cell (blocks); see the file header. */
export const SCAN_MAX = 30;
const FLOODED = 0, BASALT = 3, UNDERWORLD = 4;
/** Flooded Deep chances per cell: stone drips from a ceiling and from a floor, and on a lake bed seaweed, kelp and teal buds (cumulative). A Dripstone Grove has DRIP_GROVE times the drips. */
const DRIP_DOWN = 0.035, DRIP_UP = 0.022, DRIP_LONGEST = 6, BED = {seaweed: 0.06, kelp: 0.09, teal: 0.115}, KELP_LONGEST = 6, DRIP_GROVE = 4;
/** Glowcap Deep: ground cover shares on turf (cumulative), danglers from a ceiling, small mushrooms per floor cell. */
const COVER = {grass: 0.28, bell: 0.34, cap: 0.38}, DANGLER = 0.035, DANGLER_LONGEST = 5, SMALL_SHROOM = 0.012;
/** Giants: the least air over a floor for one (blocks), the share of storey floors at the giant spot that grow one, and the head room kept under the roof. */
const GIANT_AIR = 14, GIANT_CHANCE = 0.75, GIANT_HEADROOM = 3;
/** Mushroom trees of the middle storey: least air (blocks), and the chance per floor at their spot. */
const TREE_AIR = 9, TREE_CHANCE = 0.6;
/** Share of the moonTreeKind roll range that picks the tall, bulb and twin kinds (the small kind starts above it). */
const TREE_KINDS = 0.7;
/** Ember lilies per dry floor cell of the Basalt Deep and per ash cell of the underworld. */
const LILY_BASALT = 0.015, LILY_ASH = 0.03;
/** Hash salts. */
const SALT = {roll: 6101, roll2: 6102, rnd: 6103, giant: 6105, tree: 6106};
const FEATURE = {mine: FEATURES.indexOf("mine")};

/**
 * Command. Grows the decorations of a window into its painted blocks `w` (index colIndex(x, y - wy0, z)).
 *
 * @param {{seed: number}} D @param {object} ctx - column context @param {Uint8Array} mask @param {Uint16Array} w
 * @param {number} wy0 @param {number} wy1
 * @param {Uint8Array|null} [bio] - biome codes of the mask cells (shape.js classify), or null when no biome reaches the window
 * @param {object[]} [spawns] - creature spawn records the decorations report (the cave folk camps: folk/site.js); the same record may come from two windows
 */
export function decorate(D, ctx, mask, w, wy0, wy1, bio = null, spawns = []) {
  const WH = wy1 - wy0, seed = D.seed, {x0, z0} = ctx;
  const code = (x, y, z) => y < wy0 || y >= wy1 ? -1 : mask[maskIndex(x, y, z, wy0)];
  /** The biome record of a window cell, or null (none, or no biome reaches the window). */
  const biome = (x, y, z) => bio && y >= wy0 && y < wy1 ? biomeOf(bio[maskIndex(x, y, z, wy0)]) : null;
  /** The signature of the region at a window cell ("crystal", "forest", ...), or null: plain background, or a biome without one. */
  const signature = (x, y, z) => biome(x, y, z)?.signature ?? null;
  const env = {seed, era: D.era, ctx, w, wy0, wy1, WH, code, biome, signature, x0, z0, spawns, fctx: formationContext(w, colIndex, CS, WH)};
  growFungus(env);
  if (bio) for (const b of biomesIn(bio)) { b.decorateColumn?.(env); if (CAMPS[b.id] && !CAMPS[b.id].fixed) growCamps(env, b); }
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const k = ctxIndex(x, z), wx = x0 + x, wz = z0 + z, mine = ctx.feature[FLOODED * AREA + k] === FEATURE.mine;
    for (let y = wy0 + 1; y < wy1 - 1; y++) {
      const c = code(x, y, z);
      if (isSolidCode(c)) { if (mine && nearMineLevel(y) && !biome(x, y, z)?.minesOut?.(env, x, z)) mineTimber(env, x, y, z, wx, wz); continue; }
      const l = layerAt(ctx, k, y), below = code(x, y - 1, z), above = code(x, y + 1, z);
      const floor = isSolidCode(below), ceil = isSolidCode(above), r = rand01(hash3(seed + SALT.roll, wx, y, wz)), b = biome(x, y, z);
      if (b) { if (b.decorate) b.decorate(env, {x, y, z, wx, wz, c, floor, ceil, r, l}); if (!b.keepLayer && !b.signature) continue; }
      const cell = {x, y, z, wx, wz, c, floor, ceil, r, k, mine: mine && !b?.minesOut?.(env, x, z)}; // a biome's `minesOut(env, x, z)` clears the mine fittings from its own columns (the show cave's hall)
      switch (b?.signature) {
        case "forest": case "spores": glowcap(env, cell); break;
        case "flooded": flooded(env, cell, 1); break;
        case "dripstone": { const drips = b.dripScale ? b.dripScale(env, cell) : DRIP_GROVE; if (drips >= 0) flooded(env, cell, drips); break; } // a record's `dripScale` sets the drips per cell; negative grows nothing
        default: background(env, l, cell);
      }
    }
  }
}

/**
 * Command. The plain background of a layer (a cell with no biome, or in one that keeps the layer's): the Flooded Deep's drips, seaweed and kelp, and ember lilies
 * on dry basalt and ash. Nothing else: the crystals, fungus and the rest of the old layer looks are region signatures now.
 *
 * @param {number} l - layer index @param {object} cell - {x, y, z, wx, wz, c, floor, ceil, r, k, mine}
 */
function background(env, l, cell) {
  if (l === FLOODED) { flooded(env, cell, 1); return; }
  const {x, y, z, c, floor, r} = cell, {w, wy0} = env;
  if (c !== AIR || !floor || w[colIndex(x, y - wy0, z)] !== 0) return;
  const under = w[colIndex(x, y - 1 - wy0, z)];
  if ((l === BASALT && under === ID.basalt && r < LILY_BASALT) || (l === UNDERWORLD && under === ID.ash && r < LILY_ASH)) w[colIndex(x, y - wy0, z)] = ID.flower_emberlily;
}

/** Pure function. The distinct biome records whose codes appear in a biome mask. @example biomesIn(new Uint8Array(4)) // [] */
export function biomesIn(bio) {
  const seen = new Set();
  for (let i = 0; i < bio.length; i++) if (bio[i]) seen.add(bio[i]);
  return [...seen].map(biomeOf);
}

/** Pure function. Whether y is at or next to the height of a mine level (where timber can stand). @example nearMineLevel(MINE_TOP) // true @example nearMineLevel(MINE_TOP + 10) // false */
export function nearMineLevel(y) {
  const d = MINE_TOP - y + 1, n = Math.floor(d / MINE_STEP);
  return y <= MINE_TOP + 4 && n < MINE_LEVELS && n >= 0 && ((d % MINE_STEP) + MINE_STEP) % MINE_STEP <= 5;
}

/** Command. A mine post or beam into the rock cell (x, y, z) when the plan has one there; a rail, lantern or crate into the air cells of the gallery. */
function mineTimber(env, x, y, z, wx, wz) {
  const f = mineFitting(env.seed, wx, y, wz), stone = mineStyle(env.seed, wx, wz) === "stone"; // the stone mine frames its galleries in brick
  if (f === "post") env.w[colIndex(x, y - env.wy0, z)] = stone ? ID.stone_brick : ID.oak_log;
  else if (f === "beam") env.w[colIndex(x, y - env.wy0, z)] = stone ? ID.stone_brick : ID.oak_planks;
}

/** Command. One cell of a flooded region or of the Flooded Deep's background; `drips` times the usual drips. */
function flooded(env, {x, y, z, wx, wz, c, floor, ceil, r, mine}, drips) {
  const {w, wy0, seed} = env, i = colIndex(x, y - wy0, z);
  if (w[i] !== 0 && c === AIR) return;
  if (mine) {
    const lunch = c === AIR ? deepLunch(seed, wx, y, wz) : null; // a miner's lunch: a crate, a thermos on it, a lantern beside it (vignettes/worlds.js)
    if (lunch === "mug") { if (isSolidCode(env.code(x, y - 2, z))) w[i] = ID.goods_mugs; return; } // only over a crate that has a floor to stand on
    if (lunch && floor) { w[i] = lunch === "crate" ? ID.crate : ID.lantern; return; }
    const f = mineFitting(seed, wx, y, wz);
    if (f && c === AIR) {
      if ((f === "rail_x" || f === "rail_z" || f === "crate") && floor) { w[i] = f === "crate" ? ID.crate : ID[`mine_${f}`]; return; }
      if (f === "ladder") { w[i] = ID.ladder_w; return; } // facing west, away from the rock it stands against on the east
      if ((f === "strongbox" || f === "campfire") && floor) { w[i] = f === "strongbox" ? ID.bandit_strongbox : ID.campfire; return; }
      if (f === "lantern" && ceil) { w[i] = ID.hang_lantern; return; }
    }
  }
  if (c === WATER && floor) {
    if (r < BED.seaweed) w[i] = ID.seaweed;
    else if (r < BED.kelp) { const n = 1 + Math.floor(rand01(hash3(seed + SALT.roll2, wx, y, wz)) * KELP_LONGEST); for (let k = 0; k < n && env.code(x, y + k, z) === WATER; k++) w[colIndex(x, y + k - wy0, z)] = ID.kelp; }
    else if (r < BED.teal) w[i] = ID["xtal_teal_bud~wet"]; // in water: the waterlogged twin
    return;
  }
  if (c !== AIR) return;
  const ly = y - wy0, fctx = env.fctx;
  const down = DRIP_DOWN * drips, up = DRIP_UP * drips;
  if (ceil && r < down) growCluster(fctx, x, ly, z, {material: "stone", down: true, length: 1 + Math.floor(r / down * DRIP_LONGEST), rnd: rng(hash3(seed + SALT.rnd, wx, y, wz))});
  else if (floor && r > 1 - up) growCluster(fctx, x, ly, z, {material: "stone", down: false, length: 1 + Math.floor((1 - r) / up * DRIP_LONGEST), rnd: rng(hash3(seed + SALT.rnd, wx, y, wz))});
}

/** Command. One cell of a glowing-turf region: ground cover on turf, danglers from a ceiling, now and then a small mushroom. */
function glowcap(env, {x, y, z, wx, wz, c, floor, ceil, r}) {
  const {w, wy0, seed} = env, ly = y - wy0, i = colIndex(x, ly, z);
  if (c !== AIR || w[i] !== 0) return;
  if (floor) {
    const under = w[colIndex(x, ly - 1, z)];
    if (under !== ID.moonturf && under !== ID.glowturf) return;
    if (r < COVER.grass) w[i] = ID.sporegrass; else if (r < COVER.bell) w[i] = ID.lumbell; else if (r < COVER.cap) w[i] = ID.glowcap;
    else if (r > 1 - SMALL_SHROOM && x >= 2 && x <= CS - 3 && z >= 2 && z <= CS - 3) stamp(env, mushroomTree("moon_small", rng(hash3(seed + SALT.tree, wx, y, wz))), x, y, z);
  } else if (ceil && r < DANGLER) {
    const n = 1 + Math.floor(rand01(hash3(seed + SALT.roll2, wx, y, wz)) * DANGLER_LONGEST);
    for (let k = 0; k < n && env.code(x, y - k, z) === AIR && w[colIndex(x, ly - k, z)] === 0; k++) w[colIndex(x, ly - k, z)] = ID.dangler;
  }
}

/**
 * Command. The tall fungus of the Glowcap Forest regions: at one spot of the column (near its middle, so a cap of radius 7 stays inside)
 * a giant on each storey floor with room, and at a second spot a mushroom tree. Both only on turf floors inside a "forest" region.
 */
function growFungus(env) {
  const {seed, x0, z0} = env, cx = x0 / CS, cz = z0 / CS;
  const spot = (salt, lo, span) => { const h = hash3(seed + salt, cx, 0, cz); return [lo + (h % span), lo + ((h >>> 8) % span)]; };
  const [gx, gz] = spot(SALT.giant, 7, 2), [tx, tz] = spot(SALT.tree, 4, 8);
  forEachFloor(env, gx, gz, GIANT_AIR, (y, air) => {
    const h = hash3(seed + SALT.giant, x0 + gx, y, z0 + gz);
    if (rand01(h) >= GIANT_CHANCE) return;
    const height = Math.min(air - GIANT_HEADROOM - 3, GIANT_HEIGHT[0] + (h >>> 8) % (GIANT_HEIGHT[1] - GIANT_HEIGHT[0] + 1));
    if (height >= GIANT_HEIGHT[0]) stamp(env, giantFungus(height, (h >>> 4) % 3), gx, y, gz);
  });
  if (Math.abs(tx - gx) + Math.abs(tz - gz) > 4) forEachFloor(env, tx, tz, TREE_AIR, y => {
    const h = hash3(seed + SALT.tree, x0 + tx, y, z0 + tz);
    const rnd = rng(h);
    if (rnd() < TREE_CHANCE) stamp(env, mushroomTree(moonTreeKind(rnd() * TREE_KINDS), rnd), tx, y, tz);
  });
}

/**
 * Command (calls `grow`). Calls grow(y, air) for every turf floor of a Glowcap Forest in the column (x, z) of the window that has at least
 * `least` blocks of air over it (air counted up to SCAN_MAX).
 */
function forEachFloor(env, x, z, least, grow) {
  const {code, wy0, wy1, w} = env;
  for (let y = wy0 + 1; y < wy1; y++) {
    if (code(x, y, z) !== AIR || !isSolidCode(code(x, y - 1, z)) || env.signature(x, y, z) !== "forest") continue;
    const under = w[colIndex(x, y - 1 - wy0, z)];
    if (under !== ID.moonturf && under !== ID.glowturf) continue;
    let air = 0;
    while (air < SCAN_MAX && code(x, y + air, z) === AIR) air++;
    if (air >= least) grow(y, air);
  }
}

/** Command. Writes cells `[dx, dy, dz, id, leaf]` with the foot at local (x, y, z) into the window: inside the column and window, into air (or into plants for a stem). */
function stamp(env, cells, x, y, z) {
  const {w, wy0, WH} = env;
  for (const [dx, dy, dz, id, leaf] of cells) {
    const lx = x + dx, ly = y + dy - wy0, lz = z + dz;
    if (lx < 0 || lx >= CS || lz < 0 || lz >= CS || ly < 1 || ly >= WH - 1) continue;
    const i = colIndex(lx, ly, lz), here = w[i];
    if (here === 0 || (!leaf && blocks[here].replaceable && !blocks[here].liquid)) w[i] = id;
  }
}
