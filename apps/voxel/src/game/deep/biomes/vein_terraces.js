/**
 * Vein Terraces (owner msg 301: "make each one special"): an ancient open-pit mine in the Crystal Depths, in a cavern with a dome roof. Hot water once filled the cracks with metal, in layers, and
 * long ago people dug down after it.
 *
 *  - The pit: round the middle of the lens the floor steps down in rings (vein_geom.js), each riser a stratum of ore: iron at the top, then copper, silver, and gold at the bottom. A ramp climbs
 *    each ring, and the ramps turn round the pit like a spiral road. The plateau round the rim is the old surface.
 *  - The Motherlode: in the bottom a giant gold nugget, taller than a house, gleaming (gold blocks give light), so it shows from the rim.
 *  - The old excavation: six timber scaffolds round the nugget with ladders and platforms, a catwalk between them with lanterns on the posts, and a bridge to the top of the nugget. Part of it has rotted.
 *  - Its creatures are the orebeetle, the packrat, the ledge goat, and the rockjaw (bestiary/underground/rockjaw.js), which eats gold nuggets.
 *
 * Shape class H (per-column plan, then compares per cell). Every decoration is a pure function of the cell and the plan (decorate.js slab independence).
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {smoothstep} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AREA, AIR, ROCK, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, rimEase, spanRoom} from "./kit.js";
import {put} from "./nook_props.js";
import {lensMiddle} from "./silk_geom.js";
import {PIT, PIT_RADIUS, PLATEAU, pitFloor, roofOf, inNugget, scaffoldAt, rotted} from "./vein_geom.js";

/** Blocks over which the cavern eases to nothing at the lens rim, and the scale (blocks) and height (blocks) of the lumps in the plateau. */
const RIM_EDGE = 24, LUMP_SCALE = 30, LUMP_HEIGHT = 2.2;
/** Blocks over which the plateau's lumps fade in past the pit's rim. */
const LUMP_FADE = 12;
/** Rock kept under the floor and over the roof, so the province's own caves do not open into the cavern. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** The least headroom (blocks) a floor keeps under the roof. */
const MIN_HEADROOM = 9;
/** A column farther than NUGGET_REACH blocks from the middle holds no nugget (its widest lump reaches 12 blocks); one farther than SCAFFOLD_REACH holds no scaffold (the towers' ring and their size). */
const NUGGET_REACH = 14, SCAFFOLD_REACH = 22;
/** Ore strata of the risers, from the bottom up (each PIT.riser blocks high); above the last the iron goes on. A thin streak of the next stratum's ore crosses each. */
const STRATA = ["gold_ore", "gold_ore", "silver_ore", "copper_ore", "copper_ore", "iron_ore"];
/** The row of a stratum that holds the streak, the row that is bare rock between strata, and the share of the other rows' cells that are ore. */
const STREAK_ROW = 2, GAP_ROW = PIT.riser - 1, BAND_FILL = 0.82;
/** The strata dip: they rise and fall by up to this many blocks across the walls (waves per block east and south). */
const DIP = 2, DIP_WAVE = [0.11, 0.07];
/** Chance that a side cell is lodestone (a rare dark vein), that a floor cell is gravel (else plain deepstone), that a floor cell near the nugget has spilled gold ore, and that a floor cell grows ore lichen. */
const LODESTONE = 0.012, FLOOR_GRAVEL = 0.35, SPILL = 0.07, LICHEN = 0.06;
/** Chance per floor cell of a miner's lamp left burning on the pit's floors (about one in three hundred cells). */
const LAMP = 0.0035;
/** The Places spot stands on the rim of the pit: this far from the middle, [nearest, farthest] blocks (looking down on the nugget). */
const SPOT_RING = [PIT_RADIUS - 8, PIT_RADIUS + 6];
/** The spot's height may differ this much (blocks) from the plateau's (the plateau has lumps). */
const SPOT_LEVEL = 3;

/** The scaffold blocks that rot away (the posts, ladders, lanterns and crates do not). */
const PLANKS = new Set(["oak_planks", "bridge_plank", "fence"]);

const ID_NAME = "vein_terraces";
/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.veinPlan ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/** Pure function. The index of the column of the context that holds window cell (x, z). @example columnK(0, 0) // SIDE + 1 */
const columnK = (x, z) => (z + PAD) * SIDE + x + PAD;

