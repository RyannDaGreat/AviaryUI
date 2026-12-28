/**
 * Dripstone Grove, the show cave (owner msg 301: "make each one special"). It used to be a plain cave with 55 out of 100 wall cells rolled to chalk, which showed as a
 * chequer board, and a few more stone drips. The lens now holds a limestone cavern in the manner of the big show caves (the layout, in lens coordinates, is drip_layout.js):
 *
 *  - a clear lake on the floor of a hall as tall as a tower, with a pale beach where you arrive;
 *  - across the lake a stair of rimstone pools, eight steps, each held by a low flowstone dam, under a fluted flowstone fall that pours from the roof;
 *  - giant stalagmites, stalactites and columns, some a quarter of the height of the hall, and flowstone curtains with scalloped hems hanging from the roof;
 *  - a narrow passage to a round chamber with pools set in its floor, a cave pearl in the bed of most of them and a stalactite dripping into each (the pearls are
 *    Tide Pearls: three make a Pearl Helm).
 *
 * Shape class H plus set pieces: the plan gives each column a floor, a roof, a water level, and how much rock rises from the floor and hangs from the roof; the shaper
 * cuts air between floor and roof and puts the giants, the curtains and the fall back as rock. `wall` lays the blocks in blotches of smooth noise (never a roll per cell,
 * which is what made the chequer board), banded where the rock is flowstone. Nothing is per-cell work outside the hall: the lens's own caves keep the old numbers.
 */
import {ID} from "../../blocks.js";
import {colIndex} from "../../constants.js";
import {smoothstep, hash3, rand01} from "../../noise.js";
import {growSpike} from "../../formations/gen.js";
import {eachSpan, warpFor, warpedOrigin} from "./field.js";
import {AREA, AIR, WATER, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, bigPlace, biomeNoise, columnPos, patchNoise, rimEase, spanRoom} from "./kit.js";
import {HALL, CHAMBER, BASE, SPOT, LOOK, ZONE, NO_WATER, FALL, hallDistance, groundAt, roofAt, wallV, inFall, curtainHem, annexAt, nestAt, giantsAt, inShaft} from "./drip_layout.js";

/** Blocks over which the hall eases to nothing at the lens rim, the share of the hall radius where it starts to close at its edge, and how far noise bends that edge (hall radii). */
const RIM_EDGE = 24, HALL_SOFT = 0.9, HALL_WOBBLE = 0.08;
/** Scales (blocks) of the slow noises that roll the floor, lift the roof, bend the hall's edge and bend the dams of the stair. */
const FLOOR_SCALE = 34, ROOF_SCALE = 48, EDGE_SCALE = 14, DAM_SCALE = 26;
/** Rock kept under the floor and over the roof, so the province's own caves do not open into the hall. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** Hash salts of the giants and the pearl pools (the nooks use 9411 to 9417, decorate.js 6101 to 6107, rime 9431 to 9432). */
const SALT_GIANT = 9441, SALT_NEST = 9451;
/** The wall is laid in blotches of this many blocks (a smooth noise, one value for a whole blotch), flowstone is banded every BAND blocks of height, */
const BLOTCH = 12, BAND = 5, BAND_WIGGLE = 2.5;
/** Decoration rolls (the layer's own bed plants take the rolls under 0.115, decorate.js BED): lanternweed on the lake bed in this band, a pearl in a pearl pool in this band. */
const LANTERN_BAND = [0.12, 0.2], PEARL_BAND = [0.1, 0.65];
/** The stone drips of the hall's own roof and floor: how many times the layer's (decorate.js DRIP_*), and in the lens outside the hall (the old grove). The pearl pools grow no drips of their own. */
const HALL_DRIPS = 1, GROVE_DRIPS = 4;
/** The stalactite over a pearl pool: its length and the width of its root (16ths). */
const NEST_SPIKE = {length: 6, root: 8, shape: 0.7};
/** Landmark search of `hallWhole`: the square round the lens middle that is searched (the hall's reach plus the warp of the biome field), its step, and the heights over the lens middle looked at (water, flowstone). */
const SEARCH_REACH = 80, SEARCH_STEP = 4, SEARCH_WATER = -3, SEARCH_FLOWSTONE = [14, 24];

