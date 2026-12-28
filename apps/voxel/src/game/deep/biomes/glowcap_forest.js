/**
 * Glowcap Forest (owner msg 301: "so many lame underground areas that don't really feel special"; earlier msgs 249, 293: "rare glowing mushroom forests", "the mushroom area is still infinite
 * mushrooms"): a fairy-tale forest of giant mushrooms in the Glowcap Deep, one hall of a few hundred blocks, not a band of the whole layer.
 *
 *  - The hall: a huge cavern with a dome of a roof, flat ground at the middle that rolls into low hills, and a thin forest rim where it narrows into the plain caves round it.
 *  - Giants: towers of mushroom (forest_geom.js). A giant's cap is a dozen blocks across and 30 high; a spiral of shelf steps winds up its stalk, and a ladder climbs through the cap to its top.
 *    Medium ones do the same on a smaller scale. Small springy caps throw you up higher than you fell, a few hops to the first big cap.
 *  - Rivers: two meandering rivers across the hall. The bed is glow silt, and lantern weed grows in it, so the river lights itself from below.
 *  - Spore clouds: a low drifting haze of soft glowing cloud blocks over the ground (no sparkle).
 *  - The village: round huts of glow stem under cap roofs on a ring round the middle, a market stall, gnomes (the cave folk of folk/: a trader and two guards, and the residents).
 *  - The ancient tree: in the middle, a hollow trunk with a doorway and a spiral stair inside up to a chamber in its crown with the hoard chest, a skirt of cap as broad as a village over the roofs,
 *    and a crown cap on top. You can see it from across the hall.
 *
 * Shape class H (per-column plan, then compares per cell), like the Silk Warren. Every decoration is a pure function of the cell and the plan (decorate.js slab independence).
 */
import {ID} from "../../blocks.js";
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AIR, WATER, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {CS, colIndex} from "../../constants.js";
import {CAMPS, siteId} from "../folk/camps.js";
import {lensMiddle} from "./silk_geom.js";
import {GROUND, WATER_TOP, BED, CELL, RIVER, VILLAGE_FLAT, VILLAGE_EASE, HOUSE, TREE, rivers, riverDistance, towersNear, towerBlock, village, houseBlock, ancientBlock} from "./forest_geom.js";

const ID_NAME = "glowcap_forest";
/** Heights are blocks over the lens middle. The hall opens from CAVERN_FROM blocks inside the rim and is whole CAVERN_WHOLE in; its roof reaches ROOF_MAX (over the rise of the roof at the middle: the lens is thinner at the rim). */
const CAVERN_FROM = 10, CAVERN_WHOLE = 50, ROOF_MAX = 78, ROOF_NOISE = 4, RIM_FLOOR = -2;
/** Rolling hills: height (blocks) and scale (blocks) of the noise over the flat ground. */
const HILL_MAX = 5, HILL_SCALE = 45, ROOF_SCALE = 60;
/** A column is part of the open hall (towers, village, rivers) when its cavern share is over OPEN; a river runs where the share is over RIVER_SHARE. */
const OPEN = 0.5, RIVER_SHARE = 0.4;
/** Rock the shaper keeps over the roof and under the floor so the province's caves do not open into the hall. */
const ROOF_SEAL = 3, FLOOR_SEAL = 3;
/** A column with no water has this plan value (no cell is under it: blocks under the lens bottom). */
const NO_WATER = -128;
/** The ground stays flat this far (blocks) round a tower's stalk and a house's roof, easing out over the next FLAT_EASE. */
const STALK_FLAT = 5, HOUSE_FLAT = 3, FLAT_EASE = 6;
/** The farthest a tower's cap reaches from its stalk (blocks): the plan keeps the towers within this of a column. */
const TOWER_REACH = 17;
/** Ground cover shares of a floor cell (cumulative): spore grass, glow bell, glowcap. Under water, lantern weed. */
const COVER = {grass: 0.2, bell: 0.25, cap: 0.28}, WEED = 0.06;
/** The haze: it lies over the floor within HAZE_HEIGHT cells, where the noise (scale HAZE_SCALE blocks) is over HAZE_OVER. */
const HAZE_HEIGHT = 3, HAZE_SCALE = 9, HAZE_OVER = 0.55;
/** The rim's danglers (glow vines under a roof cell): chance, and the longest. */
const RIM_DANGLER = 0.03, RIM_DANGLER_LONG = 4;
/** The Places spot stands this far from the heart: [nearest, farthest] blocks (the village, in sight of the tree). */
const SPOT_RING = [22, 60];
/** The market: the stall's counter cells, where the trader stands and where the guards stand, as offsets (dx, dz) from its post (the same layout as folk/site.js). */
const MARKET = {post: [0, 0], counter: [[2, -1], [3, -1]], trader: [2, 0], guards: [[-2, 2], [1, 3]], height: 3};
/** The hash salt of the cell rolls. */
const SALT = {cell: 9721};

