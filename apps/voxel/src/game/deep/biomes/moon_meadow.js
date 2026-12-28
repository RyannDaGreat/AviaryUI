/**
 * Moon Meadow (agents/plans/underground_biomes.md G1; owner msg 301: "make each one special"): a hidden valley in the Glowcap Deep with a Moon of its own.
 *
 *  - The Moon: a pale stone orb ten blocks across hangs from the low, flat roof over the middle of the valley. Its light falls in a cone, the moonbeam, onto a round pond. You see it
 *    from the far rim, a bright disc in the dark roof.
 *  - The island: in the middle of the pond a paved islet, one block over the water, with a ruined pavilion (four chalk pillars, one side still holding its lintel) and a picnic
 *    laid out in the beam: a checked cloth, a hamper with food in it, a cake, a candle, two stools. A line of stepping stones leads out to it.
 *  - The meadow: soft hills of cool turf in a wide bowl round the pond, short silver grass, glow bells, and moonflowers: shut buds by day, open and glowing after dusk (moon_watch.js).
 *    They grow thick round the pond and in beds. An open one gives moonpetals: moon tea (a long glow) and the moon lamp.
 *  - The herd: capbacks graze the meadow and at dusk walk to the pond to drink; glow hares forage; the dusk owl comes down for the hares at dusk. Nothing here is hostile.
 *
 * Shape class H (per-column plan, then compares per cell). Every decoration is a pure function of the cell and the plan (decorate.js slab independence): the moonbeam, the orb and the
 * island are known per column and per local cell. The geometry lives in moon_geom.js.
 */
import {ID} from "../../blocks.js";
import {colIndex} from "../../constants.js";
import {lerp} from "../../noise.js";
import {eachSpan} from "./field.js";
import {heartOf} from "./lens_heart.js";
import {AIR, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, patchNoise, rimEase, spanRoom} from "./kit.js";
import {put} from "./nook_props.js";
import {lensMiddle} from "./silk_geom.js";
import {FLOOR, WATER, POND_R, POND_WOBBLE, BANK, ISLAND_R, ORB, floorRel, roofRel, pondRadius, stepStone, localCell, layoutOf, inOrb, beamRadius, islandCell} from "./moon_geom.js";

const ID_NAME = "moon_meadow";
/** What a column is (plan.kind): meadow, bank, pond bed, stepping stone, island. */
const KIND = {meadow: 0, bank: 1, pond: 2, stone: 3, island: 4};
/** Blocks over which the field eases to nothing at the lens rim, the scales (blocks) of the hill, height, pond-wobble and flower-bed noises. */
const RIM_EDGE = 24, HILL_SCALE = 45, HEIGHT_SCALE = 80, WOBBLE_SCALE = 20, BED_SCALE = 18;
/** The plan's value for "no pond here": a surface far under any floor. */
const NO_POND = -100;
/** Rock kept under the floor and over the roof, so the province's own caves do not open into the field. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** Flower beds: a column is in a bed where the bed noise is over BED_OVER; a ring of PONDSIDE blocks round the pond's edge is one too (the thickest). */
const BED_OVER = 0.35, PONDSIDE = 14;
/** What a floor cell grows, by the bed class of its column (0 plain, 1 bed, 2 pond side): cumulative thresholds on the cell roll for a moonflower, then silver grass, then a glow bell. */
const GROWTH = [[0.01, 0.2, 0.21], [0.14, 0.35, 0.36], [0.28, 0.4, 0.42]];
/** The meadow floor is bare earth where the patch noise (PATCH blocks) is over BARE_OVER; the bank and the pond bed are sand over SAND_OVER, else gravel and clay. */
const PATCH = 9, BARE_OVER = 0.6, SAND_OVER = 0.0;
/** The Places spot stands this far from the heart: [nearest, farthest] blocks (outside the bank, in sight of the Moon), and how many columns the search tries first. */
const SPOT_RING = [POND_R + POND_WOBBLE + BANK + 3, POND_R + POND_WOBBLE + BANK + 25], PROBES = 12;

