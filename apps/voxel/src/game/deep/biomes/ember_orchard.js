/**
 * Ember Orchard (owner msg 301: "make each one special"; it was a wide cave of ash soil with a few lava pools and lilies): an orchard of burning trees. Small trees with a charred trunk,
 * a crown of ember leaves with flames on top and glowing ember fruit hanging under it stand in rows on the ash soil, round small lava pools. In the middle of each orchard one Mother Tree,
 * as thick as a house, burns under a dome of the cave, with low boughs you can pick fruit from. A fire-keeper has a stall at its foot and buys the fruit.
 *
 *  - Landmark: the Mother Tree (orchard_geom.js), a flat arena with a domed roof so it shows from across the orchard.
 *  - Mechanic: ember fruit. Pick it (a bud grows where it hung and ripens in a minute or two, sim.js `ripens`, interact.js `regrows`), cook it into jam at a kiln, make a heat hood of it, or sell it
 *    to the keeper. Flames burn whoever stands in them: some stand on the ground, away from the trees. Lava pools lie among the rows.
 *  - Creatures: lily moths and ember elk (bestiary/underground/orchard.js), the fire-keeper (a gnome of the cave folk, deep/folk) and two guards.
 *
 * Shape class H: the plan gives each column a floor (soft hills, a basin where a pool lies, a raised rim around it), a roof, the pool's lava surface, and round the lens middle a flat arena
 * under a dome. The trees are drawn by `decorateColumn`: the orchard trees stand on a lattice inside every chunk, so each is whole inside one window; the Mother Tree is a cell list that every
 * window filters for its own columns (decorate.js slab independence).
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";
import {eachSpan, blobsNear, biomePoint} from "./field.js";
import {AREA, AIR, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, rimEase, spanRoom} from "./kit.js";
import {put, inside} from "./nook_props.js";
import {lensMiddle} from "./silk_geom.js";
import {CAMPS, siteId} from "../folk/camps.js";
import {ARENA, MOTHER, LATTICE, FIRST_TREE, CROWN, motherTree, orchardTree, orchardTreeHeight, campCells} from "./orchard_geom.js";

/** Floor height relative to the lens middle: [lowest, highest] (soft ledges); the open height over the floor: [least, most]. */
const FLOOR_REL = [-8, -2], OPEN_HEIGHT = [14, 22];
/** Blocks over which the cave eases to nothing at the lens rim, and the scales (blocks) of the ledge, height and pool noises. */
const RIM_EDGE = 24, LEDGE_SCALE = 40, HEIGHT_SCALE = 70, POOL_SCALE = 16;
/** A pool lies where its noise is over POOL_OVER and its rim of stone where it is over RIM_OVER; the basin is POOL_DROP blocks under the ledge, the lava stands LAVA_BELOW blocks under the ledge, the rim is RIM_RISE over it. */
const POOL_OVER = 0.6, RIM_OVER = 0.48, POOL_DROP = 3, LAVA_BELOW = 2, RIM_RISE = 1;
/** The plan's value for "no pool here": a surface far under any floor. */
const NO_POOL = -100;
/** Rock kept under the floor (and under a pool) and over the roof, so the province's own caves do not open into the cave. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** Shares (cumulative thresholds on one roll) of the floor blocks: ash soil, else basalt. Chance per soil cell of an ember lily, and of a flame (the top of the roll). */
const SOIL = 0.88, LILY = 0.05, GROUND_FLAME = 0.002;
/** The orchard trees keep this far (blocks) from the Mother Tree's arena, and the Mother Tree's window reach is the arena, its ease and a chunk's half diagonal. */
const TREE_CLEAR = 4, SET_REACH = ARENA.r + ARENA.ease + 14;
/** Places: the spot stands on a ring this far (blocks) from the Mother Tree (between its roots and the arena's edge), and the finder tries this many columns round it. */
const SPOT_RING = [12.5, 14], PROBE_RING = 13, PROBE_COUNT = 24;

const ID_NAME = "ember_orchard";
/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.orchardPlan ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/** Pure function. The index of the column of the context that holds window cell (x, z). @example columnK(0, 0) // SIDE + 1 */
const columnK = (x, z) => (z + PAD) * SIDE + x + PAD;