/**
 * Pure function. The ore key of a wall cell at a height over the pit's bottom: strata by riser, a streak of the next one's ore across each, bare rock between them, and a share of
 * every row left as plain rock so the bands look veined. Null for rock.
 *
 * @param {number} dy - blocks over the pit's bottom, with the dip already added @param {number} roll - 0..1, the cell's own roll
 * @returns {string|null}
 * @example stratumOre(0, 0.1) // "gold_ore"
 * @example stratumOre(PIT.riser * 2, 0.1) // "silver_ore"
 * @example stratumOre(STREAK_ROW, 0.1) // "gold_ore" (the streak of the stratum above is gold too)
 * @example stratumOre(STREAK_ROW + PIT.riser * 1, 0.1) // "silver_ore" (a silver streak across the second gold stratum)
 * @example stratumOre(GAP_ROW, 0.1) // null (bare rock between strata)
 * @example stratumOre(0, 0.99) // null (a cell left as rock)
 * @example stratumOre(-3, 0.1) // "gold_ore" (under the bottom the gold goes on)
 */
export function stratumOre(dy, roll) {
  if (roll >= BAND_FILL) return null;
  const stratum = Math.max(0, Math.floor(dy / PIT.riser)), row = ((dy % PIT.riser) + PIT.riser) % PIT.riser;
  if (row === GAP_ROW) return null;
  return STRATA[Math.min(STRATA.length - 1, stratum + (row === STREAK_ROW ? 1 : 0))];
}