/** CELL kinds that are a block of one id (the cap colours and the rest); `capColour` below handles the three caps. */
const BLOCK_OF = {
  [CELL.stem]: () => ID.lumstem, [CELL.wall]: () => ID.lumstem, [CELL.gill]: () => ID.lumgill, [CELL.window]: () => ID.lumgill, [CELL.stepLow]: () => ID.cap_step, [CELL.stepHigh]: () => ID.cap_step_hi,
  [CELL.ladder]: () => ID.ladder_w, [CELL.spring]: () => ID.spring_cap, [CELL.floor]: () => ID.oak_planks, [CELL.dangler]: () => ID.dangler,
  [CELL.capBlue]: () => ID.lumcap_blue, [CELL.capViolet]: () => ID.lumcap_violet, [CELL.capPink]: () => ID.lumcap_pink,
};

/** The lens worlds (heart, rivers, village) by seed and lens, so a column does not rebuild them. */
const WORLDS = new Map();

/**
 * Query (reads the warp noise). The world of one lens: its heart (the middle cell), its radius, the rivers and the village.
 *
 * @param {number} seed @param {{x: number, z: number, r: number, y: number}} blob - the lens @returns {object}
 */
function forestWorld(seed, blob) {
  const key = `${seed}:${blob.x}:${blob.z}`;
  if (!WORLDS.has(key)) {
    const middle = lensMiddle(LENSES.warp(seed), blob.x, blob.z), heart = {...middle, cx: Math.floor(middle.x), cz: Math.floor(middle.z), mid: Math.round(blob.y)};
    const world = {seed, heart, radius: blob.r, rivers: rivers(seed)};
    WORLDS.set(key, {...world, village: village(world)});
  }
  return WORLDS.get(key);
}

/**
 * Pure function. How whole the hall is at a column: 0 at the lens rim to 1 from CAVERN_WHOLE blocks in.
 *
 * @param {number} rim - blocks to the lens rim @returns {number}
 * @example hallShare(0) // 0
 * @example hallShare(CAVERN_WHOLE) // 1
 */
export const hallShare = rim => smoothstep(CAVERN_FROM, CAVERN_WHOLE, rim);

/**
 * Pure function. How flat the ground is held at a position by the features that need it: 1 on a village, tower or house footing, easing to 0 over FLAT_EASE (VILLAGE_EASE for the village).
 *
 * @param {{x: number, z: number}} heart @param {{x: number, z: number, stalk: number}[]} towers @param {{x: number, z: number}[]} houses @param {number} x @param {number} z
 * @returns {number} 0..1
 * @example groundFlat({x: 0, z: 0}, [], [], 10, 0) // 1 (in the village)
 * @example groundFlat({x: 0, z: 0}, [], [], 200, 0) // 0
 */