/** Lenses already looked at: the answer of `wholeHeart` by seed and axis (a boolean each; the lens table is fixed by the seed, so an answer never changes). */
const wholeCache = new Map();
/** Points tried round the axis for `wholeHeart`: the axis itself and this many on a ring as wide as the arena and its ease. */
const WHOLE_RING_POINTS = 8;

/**
 * Query (reads the lens table, cached). Whether the orchard owns the whole ground round its Mother Tree: the axis and a ring as wide as the arena's ease are all in this biome's own lens. Another region that
 * bites the middle of the lens leaves a plain orchard without the tree and the dome (the tree is drawn into the air that is there, and cannot stand half in a mushroom cave).
 *
 * @param {number} seed @param {{x: number, z: number, mid: number}} heart @param {number} code - this biome's code
 */
function wholeHeart(seed, heart, code) {
  const key = `${seed},${heart.x.toFixed(1)},${heart.z.toFixed(1)}`;
  if (!wholeCache.has(key)) {
    const warp = LENSES.warp(seed), reach = ARENA.r + ARENA.ease, y = heart.mid + ARENA.floor;
    const points = [[0, 0], ...Array.from({length: WHOLE_RING_POINTS}, (_, i) => [Math.cos(i * 2 * Math.PI / WHOLE_RING_POINTS) * reach, Math.sin(i * 2 * Math.PI / WHOLE_RING_POINTS) * reach])];
    wholeCache.set(key, points.every(([dx, dz]) => biomePoint(seed, warp, LENSES.groups, Math.floor(heart.x + dx), y, Math.floor(heart.z + dz))?.code === code));
  }
  return wholeCache.get(key);
}

/**
 * Pure function. How much of a column is the flat arena round the Mother Tree: 1 inside ARENA.r blocks of it, 0 from ARENA.r + ARENA.ease out.
 *
 * @param {number} heartDistance - blocks to the Mother Tree's axis
 * @returns {number} 0..1
 * @example arenaShare(0) // 1
 * @example arenaShare(ARENA.r) // 1
 * @example arenaShare(ARENA.r + ARENA.ease) // 0
 */
export const arenaShare = heartDistance => 1 - smoothstep(ARENA.r, ARENA.r + ARENA.ease, heartDistance);