/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.moon ??= env.ctx.plans.find(p => p?.owner === ID_NAME);
/** Pure function. The index of the column of the context that holds window cell (x, z). @example columnK(0, 0) // SIDE + 1 */
const columnK = (x, z) => (z + PAD) * SIDE + x + PAD;

export const MOON_MEADOW = {
  id: ID_NAME, name: "Moon Meadow", layer: "glowcap", danger: 0,
  place: bigPlace(GROUPS.mo_mid.id, [160, 380], 100, [-300, -600], [-200, -800], 1.6),
  dry: true,
  pool: {liquid: "water", top: (plan, k) => plan.pond[k]},
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the heart and the layout, then for each column its floor and roof (rel to the lens middle), the pond's
   * surface, the distance to the heart, the flower bed class and whether a stepping stone stands in it.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const n = biomeNoise(D.seed, ID_NAME), col = ctx.bio, heart = heartOf(ctx, D, code, ID_NAME), layout = layoutOf(D.seed, heart.cx, heart.cz), unit = a => 0.5 + 0.5 * a;
    const p = {owner: ID_NAME, heart, layout, mid: new Int16Array(AREA), d: new Float32Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), pond: new Int8Array(AREA).fill(NO_POND),
      bed: new Uint8Array(AREA), kind: new Uint8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), d = Math.hypot(x + 0.5 - heart.x, z + 0.5 - heart.z), room = spanRoom(col, i), ease = rimEase(col.rim[i], RIM_EDGE);
      const pondR = pondRadius(n.n2(x / WOBBLE_SCALE + 11, z / WOBBLE_SCALE)), [u, v] = localCell(x - heart.cx, z - heart.cz, layout.path), stone = stepStone(u, v);
      const floor = Math.max(floorRel(d, pondR, n.n2(x / HILL_SCALE, z / HILL_SCALE), stone), -room.down + FLOOR_SEAL + 1), ground = Math.max(floor, FLOOR);
      const roof = roofRel(d, ground, unit(n.n2(x / HEIGHT_SCALE + 90, z / HEIGHT_SCALE)));
      p.mid[k] = col.mid[i]; p.d[k] = d; p.floor[k] = floor;
      p.kind[k] = d < ISLAND_R ? KIND.island : stone ? KIND.stone : d < pondR ? KIND.pond : d < pondR + BANK ? KIND.bank : KIND.meadow;
      p.roof[k] = Math.min(Math.round(lerp(ground, roof, ease)), room.up - ROOF_SEAL - 1);
      if (d < pondR) p.pond[k] = WATER;
      p.bed[k] = d >= pondR && d < pondR + PONDSIDE ? 2 : n.n2(x / BED_SCALE + 200, z / BED_SCALE) > BED_OVER ? 1 : 0;
    });
    return p;
  },
  /** Pure function. A new cave value: the Moon is rock; air from the floor to the roof; rock under the floor and over the roof. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k]) return v;
    const rel = y - col.mid[i], f = plan.floor[k], r = plan.roof[k];
    if (r <= f + 1) return v;
    if (plan.d[k] < ORB.r + 1 && inOrb(x + 0.5 - plan.heart.x, z + 0.5 - plan.heart.z, rel)) return Math.min(v, FORCE_ROCK);
    if (rel > f && rel <= r) return FORCE_AIR;
    if ((rel > r && rel <= r + ROOF_SEAL) || (rel <= f && rel > f - FLOOR_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /**
   * Pure function. Wall block of an exposed cell (paint.js): the Moon's cells are moonstone; the island is chalk brick paving and the stepping stones mossy stone; the pond bed and the
   * bank are sand, clay and gravel in patches; the meadow is meadow turf with patches of bare earth. Roofs and sides stay the layer's slate.
   */
  wall(c, code, wx, wz, seed, plan, k) {
    const mid = plan?.mid[k];
    if (!mid) return 0;
    const rel = c.y - mid, d = plan.d[k];
    if (d < ORB.r + 1 && inOrb(wx + 0.5 - plan.heart.x, wz + 0.5 - plan.heart.z, rel)) return ID.moonstone;
    if (!c.floor && !c.wet) return 0;
    const kind = plan.kind[k], n = patchNoise(seed, ID_NAME, wx, c.y, wz, PATCH);
    if (kind === KIND.stone && rel === FLOOR) return ID.mossstone;
    if (kind === KIND.island && rel === FLOOR) return ID.chalk_brick;
    if (kind === KIND.pond || c.wet) return n > SAND_OVER ? ID.sand : ID.clay;
    if (kind === KIND.bank) return n > SAND_OVER ? ID.sand : ID.gravel;
    return n > BARE_OVER ? ID.dirt : ID.meadow_turf;
  },
  /** Command. Grows the meadow's cells: the moonbeam, the island's pavilion and picnic, and on the floor moonflowers (shut buds), silver grass and glow bells. */
  decorate(env, cell) {
    const {x, y, z, wx, wz, c, floor, r} = cell, plan = planOf(env), k = columnK(x, z), mid = plan?.mid[k];
    if (c !== AIR || !mid) return;
    const rel = y - mid, {heart, layout} = plan, radius = beamRadius(rel);
    if (plan.d[k] < ISLAND_R + 1) {
      const [u, v] = localCell(wx - heart.cx, wz - heart.cz, layout.path), key = islandCell(u, v, rel - plan.floor[k], layout);
      if (key && put(env, x, y, z, ID[key])) return;
    }
    if (radius && Math.hypot(wx + 0.5 - heart.x, wz + 0.5 - heart.z) <= radius && put(env, x, y, z, ID.moonbeam)) return;
    if (!floor || rel !== plan.floor[k] + 1 || plan.kind[k] > KIND.bank) return;
    const [flower, grass, bell] = GROWTH[plan.bed[k]], id = r < flower ? ID.moonbud : r < grass ? ID.silverblade : r < bell ? ID.lumbell : 0;
    if (id) env.w[colIndex(x, y - env.wy0, z)] = id;
  },
  /** Query. The Places spot stands on the meadow, outside the bank, in sight of the Moon: SPOT_RING blocks from the heart. */
  spot(w, x, y, z, {blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), d = Math.hypot(x + 0.5 - h.x, z + 0.5 - h.z);
    return d >= SPOT_RING[0] && d <= SPOT_RING[1];
  },
  /** Query. The Places spot looks at the heart. */
  lookAt: ({blob, seed}) => lensMiddle(LENSES.warp(seed), blob.x, blob.z),
  /** Query. Columns the Places search tries first: a ring on the meadow round the pond. */
  probes: ({blob, seed}) => {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), r = (SPOT_RING[0] + SPOT_RING[1]) / 2;
    return Array.from({length: PROBES}, (_, i) => [Math.round(h.x + r * Math.cos(2 * Math.PI * i / PROBES)), Math.round(h.z + r * Math.sin(2 * Math.PI * i / PROBES))]);
  },
  fog: [0.012, 0.030, 0.040], // soft cyan
  spawns: [["capback", 4], ["glow_hare", 3], ["dusk_owl", 1]],
  bed: "meadow_chimes",
  blurb: "A hidden valley with a Moon of its own: a pale orb in the low roof drops a beam of light on a round pond, and in the middle of the pond a ruined pavilion stands on an island with a picnic still laid out. Moonflowers cover the meadow, shut by day and open and glowing after dusk. Capbacks graze in herds with fungus on their backs and drink at the pond at dusk, hares flit through the grass, and an owl comes down at dusk.",
  inspect: [
    "A pale orb, ten blocks across, hangs from the roof. Its light comes down in a column onto the water.",
    "Silver grass up to your knee, and a moonflower here and there, shut by day.",
    "A herd of deer with glowing caps on their backs. The caps regrow; shear one and it only looks surprised.",
    "Nothing here hunts you, but at dusk something big and quiet looks for hares.",
  ],
};