export function groundFlat(heart, towers, houses, x, z) {
  let flat = 1 - smoothstep(VILLAGE_FLAT, VILLAGE_FLAT + VILLAGE_EASE, Math.hypot(x - heart.x, z - heart.z));
  for (const t of towers) flat = Math.max(flat, 1 - smoothstep(t.stalk + STALK_FLAT, t.stalk + STALK_FLAT + FLAT_EASE, Math.hypot(x - t.x, z - t.z)));
  for (const h of houses) flat = Math.max(flat, 1 - smoothstep(HOUSE.roof + HOUSE_FLAT, HOUSE.roof + HOUSE_FLAT + FLAT_EASE, Math.hypot(x - h.x, z - h.z)));
  return flat;
}

/**
 * Pure function. The floor of the hall at a column (blocks over the lens middle): the ground (flat where a feature needs it, hills elsewhere), cut into a river bed near a river.
 *
 * @param {number} share - hallShare @param {number} flat - groundFlat @param {number} hill - noise in 0..1 @param {number|null} river - distance to the nearest river's centre, or null off the rivers
 * @returns {number}
 * @example hallFloor(1, 1, 0.9, null) // -12 (flat: the ground)
 * @example hallFloor(1, 0, 1, null) // -7 (a hilltop)
 * @example hallFloor(1, 1, 0, 0) // -16 (a river's bed)
 */
export function hallFloor(share, flat, hill, river) {
  const ground = GROUND + HILL_MAX * (1 - flat) * hill, bed = river === null ? ground : lerp(BED, ground, smoothstep(RIVER.halfWidth, RIVER.halfWidth + RIVER.bank, river));
  return Math.round(lerp(RIM_FLOOR, bed, share));
}