export const EMBER_ORCHARD = {
  id: ID_NAME, name: "Ember Orchard", layer: "basalt", danger: 2,
  place: bigPlace(GROUPS.mo_mid.id, [140, 440], 100, [-540, -850], [-330, -850], 1.5), // not `first`: an orchard is huge (up to 440 blocks) and would take the ground of every region it overlaps; a lens that bites the Mother Tree only leaves it short
  dry: true,
  pool: {liquid: "lava", top: (plan, k) => plan.pool[k]},
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the Mother Tree's axis (`heart`), and for each column its floor and roof (blocks relative to the lens middle),
   * the lava surface of a pool, and the distance to the axis.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, heart: object, mid: Int16Array, floor: Int8Array, roof: Int8Array, pool: Int8Array, hd: Float32Array}} pool is NO_POOL where there is none
   */
  plan(ctx, D, code) {
    const n = biomeNoise(D.seed, "ember_orchard"), col = ctx.bio, rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("ember_orchard: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const middle = lensMiddle(LENSES.warp(D.seed), blob.x, blob.z), heart = {...middle, cx: Math.floor(middle.x), cz: Math.floor(middle.z), mid: Math.round(blob.y)};
    heart.whole = wholeHeart(D.seed, heart, code);
    const p = {owner: ID_NAME, heart, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), pool: new Int8Array(AREA).fill(NO_POOL), hd: new Float32Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), room = spanRoom(col, i), ease = rimEase(col.rim[i], RIM_EDGE), unit = a => 0.5 + 0.5 * a;
      const hd = Math.hypot(x + 0.5 - heart.x, z + 0.5 - heart.z), arena = heart.whole ? arenaShare(hd) : 0;
      const wildLedge = lerp(FLOOR_REL[0], FLOOR_REL[1], unit(n.n2(x / LEDGE_SCALE, z / LEDGE_SCALE))), gap = lerp(OPEN_HEIGHT[0], OPEN_HEIGHT[1], unit(n.n2(x / HEIGHT_SCALE + 90, z / HEIGHT_SCALE)));
      const ledge = Math.round(lerp(wildLedge, ARENA.floor, arena));
      const near = n.n2(x / POOL_SCALE + 30, z / POOL_SCALE), inPool = near > POOL_OVER && arena === 0, onRim = !inPool && near > RIM_OVER && arena === 0;
      p.mid[k] = col.mid[i]; p.hd[k] = hd;
      p.floor[k] = inPool ? ledge - POOL_DROP : onRim ? ledge + RIM_RISE : ledge;
      p.roof[k] = Math.min(ledge + Math.round(lerp(gap * ease, ARENA.open, arena)), room.up - ROOF_SEAL - 1);
      if (inPool) p.pool[k] = ledge - LAVA_BELOW;
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, rock under the floor and over the roof. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k] || plan.roof[k] <= plan.floor[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
    if (rel >= floor && rel <= roof) return FORCE_AIR;
    if ((rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. Wall block of an exposed cell (paint.js): ash soil on the floors, stone next to lava (the rim); the roof and sides stay the layer's basalt. */
  wall: c => c.floor ? (c.lavaNear ? ID.basalt : c.r < SOIL ? ID.ashsoil : ID.basalt) : 0,
  /**
   * Command. Draws the trees into the air cells of this window that belong to its columns: the Mother Tree and the camp of the keeper (cell lists that every window filters), and the orchard
   * trees of the lattice (one candidate at each of four points of the chunk, so a tree and its crown lie inside one window). Reports the spawn points of the keeper and his guards.
   */
  decorateColumn(env) {
    const plan = planOf(env);
    if (!plan) return;
    const {heart} = plan, ground = heart.mid + ARENA.floor;
    if (heart.whole && Math.hypot(env.x0 + CS / 2 - heart.x, env.z0 + CS / 2 - heart.z) <= SET_REACH) drawSetPiece(env, plan, ground);
    growOrchard(env, plan);
  },
  /** Command. Ember lilies on the ash soil, and now and then a flame on the ground: stand in one and it burns (decorate.js: cell {x, y, z, c, floor, r}). */
  decorate(env, {x, y, z, c, floor, r}) {
    if (c !== AIR || !floor) return;
    const i = colIndex(x, y - env.wy0, z);
    if (env.w[i] !== 0) return;
    if (r < LILY) env.w[i] = ID.flower_emberlily;
    else if (r > 1 - GROUND_FLAME) env.w[i] = ID.ember_flame;
  },
  /** Query. The Places spot stands on the arena between the roots and the dome's edge, in sight of the Mother Tree. */
  spot(w, x, y, z, {blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), d = Math.hypot(x + 0.5 - h.x, z + 0.5 - h.z);
    return y === Math.round(blob.y) + ARENA.floor && d >= SPOT_RING[0] && d <= SPOT_RING[1] && w.getBlock(Math.floor(h.x), y, Math.floor(h.z)) === ID.charred_log; // a lens whose middle another region took has no Mother Tree
  },
  /** Query. The columns the Places finder tries first: a ring on the arena (the lens is big, so the finder's own probes would miss it). */
  probes({blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z);
    return Array.from({length: PROBE_COUNT}, (_, k) => [Math.round(h.x + Math.cos(k * 2 * Math.PI / PROBE_COUNT) * PROBE_RING), Math.round(h.z + Math.sin(k * 2 * Math.PI / PROBE_COUNT) * PROBE_RING)]);
  },
  /** Query. The Places spot looks at the Mother Tree. */
  lookAt: ({blob, seed}) => lensMiddle(LENSES.warp(seed), blob.x, blob.z),
  fog: [0.034, 0.014, 0.006], // warm ember haze
  spawns: [["lily_moth", 3], ["ember_elk", 3]],
  bed: "orchard_fire",
  blurb: "An orchard of burning trees on warm ash soil: charred trunks, crowns of ember leaves with flames on top and glowing fruit underneath, in rows round small lava pools. In the middle one Mother Tree burns under a dome, and a fire-keeper at its foot buys the fruit.",
  inspect: [
    "Ash soil, warm under your boots, and a lily in bloom every few steps. The soil is richest next to the lava.",
    "A burning tree. The bark is black, the cracks glow, and the leaves are the colour of coals. It has burned for longer than anyone can say and it is not burnt.",
    "Ember fruit, hanging by a short stem. It glows like a coal and it is warm to hold. Pick it and a bud grows where it hung.",
    "A flame on the ground, no taller than a hand. Do not stand in it.",
    "A small pool of lava with a rim of dark stone. The rim is no wider than your boots.",
    "Elk with antlers like banked coals. They keep to the soil and keep away from the pools.",
  ],
};

/**
 * Command. The Mother Tree and the camp: draws the rows of their cell lists that lie in this window's columns, and reports the camp's people as spawn points.
 *
 * @param {object} env - decorate.js env @param {object} plan @param {number} ground - y of the first air cell over the arena floor
 */
function drawSetPiece(env, plan, ground) {
  const {heart} = plan, {seed, x0, z0} = env, ax = heart.cx, az = heart.cz;
  const draw = (cells, keyOf) => {
    for (const [dx, dy, dz, key] of cells) {
      const lx = ax + dx - x0, lz = az + dz - z0;
      if (lx < 0 || lz < 0 || lx >= CS || lz >= CS) continue;
      keyOf(lx, ground + dy, lz, key, ax + dx, az + dz);
    }
  };
  draw(motherTree(seed, ax, az), (lx, y, lz, key) => put(env, lx, y, lz, ID[key]));
  const campId = siteId(ax + 5, ground, az + 9);
  draw(campCells(), (lx, y, lz, key, wx, wz) => {
    if (!key.startsWith("spawn:")) { put(env, lx, y, lz, ID[key]); return; }
    if (y <= env.wy0 || y >= env.wy1 - 1 || env.code(lx, y, lz) !== AIR) return;
    env.spawns.push({kind: "gnome", x: wx + 0.5, y, z: wz + 0.5, folk: {id: campId, nook: ID_NAME}, ...(key === "spawn:trader" ? {shop: `folk_${CAMPS[ID_NAME].role}`} : {guard: true})});
  });
}

/**
 * Command. The orchard trees of this window: at each of four lattice points of the chunk, a tree if its roll says so, the plan says its column is flat, dry ground in the open air (no pool or
 * rim within a cell), and the point is clear of the Mother Tree's arena. The tree stands on ash soil (its foot cell is made soil).
 *
 * @param {object} env @param {object} plan
 */
function growOrchard(env, plan) {
  const {seed, x0, z0, wy0, wy1} = env, {heart} = plan;
  for (const lz of [FIRST_TREE, FIRST_TREE + LATTICE]) for (const lx of [FIRST_TREE, FIRST_TREE + LATTICE]) {
    const wx = x0 + lx, wz = z0 + lz, height = orchardTreeHeight(seed, wx, wz), k = columnK(lx, lz);
    if (!height || !plan.mid[k] || Math.hypot(wx + 0.5 - heart.x, wz + 0.5 - heart.z) < ARENA.r + ARENA.ease + TREE_CLEAR || !flat(plan, k)) continue;
    const foot = plan.mid[k] + plan.floor[k], room = plan.roof[k] - plan.floor[k];
    if (room < height + Math.ceil(CROWN.ry) + 3 || foot - 1 <= wy0 || foot + height + 4 >= wy1) continue; // the whole tree lies in this slab's window, or another slab draws it (the same rows)
    env.w[colIndex(lx, foot - 1 - wy0, lz)] = ID.ashsoil;
    for (const [dx, dy, dz, key] of orchardTree(seed, wx, wz, height)) put(env, lx + dx, foot + dy, lz + dz, ID[key]);
  }
}

/** Pure function. Whether a column and its four neighbours have the same floor and no pool: ground a tree can stand on. */
const flat = (plan, k) => [0, 1, -1, SIDE, -SIDE].every(d => plan.mid[k + d] === plan.mid[k] && plan.floor[k + d] === plan.floor[k] && plan.pool[k + d] === NO_POOL);