/**
 * Pure function. The block of an exposed solid cell of the hall (paint.js), from the smooth noise `n` at the cell and the plan's zone bits. `giant`: the cell belongs to a giant,
 * a curtain or the fall (flowstone in bands); `band`: the cell lies in an odd band of height.
 *
 * @param {{r: number, floor: boolean, ceiling: boolean, wet: boolean}} c @param {number} n - blotch noise in [-1, 1] @param {number} zone - ZONE bits of the column @param {boolean} giant @param {boolean} band
 * @returns {number} block id
 * @example dripWall({r: 0.5, floor: false, ceiling: false, wet: false}, 0, 0, true, false) === ID.flowstone // true
 * @example dripWall({r: 0.5, floor: false, ceiling: false, wet: false}, 0, 0, true, true) === ID.travertine // true (a pale band in the flowstone)
 * @example dripWall({r: 0.5, floor: true, ceiling: false, wet: false}, 0.5, 0, false, false) === ID.travertine // true
 * @example dripWall({r: 0.5, floor: true, ceiling: false, wet: false}, -0.9, 0, false, false) === ID.sand // true
 * @example dripWall({r: 0.5, floor: false, ceiling: true, wet: false}, -0.9, 0, false, false) === ID.chalk // true (no dark rock: the hall's walls are limestone all over)
 * @example dripWall({r: 0.5, floor: false, ceiling: false, wet: true}, 0.5, 0, false, false) === ID.travertine // true (the lake bed)
 */
export function dripWall(c, n, zone, giant, band) {
  if (giant) return band ? ID.travertine : ID.flowstone;
  if (c.wet) return zone & ZONE.nest || n > 0 ? ID.travertine : ID.sand;
  if (zone & ZONE.cascade) return c.floor || n < 0.3 ? ID.travertine : ID.flowstone;
  if (c.floor) return n > 0.2 ? ID.travertine : n > -0.3 ? ID.chalk : ID.sand;
  if (c.ceiling) return n > 0.1 ? ID.flowstone : ID.chalk;
  return n > -0.1 ? ID.flowstone : ID.chalk;
}

/**
 * Query. The plan of the Dripstone Grove in a decoration env, or null when no lens of it reaches this column (cached on the env).
 *
 * @param {object} env - decorate.js env
 * @returns {object|null}
 */
const planOf = env => (env.dripPlan === undefined ? (env.dripPlan = env.ctx.plans.find(p => p?.owner === "dripstone_grove") ?? null) : env.dripPlan);

/** Pure function. The blotch noise of a cell: smooth, a function of the seed and the position. */
const blotch = (seed, x, y, z) => patchNoise(seed, "dripstone", x, y, z, BLOTCH);

/** Where a lens must still be the Dripstone Grove for its show cave to be whole (lens coordinates): the hall's middle, a half hall radius out each way, and the pearl chamber's middle and four edges. */
const OWNED_POINTS = [[HALL.u, HALL.v], [HALL.u + HALL.ru / 2, HALL.v], [HALL.u - HALL.ru / 2, HALL.v], [HALL.u, HALL.v + HALL.rv / 2], [HALL.u, HALL.v - HALL.rv / 2],
  [CHAMBER.u, CHAMBER.v], [CHAMBER.u + CHAMBER.r, CHAMBER.v], [CHAMBER.u - CHAMBER.r, CHAMBER.v], [CHAMBER.u, CHAMBER.v + CHAMBER.r], [CHAMBER.u, CHAMBER.v - CHAMBER.r]];

/**
 * Query. Whether a lens of the Dripstone Grove still has its show cave: a smaller region can claim the ground over any of it (pockets come first, kit.js), and then the lake, the
 * flowstone or the pearl chamber is gone. The square round the lens's true middle is searched for water and for flowstone high up, and the hall and the chamber must still belong
 * to the grove (OWNED_POINTS: a Clay Beds pocket once sat over the chamber and put a potters' yard in the hall).
 *
 * @param {{getBlock: Function}} w - a block reader @param {{x: number, y: number, z: number}} blob - the lens (field.js blob) @param {number} seed
 * @param {(seed: number, x: number, y: number, z: number) => ({biome: {id: string}}|null)} biomeAt - the biome query (passed in: index.js imports this file)
 * @returns {boolean}
 */
export function hallWhole(w, blob, seed, biomeAt) {
  const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z), mid = Math.round(blob.y);
  if (!OWNED_POINTS.every(([u, v]) => biomeAt(seed, Math.round(cx + u), mid, Math.round(cz + v))?.biome.id === "dripstone_grove")) return false;
  let water = false, stone = false;
  for (let dz = -SEARCH_REACH; dz <= SEARCH_REACH; dz += SEARCH_STEP) for (let dx = -SEARCH_REACH; dx <= SEARCH_REACH; dx += SEARCH_STEP) {
    const x = Math.round(cx) + dx, z = Math.round(cz) + dz;
    if (!water && w.getBlock(x, mid + SEARCH_WATER, z) === ID.water_8) water = true;
    if (!stone) for (let h = SEARCH_FLOWSTONE[0]; h <= SEARCH_FLOWSTONE[1]; h += 2) if (w.getBlock(x, mid + h, z) === ID.flowstone) { stone = true; break; }
    if (water && stone) return true;
  }
  return false;
}