export const VEIN_TERRACES = {
  id: ID_NAME, name: "Vein Terraces", layer: "crystal", danger: 1,
  place: bigPlace(GROUPS.mo_mid.id, [140, 440], 90, [-200, -420], [-120, -560]),
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the pit's floor and roof (blocks relative to the lens middle), the distance to the middle, and the middle itself.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, heart: object, mid: Int16Array, floor: Int8Array, roof: Int8Array, hd: Float32Array}} roof is 0 where there is no cavern (floor and roof equal)
   */
  plan(ctx, D, code) {
    const n = biomeNoise(D.seed, "vein_terraces"), col = ctx.bio, rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("vein_terraces: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const middle = lensMiddle(LENSES.warp(D.seed), blob.x, blob.z), heart = {...middle, cx: Math.floor(middle.x), cz: Math.floor(middle.z), mid: Math.round(blob.y)};
    const p = {owner: ID_NAME, heart, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), hd: new Float32Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), px = x + 0.5 - heart.x, pz = z + 0.5 - heart.z, d = Math.hypot(px, pz), room = spanRoom(col, i), ease = rimEase(col.rim[i], RIM_EDGE);
      const lump = Math.round(LUMP_HEIGHT * n.n2(x / LUMP_SCALE, z / LUMP_SCALE) * smoothstep(PIT_RADIUS, PIT_RADIUS + LUMP_FADE, d));
      const floor = Math.max(pitFloor(D.seed, d, Math.atan2(pz, px)) + lump, -room.down + FLOOR_SEAL + 1), top = Math.max(roofOf(d), floor + MIN_HEADROOM);
      p.mid[k] = col.mid[i]; p.hd[k] = d;
      p.floor[k] = floor;
      p.roof[k] = Math.min(floor + Math.round((top - floor) * ease), room.up - ROOF_SEAL - 1);
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, except the giant nugget (rock); rock under the floor and over the roof. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k] || plan.roof[k] <= plan.floor[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
    if (rel >= floor && rel <= roof) {
      const nugget = plan.hd[k] < NUGGET_REACH && inNugget(x + 0.5 - plan.heart.x, rel - PIT.bottom + 0.5, z + 0.5 - plan.heart.z);
      return nugget ? FORCE_ROCK : FORCE_AIR;
    }
    if ((rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. Wall block of an exposed cell (paint.js): the strata on the risers, gravel and some spilled gold on the floors, lodestone now and then; the roof stays the layer's. */
  wall(c, code, wx, wz, seed, plan, k) {
    if (c.ceiling) return 0;
    if (c.floor) return c.r < FLOOR_GRAVEL ? ID.gravel : plan && plan.hd[k] < NUGGET_REACH + 8 && c.r > 1 - SPILL ? ID.gold_ore : 0;
    if (c.r < LODESTONE) return ID.lodestone;
    const dip = Math.round(DIP * Math.sin(wx * DIP_WAVE[0] + wz * DIP_WAVE[1])), dy = plan ? c.y - plan.mid[k] - PIT.bottom + dip : 0, ore = stratumOre(dy, c.r);
    return ore ? ID[ore] : 0;
  },
  /** Command. The giant nugget: every rock cell the shaper left inside it is a gold block (each slab paints its own cells). */
  decorateColumn(env) {
    const plan = planOf(env);
    if (!plan) return;
    const {w, wy0, wy1, x0, z0} = env, {heart} = plan;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const k = columnK(x, z), mid = plan.mid[k];
      if (!mid || plan.hd[k] >= NUGGET_REACH) continue;
      for (let y = wy0 + 1; y < wy1 - 1; y++) {
        if (env.code(x, y, z) >= ROCK && inNugget(x0 + x + 0.5 - heart.x, y - mid - PIT.bottom + 0.5, z0 + z + 0.5 - heart.z)) w[colIndex(x, y - wy0, z)] = ID.gold_block;
      }
    }
  },
  /** Command. The old excavation round the nugget (scaffoldAt, a share of it rotted), the miners' lamps still lit on the floors, and ore lichen. */
  decorate(env, {x, y, z, wx, wz, c, floor, r}) {
    if (c !== AIR) return;
    const plan = planOf(env), k = columnK(x, z), mid = plan?.mid[k];
    if (!mid) return;
    if (plan.hd[k] < SCAFFOLD_REACH) {
      const key = scaffoldAt(wx - plan.heart.cx, wz - plan.heart.cz, y - mid - PIT.bottom);
      if (key) { if (!(PLANKS.has(key) && rotted(env.seed, wx, y, wz))) put(env, x, y, z, ID[key]); return; }
    }
    if (floor && r < LAMP) put(env, x, y, z, ID.lantern);
    else if (floor && r > 1 - LICHEN) put(env, x, y, z, ID.ore_lichen);
  },
  /** Query. Camps start only on open floor: not in the towers' ring or on the nugget. */
  campCell(env, {x, y, z}) {
    const plan = planOf(env), k = columnK(x, z);
    return !!plan?.mid[k] && plan.hd[k] >= SCAFFOLD_REACH + 4 && y - plan.mid[k] === plan.floor[k];
  },
  /** Query. The Places spot stands on the rim of the pit, on the plateau (not in another cave of the same lens above or below it), looking down on the nugget. */
  spot(w, x, y, z, {blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), d = Math.hypot(x + 0.5 - h.x, z + 0.5 - h.z);
    return d >= SPOT_RING[0] && d <= SPOT_RING[1] && Math.abs(y - Math.round(blob.y) - PLATEAU) <= SPOT_LEVEL;
  },
  /** Query. The Places spot looks at the nugget. */
  lookAt: ({blob, seed}) => lensMiddle(LENSES.warp(seed), blob.x, blob.z),
  fog: [0.022, 0.016, 0.012], // warm dust
  ambient: 2.6, // the pit is wide and black; more of the least light lets the strata and the rings read from the rim
  spawns: [["orebeetle", 4], ["packrat", 2], ["ledge_goat", 3], ["rockjaw", 2]],
  bed: "vein_hum",
  blurb: "An ancient open-pit mine: the floor steps down in rings with a spiral road, each wall a stripe of ore (iron, copper, silver, gold), and at the bottom a giant gold nugget, taller than a house, among old timber scaffolds with ladders, a catwalk and lanterns. Rockjaws eat gold nuggets, and a packrat will take any ore you drop.",
  inspect: [
    "Stripes of ore in the pit walls: iron on top, then copper, silver, and gold at the bottom, as hot water laid them down.",
    "A nugget of solid gold, taller than a house. It gleams. Somebody built scaffolds all round it and never took it.",
    "Old timber, rotted in places. The ladders still hold.",
    "Grey lichen with copper flecks grows on the ledges. The beetles come for it.",
  ],
};