/** The decoration plan of the biome ID_NAME, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.forest ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

export const GLOWCAP_FOREST = {
  id: ID_NAME, name: "Giant Mushroom Forest", layer: "glowcap", danger: 1, // the common name, for the Places menu and a search for "mushroom forest"
  place: {...bigPlace(GROUPS.mo_mid.id, [180, 250], 95, [-340, -640], [-210, -850], 0.5), first: true}, // owner msgs 249, 293: rare, and not a band of the whole layer; `first`: a set piece needs its whole shape
  cave: 0.3, tunnel: 0.08,
  dry: true, // the layer's own standing water stays out of the hall; the rivers are the plan's
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the floor, the roof and the river water of every column, with the towers near it.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, mid: Int16Array, floor: Int8Array, roof: Int8Array, water: Int8Array, open: Uint8Array, heart: object, world: object, towers: object[], houses: object[]}}
   */
  plan(ctx, D, code) {
    const col = ctx.bio, n = biomeNoise(D.seed, "glowcap"), rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("glowcap_forest: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const world = forestWorld(D.seed, blob), {heart} = world, towers = towersNear(world, rect, TOWER_REACH), houses = world.village.houses.filter(h => Math.hypot(h.x - here[0], h.z - here[1]) < HOUSE_NEAR);
    const p = {owner: ID_NAME, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), water: new Int8Array(AREA).fill(NO_WATER), open: new Uint8Array(AREA), heart, world, towers, houses};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), share = hallShare(col.rim[i]), room = spanRoom(col, i), hill = 0.5 + 0.5 * n.n2(x / HILL_SCALE, z / HILL_SCALE);
      const d = share >= RIVER_SHARE ? riverDistance(world, x + 0.5, z + 0.5) : null, river = d !== null && d < RIVER.halfWidth + RIVER.bank ? d : null;
      const roof = Math.round(ROOF_MAX * share ** 0.6 + ROOF_NOISE * share * n.n2(x / ROOF_SCALE + 50, z / ROOF_SCALE));
      p.mid[k] = col.mid[i];
      p.floor[k] = Math.max(hallFloor(share, groundFlat(heart, towers, houses, x + 0.5, z + 0.5), hill, river), -room.down + FLOOR_SEAL + 1);
      p.roof[k] = Math.min(roof, room.up - ROOF_SEAL - 1);
      if (river !== null) p.water[k] = WATER_TOP;
      if (share >= OPEN) p.open[k] = 1;
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, rock under and over them. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    const f = plan.floor[k], r = plan.roof[k];
    if (col.mid[i] !== plan.mid[k] || r <= f + 1) return v;
    const rel = y - col.mid[i];
    if (rel >= f && rel <= r) return FORCE_AIR;
    if ((rel < f && rel >= f - FLOOR_SEAL) || (rel > r && rel <= r + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** The river water of a column: its height over the lens middle (the plan's), or far under the lens where the column has none. */
  pool: {liquid: "water", top: (plan, k) => plan.water[k]},
  /** Pure function. Wall block of an exposed cell: glow silt on the river bed, glow turf and moon turf on the floor, else the layer's own rock. @example GLOWCAP_FOREST.wall({floor: true, wet: true, r: 0.1}) === ID.glow_silt // true */
  wall: c => c.wet ? (c.r < SILT ? ID.glow_silt : ID.clay) : c.floor ? (c.r < TURF_GLOW ? ID.glowturf : ID.moonturf) : 0,
  /** Command. The forest: the ancient tree, the village, the towers, the haze and the ground cover, by cell; the rim of the hall has only cover. */
  decorate(env, cell) {
    const plan = planOf(env), k = (cell.z + PAD) * SIDE + cell.x + PAD, mid = plan.mid[k];
    if (!mid) return;
    const rel = cell.y - mid;
    if (rel < plan.floor[k] - 1 || rel > plan.roof[k] + 1) return; // a cave of the province over or under the hall is not part of it
    if (cell.c === WATER) { if (cell.floor && cell.r < WEED) place(env, cell.x, cell.y, cell.z, ID.lanternweed, WATER); return; }
    if (cell.c !== AIR) return;
    if (!plan.open[k] || !forestCell(env, cell, plan, k, rel)) cover(env, cell, plan, k, rel);
  },
  /** Query. The Places spot stands in the village, SPOT_RING blocks from the heart. */
  spot: (w, x, y, z, {blob, seed}) => { const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), d = Math.hypot(x + 0.5 - h.x, z + 0.5 - h.z); return d >= SPOT_RING[0] && d <= SPOT_RING[1]; },
  /** Query. The Places spot looks at the heart: the ancient tree. */
  lookAt: ({blob, seed}) => lensMiddle(LENSES.warp(seed), blob.x, blob.z),
  fog: [0.010, 0.028, 0.040], // deep cyan glow
  bed: "forest_bells",
  spawns: [["capback", 3], ["glow_hare", 3], ["glowmoth", 3], ["sporeling", 1]],
  blurb: "A giant mushroom forest. Caps a dozen blocks across stand on stalks as tall as towers, with spirals of shelf steps winding up them and ladders through the caps. Springy caps throw you up to the first one. Two glowing rivers run through it, soft clouds of spores drift over the ground, and in the middle stand a village of gnomes and one ancient mushroom tree, hollow, with a stair up to a chest in its crown.",
  inspect: [
    "A giant mushroom, taller than a tower. A spiral of shelf steps winds up its stalk, and the cap glows from underneath.",
    "Silt on the river bed, full of glowing algae. The whole river is lit from below.",
    "A soft cloud of spores. It glows a little. You can walk through it.",
    "The ancient tree. Its trunk is hollow, and a stair goes round inside it up to a crown as wide as the village.",
  ],
};
/** Share of river bed cells that are glow silt (the rest clay), and of dry floor cells that are glow turf (the rest moon turf). */
const SILT = 0.7, TURF_GLOW = 0.16;
/** A house is kept in a column's plan when its middle is within this many blocks of the column (the hut and its roof stay inside a column's margin). */
const HOUSE_NEAR = 20;

/**
 * Command. Writes a block into a cell of the window that holds `code` (air, by default) and that nothing else has taken. Returns whether it did.
 *
 * @param {object} env - decorate.js env @param {number} x @param {number} y @param {number} z - window cell (y is a world height) @param {number} id @param {number} [code] - the mask code the cell must have
 */
function place(env, x, y, z, id, code = AIR) {
  if (x < 0 || z < 0 || x >= CS || z >= CS || y <= env.wy0 || y >= env.wy1 - 1 || env.code(x, y, z) !== code) return false;
  const i = colIndex(x, y - env.wy0, z);
  if (env.w[i] !== 0) return false;
  env.w[i] = id;
  return true;
}

/**
 * Command. What the hall puts in a cell, in order: the ancient tree, the village (houses, market), the towers. Returns whether the cell was taken.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} k - the cell's column index @param {number} rel - cell height over the lens middle
 * @returns {boolean}
 */
function forestCell(env, cell, plan, k, rel) {
  const {x, y, z, wx, wz, floor} = cell, {heart, towers, houses, world} = plan, gy = rel - GROUND, roll = rand01(hash3(env.seed + SALT.cell, wx, y, wz));
  const dx = wx - heart.cx, dz = wz - heart.cz;
  if (dx * dx + dz * dz <= (TREE.skirtRadius + 1) ** 2) {
    const kind = ancientBlock(dx, gy, dz, world.village.door, roll);
    if (kind) return place(env, x, y, z, BLOCK_OF[kind]());
    if (gy === TREE.chamber && treeChamber(env, cell, dx, dz)) return true;
  }
  for (const h of houses) {
    const hx = wx - h.x, hz = wz - h.z;
    if (hx * hx + hz * hz > (HOUSE.roof + 1) ** 2) continue;
    const kind = houseBlock(h, hx, gy, hz);
    if (kind) return place(env, x, y, z, BLOCK_OF[kind]());
    if (gy === 0 && floor && houseInside(env, cell, h, hx, hz)) return true;
  }
  const m = world.village.market;
  if (gy >= 0 && gy < MARKET.height && Math.abs(wx - m.x) <= MARKET_REACH && Math.abs(wz - m.z) <= MARKET_REACH && marketCell(env, cell, plan, k, gy, wx - m.x, wz - m.z)) return true;
  for (const t of towers) {
    const tx = wx - t.x, tz = wz - t.z;
    if (tx * tx + tz * tz > t.reach * t.reach) continue;
    const kind = towerBlock(t, tx, gy, tz, roll);
    if (kind) return place(env, x, y, z, BLOCK_OF[kind]());
  }
  return false;
}
/** The market stall reaches this far (blocks) from its post, and is this high (the post: two fence blocks and a lamp). */
const MARKET_REACH = 4;

/** Command. The chamber of the ancient tree: the hoard chest in the middle of the floor, a paper lantern at four corners of it. Returns whether the cell took something. */
function treeChamber(env, {x, y, z}, dx, dz) {
  if (dx === 0 && dz === 0) return place(env, x, y, z, ID.hoard_chest);
  return Math.abs(dx) === CHAMBER_LAMP && Math.abs(dz) === CHAMBER_LAMP && place(env, x, y, z, ID.lantern_paper_warm);
}
/** The chamber's lanterns stand this many cells from the chest along each axis. */
const CHAMBER_LAMP = 2;

/**
 * Pure function. The offset (cells) of a spot `d` blocks from a house's middle at `angle` radians from its door (the door faces angle 0).
 *
 * @param {number} face - the house's door angle @param {number} angle @param {number} d @returns {number[]} [dx, dz]
 * @example spotOf(0, 0, 2) // [2, 0]
 * @example spotOf(0, Math.PI, 2) // [-2, 0]
 */
export const spotOf = (face, angle, d) => [Math.round(d * Math.cos(face + angle)), Math.round(d * Math.sin(face + angle))];

/**
 * Command. The inside of a house: the resident gnome in the middle (a spawn point), a paper lantern, a cot against the back wall, a crate and a barrel at the sides.
 *
 * @param {object} env @param {object} cell @param {{face: number}} h @param {number} hx @param {number} hz - the cell's offset from the house's middle
 * @returns {boolean} whether the cell took a block
 */
function houseInside(env, {x, y, z, wx, wz}, h, hx, hz) {
  if (hx === 0 && hz === 0) env.spawns.push({kind: "gnome", x: wx, y, z: wz});
  const furniture = HOUSE_FURNITURE.find(([angle, d]) => { const [fx, fz] = spotOf(h.face, angle, d); return fx === hx && fz === hz; });
  return furniture ? place(env, x, y, z, ID[furniture[2]]) : false;
}
/** The furniture of a house: [angle from the door (radians), distance (blocks), block key]. */
const HOUSE_FURNITURE = [[Math.PI, 2, "cot"], [Math.PI / 4, 2, "lantern_paper_warm"], [Math.PI / 2, 2, "crate"], [-Math.PI / 2, 2, "barrel"]];

/**
 * Command. The market stall at the foot of the tree: a lamp post (two fence blocks and a lantern), a counter of a crate and a barrel, and the people: the trader (a lantern-keeper's stall)
 * and two guards (spawn points of the cave folk, folk/site.js). Returns whether the cell took a block.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} k @param {number} gy - height over the ground @param {number} dx @param {number} dz - offset from the post
 */
function marketCell(env, {x, y, z, wx, wz}, plan, k, gy, dx, dz) {
  const m = plan.world.village.market, id = siteId(m.x, plan.mid[k] + GROUND, m.z), at = ([px, pz]) => px === dx && pz === dz;
  if (at(MARKET.post)) return place(env, x, y, z, gy < 2 ? ID.fence : ID.lantern_paper_warm);
  if (gy !== 0) return false;
  const person = extra => env.spawns.push({kind: "gnome", x: wx, y, z: wz, folk: {id, nook: ID_NAME}, ...extra});
  if (at(MARKET.counter[0])) return place(env, x, y, z, ID.crate);
  if (at(MARKET.counter[1])) return place(env, x, y, z, ID.barrel);
  if (at(MARKET.trader)) person({shop: `folk_${CAMPS[ID_NAME].role}`});
  else if (MARKET.guards.some(at)) person({guard: true});
  return false;
}

/**
 * Command. Ground cover and haze in a cell the forest did not take: spore grass, glow bells and glowcaps on turf; a low haze of spore cloud over the ground in the open hall; and,
 * in the thin rim of the hall, glow vines under the roof.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} k @param {number} rel
 */
function cover(env, {x, y, z, wx, wz, floor, ceil, r}, plan, k, rel) {
  const high = rel - plan.floor[k];
  if (floor) {
    const under = env.w[colIndex(x, y - 1 - env.wy0, z)];
    if (under !== ID.moonturf && under !== ID.glowturf) return;
    if (r < COVER.cap) place(env, x, y, z, r < COVER.grass ? ID.sporegrass : r < COVER.bell ? ID.lumbell : ID.glowcap);
  } else if (plan.open[k] && high >= 1 && high <= HAZE_HEIGHT) {
    if (biomeNoise(env.seed, "glowcap").n3(wx / HAZE_SCALE, y / HAZE_SCALE, wz / HAZE_SCALE) > HAZE_OVER) place(env, x, y, z, ID.spore_cloud);
  } else if (ceil && !plan.open[k] && r < RIM_DANGLER) {
    const n = 1 + Math.floor(r / RIM_DANGLER * RIM_DANGLER_LONG);
    for (let d = 0; d < n; d++) if (!place(env, x, y - d, z, ID.dangler)) break;
  }
}