export const DRIPSTONE_GROVE = {
  id: "dripstone_grove", name: "Dripstone Grove Stalactite Cave", layer: "flooded", danger: 1, signature: "dripstone", dry: true, // dry: the layer's water table is gone; the lake and the pools are the biome's own
  place: bigPlace(GROUPS.mo_small.id, [100, 300], 140, [-80, -320], [-12, -480], 1.6),
  cave: 0.3, tunnel: 0.08, noOres: true, // no ore veins in the walls: a show cave is clean limestone
  /** Pure function. The hall and its annex have no mine galleries or shafts through them (shape.js). */
  keepsMinesOut: (plan, k) => plan.roof[k] > plan.floor[k],
  /** Query (reads the cached plan). The same for decorate.js: no rails, crates, lanterns or timber of a mine in the hall's columns. */
  minesOut: (env, x, z) => { const plan = planOf(env); return !!plan && plan.roof[(z + PAD) * SIDE + x + PAD] > plan.floor[(z + PAD) * SIDE + x + PAD]; },
  pool: {liquid: "water", top: (plan, k) => plan.water[k]},
  /**
   * Query (reads the seeded noise). The per-column plan: the floor and roof of the cave over the lens middle, the water level, how much rock rises from the floor and hangs
   * from the roof (giants, curtains), the zone bits, and the column's lens coordinates.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {object} typed arrays indexed by ctxIndex: owner, mid, floor, roof, water, rise, hang, zone, u, v
   */
  plan(ctx, D, code) {
    const n = biomeNoise(D.seed, "dripstone"), col = ctx.bio;
    const p = {owner: "dripstone_grove", mid: new Int16Array(AREA), floor: new Int16Array(AREA), roof: new Int16Array(AREA), water: new Int16Array(AREA).fill(NO_WATER),
      rise: new Int8Array(AREA), hang: new Int8Array(AREA), zone: new Uint8Array(AREA), u: new Float32Array(AREA), v: new Float32Array(AREA)};
    const giantRoll = (ix, iz, slot) => rand01(hash3(D.seed + SALT_GIANT + slot, ix, 0, iz)), nestRoll = (ix, iz, slot) => rand01(hash3(D.seed + SALT_NEST + slot, ix, 0, iz));
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
      const [x, z] = columnPos(ctx, k), u = col.ox[i], v = col.oz[i], room = spanRoom(col, i), ease = rimEase(col.rim[i], RIM_EDGE);
      p.mid[k] = col.mid[i]; p.u[k] = u; p.v[k] = v;
      const edge = hallDistance(u, v) + HALL_WOBBLE * n.n2(x / EDGE_SCALE, z / EDGE_SCALE), lowest = FLOOR_SEAL + 1 - room.down, highest = room.up - ROOF_SEAL - 1;
      const g = groundAt(u, v, n.n2(x / FLOOR_SCALE, z / FLOOR_SCALE), n.n2(x / DAM_SCALE + 90, z / DAM_SCALE));
      let floor = Math.max(g.floor, lowest), roof = floor, water = g.water, zone = g.zone;
      if (edge < 1) {
        const top = roofAt(u, v, floor, n.n2(x / ROOF_SCALE + 50, z / ROOF_SCALE)), soft = ease * (1 - smoothstep(HALL_SOFT, 1, edge));
        roof = Math.min(floor + Math.round((top - floor) * soft), highest);
      }
      const annex = roof > floor ? null : annexAt(u, v);
      if (annex) {
        floor = BASE; water = NO_WATER; zone = ZONE.annex;
        const nest = annex.chamber < 1 ? nestAt(u, v, nestRoll) : null;
        if (nest) { floor += nest.pool ? -1 : 1; if (nest.pool) water = floor; zone |= nest.pool ? ZONE.nest : 0; if (nest.centre) zone |= ZONE.nestCentre; }
        roof = Math.min(BASE + Math.round(annex.room * ease), highest);
      }
      if (roof <= floor) return; // no cave here: the lens's own
      if (!annex) {
        const gap = roof - floor, big = giantsAt(u, v, gap, giantRoll), hem = curtainHem(u, v);
        p.rise[k] = Math.min(big.rise, gap); p.hang[k] = Math.min(Math.max(big.hang, hem), gap);
        const dv = v - wallV(u);
        if (Math.abs(u - FALL.u) < FALL.half + FALL.flareHalf + 1 && dv > -FALL.back - 1 && dv < FALL.thick + FALL.flare + 3) zone |= ZONE.fall;
        if (big.rise || big.hang) zone |= ZONE.giant;
        if (inShaft(u, v)) { p.rise[k] = p.hang[k] = 0; zone = (zone & ~ZONE.giant) | ZONE.shaft; }
      }
      p.floor[k] = floor; p.roof[k] = roof; p.water[k] = water; p.zone[k] = zone;
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, minus the giants, the curtains and the fall; rock under and over. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k] || plan.roof[k] <= plan.floor[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
    if (rel >= floor && rel <= roof) {
      const solid = rel < floor + plan.rise[k] || rel > roof - plan.hang[k] || (plan.zone[k] & ZONE.fall && inFall(plan.u[k], plan.v[k], rel));
      return solid ? FORCE_ROCK : FORCE_AIR;
    }
    if ((rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. The blocks of the cave's walls (dripWall); outside the hall the same blotches over the old chalk look. */
  wall(c, code, wx, wz, seed, plan, k) {
    const hall = plan.roof[k] > plan.floor[k], rel = c.y - plan.mid[k];
    const giant = hall && (rel < plan.floor[k] + plan.rise[k] || rel > plan.roof[k] - plan.hang[k] || (plan.zone[k] & ZONE.fall && inFall(plan.u[k], plan.v[k], rel)));
    const n = blotch(seed, wx, c.y, wz), band = (Math.floor((c.y + BAND_WIGGLE * n) / BAND) & 1) === 1;
    return dripWall(c, n, hall ? plan.zone[k] : 0, giant, band);
  },
  /**
   * Command. Lanternweed on the lake bed, a cave pearl in the bed of a pearl pool, and a stalactite over the middle of each pearl pool (decorate.js: cell {x, y, z, wx, wz, c, floor, ceil, r}).
   */
  decorate(env, {x, y, z, wx, wz, c, floor, ceil, r}) {
    const plan = planOf(env);
    if (!plan) return;
    const k = (z + PAD) * SIDE + x + PAD, zone = plan.zone[k], i = colIndex(x, y - env.wy0, z);
    if (c === WATER) {
      if (floor && zone & ZONE.nest && r >= PEARL_BAND[0] && r < PEARL_BAND[1]) env.w[i] = ID.cave_pearl;
      else if (floor && zone & ZONE.lake && r >= LANTERN_BAND[0] && r < LANTERN_BAND[1]) env.w[i] = ID.lanternweed;
    } else if (c === AIR && zone & ZONE.shaft) {
      env.w[i] = ID.light_shaft; // a beam of daylight through a hole in the roof: air cells of the column, floor to roof
    } else if (c === AIR && ceil && zone & ZONE.nestCentre) {
      growSpike(env.fctx, x, y - env.wy0, z, {material: "stone", down: true, length: NEST_SPIKE.length, root: NEST_SPIKE.root, shape: NEST_SPIKE.shape});
    }
  },
  /** Pure function. How many times the layer's stone drips grow at a cell (decorate.js): the layer's own in the hall, none in a pearl pool (negative: nothing at all, not even weed), the old grove's outside it. */
  dripScale(env, {x, z}) {
    const plan = planOf(env), k = (z + PAD) * SIDE + x + PAD;
    if (!plan || plan.roof[k] <= plan.floor[k]) return GROVE_DRIPS;
    return plan.zone[k] & ZONE.nest ? -1 : plan.zone[k] & ZONE.lake ? 0 : HALL_DRIPS;
  },
  spot: (w, x, y, z, {blob, seed, biomeAt}) => hallWhole(w, blob, seed, biomeAt), // the Places spot is in a lens with its show cave
  /** Pure function. Extra standing places for the Places search, tried first: the lens's true middle (where the plan puts the beach). */
  probes: ({blob, seed}) => {
    const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z);
    return [[Math.round(x + SPOT.u), Math.round(z + SPOT.v)]];
  },
  /** Pure function. The point the Places spot faces: across the lake, up the stair of pools to the fall. */
  lookAt: ({blob, seed}) => { const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z); return {x: x + LOOK.u, z: z + LOOK.v}; },
  fog: [0.026, 0.028, 0.030], // pale, a little damp
  spawns: [["glass_shrimp", 4, {water: true}], ["pearl_clam", 2, {water: true}], ["gloombat", 2], ["dripfang", 1]],
  bed: "cavern_echo",
  blurb: "A limestone show cave: a clear lake under a hall as tall as a tower, a stair of rimstone pools under a flowstone waterfall, giant stalagmites, stalactites and columns, curtains of flowstone, and a small chamber of cave pearls where every drip lands in its own pool.",
  inspect: [
    "A stalactite as thick as a tree, hanging from the roof of the hall. The water that built it has been dripping for longer than anything has been alive.",
    "Flowstone, pale and banded. It grew where water ran down the rock.",
    "A rimstone pool, held by a dam of its own making. Each one is a step lower than the one above.",
    "A column: a stalactite and a stalagmite that met in the middle and grew thick.",
    "Water so clear the lake bed shows at the bottom. The weed down there glows.",
  ],
};
