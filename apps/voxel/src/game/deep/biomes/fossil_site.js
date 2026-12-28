/**
 * The Fossil Gallery as a dig site (owner msg 301: "make each one special"). In the middle of every lens stands one whole skeleton (fossil_bones.js: a rex, a longneck
 * or a leviathan) in an excavation pit, in a domed hall as long as the bones, with two plank avenues leading out of it. Round the pit: a fence with lanterns, lamp masts, a
 * bridge across the pit (when the species leaves room for one), crates, a workbench and dig tools at both ends, and a hoard chest on the pit floor that the Bone Warden guards.
 * The floor of the pit is sand with buried fossils in it (blocks fo_buried and fo_buried_shell: brush them with the Dig Brush, brushing.js). Amber with a beetle, a fern or a feather
 * sits in the walls, and the eye sockets of the skeleton are amber too, so the skull looks back at you in the dark.
 *
 * Shape class H (as the Glowworm Cave): the plan gives each column a floor and a roof relative to the lens middle and the shaper cuts them. The skeleton, the props and the
 * hanging lanterns are written by `decorateColumn` from world positions only: each column asks "what part of which site is here?", writes only its own cells, and only into free
 * air, so every slab and window grows the same dig site (decorate.js slab independence).
 *
 * A leaf file: nooks.js imports it. It must not import nooks.js or biomes/index.js (a cycle).
 */
import {ID} from "../../blocks.js";
import {CS} from "../../constants.js";
import {hash3, rand01} from "../../noise.js";
import {eachSpan, warpFor, warpedOrigin} from "./field.js";
import {AREA, FORCE_AIR, FORCE_ROCK, PAD, SIDE, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {put} from "./nook_props.js";
import {EYE, modelOf, speciesFor} from "./fossil_bones.js";

/** Zones of a plan column, for the paint and the props. */
export const ZONE = {none: 0, hall: 1, pit: 2, avenue: 3};

/** The rim floor (first air cell) under the lens middle, how deep the pit goes, and the share of the pit (from its middle) that is flat bottom; the rest is one-block terraces. */
const FLOOR_REL = -2, PIT_DEPTH = 7, PIT_FLAT = 0.55;
/** The hall: half width of the hall and of the pit (blocks), the margin past the bones at each end, the height of the roof at its rim, and of the dome over it. */
const HALL_B = 27, PIT_B = 17, HALL_MARGIN = 14, RIM_H = 7, DOME_H = 40;
/** The roof is rough by up to ROOF_ROUGH blocks over the middle of the hall; the hall's edge wobbles by WOBBLE of its size at a scale of WOBBLE_SCALE blocks. */
const ROOF_ROUGH = 2, WOBBLE = 0.1, WOBBLE_SCALE = 16;
/** The avenues: half width, height, and the blocks kept short of the lens rim. They run from the hall out to the rim of the lens (where the province's own caves are), plank floored: they are how the hall is walked into. */
const AVENUE_HALF = 4, AVENUE_H = 7, AVENUE_SHORT = 2;
/** Rock kept under the floor and over the roof, and the least air a column needs to be cut. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3, LEAST_AIR = 3;
/** The pit is walled by a fence out to this share of its size (1 is the pit's edge); a gap is left where an avenue and the bridge reach it. */
const RAIL_EP = 1.12, GAP_HALF = 3;
/** Props at each end of the pit: blocks past the pit's end, and across. */
const END_BACK = 3, PROP_ACROSS = 7;
/** Lamp masts (four along each long side of the pit): distance of their column from the pit's edge (blocks), their height, and their places along the pit (shares of its half length). A lantern burns 14 and loses one a block, so a mast lights the bones within about 14 blocks of its top. */
const MAST_OUT = 2, MAST_H = 7, MAST_AT = [0.3, 0.75];
/** Floodlights on long chains from the dome: over the spine at these shares of the pit's half length (two blocks over the skeleton's back), and beside the skeleton at SIDE_LAMP_H over the pit floor. */
const TOP_LAMP_AT = [-0.6, -0.2, 0.2, 0.6], SIDE_LAMP_AT = [-0.55, 0, 0.55], SIDE_LAMP_H = 14, BACK_CLEAR = 2;
/** Work lamps on the pit floor: a lantern on one flat-bottom cell in WORK_LAMP_EVERY on the ring between these shares of the pit's size, to light the legs and the lower ribs. */
const WORK_LAMP_RING = [0.5, 0.62], WORK_LAMP_EVERY = 9;
/** The bridge: its half width, and the heights over the pit floor it must find free (deck, rail, lantern). */
const BRIDGE_HALF = 1, DECK_Y = PIT_DEPTH - 1, BRIDGE_CLEAR = [DECK_Y, DECK_Y + 2];
/** Where the bridge may stand: the least distance from the middle of the pit (blocks) and the step between tries. */
const BRIDGE_FROM = 6, BRIDGE_STEP = 2;
/** Hanging lanterns: one roof column in HANG_ONE_IN where the hall is at most LOW_ROOF high; the chain is HANG_CHAIN [least, most] long. */
const HANG_ONE_IN = 25, LOW_ROOF = 16, HANG_CHAIN = [2, 5];
/** The chest on the pit floor: how far from the middle it may be placed (blocks), tried on a grid of this step; the share of the cells round it that hold a bone pile. */
const CHEST_REACH = 9, CHEST_STEP = 3, CHEST_RING = 0.5;
/** A Places spot stands where at least NEAR_BONES bone blocks lie within SPOT_REACH blocks. */
const NEAR_BONES = 8, SPOT_REACH = 12;
/** Hash salts of the site's rolls. */
const SALT = {species: 9511, axis: 9512, flip: 9513, vflip: 9514, hang: 9515, chain: 9516, ring: 9517, amber: 9518};

/** The sites built so far, by blob hash (a site is a pure function of the blob; this only saves the work). */
const SITES = new Map();

/**
 * Pure function. The local frame of a site at a world column: u runs along the skeleton's spine (the head at negative u, after the shift of the model's middle), v across it.
 *
 * @param {{cx: number, cz: number, axis: number, flip: number, vflip: number}} site @param {number} wx @param {number} wz
 * @returns {number[]} [u, v]
 * @example toLocal({cx: 10, cz: 20, axis: 0, flip: 1, vflip: 1}, 13, 18) // [3, -2]
 * @example toLocal({cx: 10, cz: 20, axis: 1, flip: -1, vflip: 1}, 13, 18) // [2, 3]
 */
export function toLocal(site, wx, wz) {
  const dx = wx - site.cx, dz = wz - site.cz, a = site.axis ? dz : dx, b = site.axis ? dx : dz;
  return [a * site.flip, b * site.vflip];
}

/**
 * Pure function. The world column of a local point (the inverse of toLocal).
 *
 * @param {{cx: number, cz: number, axis: number, flip: number, vflip: number}} site @param {number} u @param {number} v
 * @returns {number[]} [wx, wz]
 * @example fromLocal({cx: 10, cz: 20, axis: 1, flip: -1, vflip: 1}, 2, 3) // [13, 18]
 */
export function fromLocal(site, u, v) {
  const a = u * site.flip, b = v * site.vflip;
  return site.axis ? [site.cx + b, site.cz + a] : [site.cx + a, site.cz + b];
}

/**
 * Pure function. The heights (over the pit floor) of the voxels of a model at a local point, as [y, kind, ...], or undefined.
 * Local u counts from the pit's middle; the model's own u runs from its tail end, so it is shifted by the model's middle.
 *
 * @example siteBones({model: modelOf("rex"), shift: 4}, 0, 0) === modelOf("rex").at(4, 0) // true
 */
export const siteBones = (site, u, v) => site.model.at(u + site.shift, v);

/**
 * Pure function of the blob. One site: the species, the axis, which way the head points, the lengths, the place of the hoard chest, the bridge, the masts and the props.
 * `h` (the blob's hash) picks everything, so every slab that sees the lens builds the same site.
 *
 * @param {{h: number, r: number}} blob - blobOf record @param {number[]} origin - [x, z] the lens's true middle (field.js warpedOrigin)
 * @returns {object} {h, cx, cz, axis, flip, vflip, model, shift, half, A, pitA, reach (how far the avenues run from the middle), bridge, chest, head, props, masts}; chest/bridge/head/props in local u, v, plus the world column `at` of each
 * @example siteOf({h: 7, r: 120}, [10.4, -20.6]).cx // 10
 * @example siteOf({h: 7, r: 120}, [10.4, -20.6]).A > siteOf({h: 7, r: 120}, [10.4, -20.6]).pitA // true
 */
export function siteOf(blob, [ox, oz]) {
  const key = `${blob.h}:${Math.floor(ox)},${Math.floor(oz)}`;
  if (SITES.has(key)) return SITES.get(key);
  const roll = salt => rand01(hash3(blob.h, salt, 0, 0)), model = modelOf(speciesFor(roll(SALT.species)));
  const shift = Math.round((model.u[0] + model.u[1]) / 2), half = Math.ceil(Math.max(shift - model.u[0], model.u[1] - shift));
  const site = {
    h: blob.h, cx: Math.floor(ox), cz: Math.floor(oz), axis: Math.floor(roll(SALT.axis) * 2), flip: roll(SALT.flip) < 0.5 ? 1 : -1, vflip: roll(SALT.vflip) < 0.5 ? 1 : -1,
    model, shift, half, A: half + HALL_MARGIN, pitA: half - 2,
  };
  site.reach = Math.max(site.A, blob.r - AVENUE_SHORT);
  site.bridge = bridgeOf(site);
  site.chest = chestOf(site);
  site.head = [model.head[0] - shift, model.head[1], model.head[2]];
  site.props = propsOf(site);
  site.masts = mastsOf(site);
  site.hangs = hangsOf(site);
  SITES.set(key, site);
  return site;
}

/** Pure function of the site. The u of the bridge over the pit (the first free place from BRIDGE_FROM out on both sides, step BRIDGE_STEP), or null when the bones leave none. */
function bridgeOf(site) {
  const free = u => {
    for (let du = -BRIDGE_HALF - 1; du <= BRIDGE_HALF + 1; du++) for (let v = -PIT_B - 1; v <= PIT_B + 1; v++) {
      const col = siteBones(site, u + du, v);
      if (col) for (let j = 0; j < col.length; j += 2) if (col[j] >= BRIDGE_CLEAR[0] && col[j] <= BRIDGE_CLEAR[1]) return false;
    }
    return true;
  };
  for (let u = BRIDGE_FROM; u < site.pitA - 4; u += BRIDGE_STEP) for (const s of [1, -1]) if (free(s * u)) return s * u;
  return null;
}

/** Pure function of the site. The local [u, v] of the hoard chest: the first cell of a grid round the pit's middle with no bone within two blocks of the floor, else null. */
function chestOf(site) {
  const bare = (u, v) => {
    for (let du = -2; du <= 2; du++) for (let dv = -2; dv <= 2; dv++) {
      const col = siteBones(site, u + du, v + dv);
      if (col) for (let j = 0; j < col.length; j += 2) if (col[j] <= 3) return false;
    }
    return true;
  };
  for (let r = 0; r <= CHEST_REACH; r += CHEST_STEP) for (let a = 0; a < (r ? 8 : 1); a++) {
    const u = Math.round(r * Math.cos(a * Math.PI / 4)), v = Math.round(r * Math.sin(a * Math.PI / 4));
    if (Math.hypot(u / site.pitA, v / PIT_B) < PIT_FLAT * 0.8 && bare(u, v)) return [u, v];
  }
  return null;
}

/** Pure function of the site. The props at both ends of the pit: [{u, v, id}] (local) with the world column of each added as `wx`, `wz`. */
function propsOf(site) {
  const out = [];
  for (const s of [1, -1]) {
    const u = s * (site.pitA + END_BACK);
    out.push({u, v: PROP_ACROSS, id: ID.fo_crate}, {u, v: -PROP_ACROSS, id: ID.barrel}, {u: u + s, v: PROP_ACROSS - 2, id: ID.fo_tools}, {u: u - s, v: -PROP_ACROSS + 2, id: ID.workbench});
  }
  return out.map(p => { const [wx, wz] = fromLocal(site, p.u, p.v); return {...p, wx, wz}; });
}

/** Pure function of the site. The columns of the eight lamp masts, along the long sides of the pit: [{wx, wz}]. */
function mastsOf(site) {
  const out = [];
  for (const s of [1, -1]) for (const t of [1, -1]) for (const at of MAST_AT) out.push(fromLocal(site, s * Math.round(site.pitA * at), t * (PIT_B + MAST_OUT)));
  return out.map(([wx, wz]) => ({wx, wz}));
}

/** Pure function of the site. The floodlights on chains: [{wx, wz, y}], y over the pit floor (the lantern's height). The chain runs from the roof down to it. */
function hangsOf(site) {
  const out = TOP_LAMP_AT.map(at => [Math.round(site.pitA * at), 0, site.model.height + BACK_CLEAR]);
  for (const s of [1, -1]) for (const at of SIDE_LAMP_AT) out.push([Math.round(site.pitA * at), s * (PIT_B + 1), SIDE_LAMP_H]);
  return out.map(([u, v, y]) => { const [wx, wz] = fromLocal(site, u, v); return {wx, wz, y}; });
}

/**
 * Pure function (reads the seeded noise). What a column of a site is: the floor and the roof (blocks relative to the lens middle) and the zone, or null outside the hall and the avenues.
 * The pit is one-block terraces down to a flat bottom; the hall is a dome over an ellipse as long as the bones; an avenue is a plank-floored tunnel along the spine's axis.
 *
 * @param {{n2: Function}} n - biomeNoise(seed, "fossil_hall") @param {object} site @param {number} wx @param {number} wz
 * @returns {{floor: number, roof: number, zone: number}|null}
 * @example profileAt({n2: () => 0}, siteOf({h: 7, r: 120}, [0, 0]), 0, 0).floor // -2 - 7: the flat bottom of the pit
 * @example profileAt({n2: () => 0}, siteOf({h: 7, r: 120}, [0, 0]), 0, 90) // null (far outside)
 */
export function profileAt(n, site, wx, wz) {
  const [u, v] = toLocal(site, wx, wz);
  const e = Math.hypot(u / site.A, v / HALL_B) * (1 + WOBBLE * n.n2(wx / WOBBLE_SCALE, wz / WOBBLE_SCALE));
  if (e < 1) {
    const ep = Math.hypot(u / site.pitA, v / PIT_B), depth = ep >= 1 ? 0 : Math.min(PIT_DEPTH, Math.floor((1 - ep) * PIT_DEPTH / PIT_FLAT) + 1);
    const rough = Math.round(ROOF_ROUGH * (0.5 + 0.5 * n.n2(wx / 9 + 40, wz / 9)) * (1 - e));
    return {floor: FLOOR_REL - depth, roof: FLOOR_REL + RIM_H + Math.round(DOME_H * Math.sqrt(1 - e * e)) - rough, zone: depth ? ZONE.pit : ZONE.hall};
  }
  if (Math.abs(v) <= AVENUE_HALF && Math.abs(u) < site.reach) return {floor: FLOOR_REL, roof: FLOOR_REL + AVENUE_H, zone: ZONE.avenue};
  return null;
}

/**
 * Query (reads the seeded hashes and the warp). The per-column plan: floor, roof and zone (relative to the lens middle) of the hall and its avenues, the true middle's
 * site of each lens, and the lens middle (`mid`) the numbers belong to.
 *
 * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
 * @returns {{owner: string, mid: Int16Array, floor: Int8Array, roof: Int8Array, zone: Uint8Array, sites: object[]}}
 */
export function fossilPlan(ctx, D, code) {
  const col = ctx.bio, warp = warpFor(D.seed), n = biomeNoise(D.seed, "fossil_hall");
  const p = {owner: "fossil_gallery", mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), zone: new Uint8Array(AREA), sites: []};
  const seen = new Set();
  eachSpan(col, code, (k, i) => {
    if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
    const b = col.blob[i], site = siteOf(b, warpedOrigin(warp, b.x, b.z));
    if (!seen.has(site.h)) { seen.add(site.h); p.sites.push({site, mid: col.mid[i]}); }
    const [x, z] = columnPos(ctx, k), prof = profileAt(n, site, x, z);
    if (!prof) return;
    const room = spanRoom(col, i), floor = Math.max(prof.floor, -(room.down - FLOOR_SEAL - 1)), roof = Math.min(prof.roof, room.up - ROOF_SEAL - 1);
    if (roof - floor < LEAST_AIR) return;
    p.mid[k] = col.mid[i]; p.floor[k] = floor; p.roof[k] = roof; p.zone[k] = prof.zone;
  });
  return p;
}

/** Pure function. A new cave value: air from the floor to the roof, rock under the floor and over the roof. Where the plan is empty, the province's value. */
export function fossilShaper(v, x, y, z, w, col, i, D, plan, k) {
  if (!plan.zone[k] || col.mid[i] !== plan.mid[k]) return v;
  const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
  if (rel >= floor && rel <= roof) return FORCE_AIR;
  if ((rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
  return v;
}

/** Share of exposed cells that are checked for amber (the noise is only read for these), the noise scale (blocks) and the level the noise must pass for a lump. */
const AMBER_CHECK = 0.14, AMBER_SCALE = 5, AMBER_OVER = 0.55;
/** Cumulative shares of the amber kinds: clear, beetle, fern (the rest is feather). */
const AMBER_KINDS = [0.5, 0.75, 0.92];
/** Shares (cumulative on one roll) of a pit floor cell: buried bone, buried shell, sand (the rest is gravel); of a hall floor cell: gravel, dirt (the rest chalk). */
const PIT_FLOOR = [0.03, 0.045, 0.6], HALL_FLOOR = [0.35, 0.7];
/** A buried fossil in a wall or roof: the roll must be over this. */
const WALL_BURIED = 0.994;

/**
 * Pure function of the cell (reads the seeded noise). The wall block of an exposed cell (paint.js): sand with buried fossils on the pit floor, gravel and dirt on the hall floor,
 * planks on the avenues, and fossil stone and chalk elsewhere, with amber lumps and now and then a buried fossil in the walls. 0 is the layer's own rock.
 *
 * @param {{r: number, y: number, floor: boolean, ceiling: boolean}} c @param {number} wx @param {number} wz @param {number} seed @param {{zone: Uint8Array}|null} plan @param {number} k
 * @returns {number} a block id, or 0
 * @example fossilWall({r: 0.01, y: -250, floor: true}, 3, 0, 0, 1, {zone: Uint8Array.of(ZONE.pit)}, 0) === ID.fo_buried // true
 * @example fossilWall({r: 0.5, y: -250, floor: true}, 3, 0, 0, 1, {zone: Uint8Array.of(ZONE.avenue)}, 0) === ID.oak_planks // true
 */
export function fossilWall(c, code, wx, wz, seed, plan, k) {
  const zone = plan?.zone[k] ?? ZONE.none;
  if (c.floor && zone === ZONE.pit) return c.r < PIT_FLOOR[0] ? ID.fo_buried : c.r < PIT_FLOOR[1] ? ID.fo_buried_shell : c.r < PIT_FLOOR[2] ? ID.sand : ID.gravel;
  if (c.floor && zone === ZONE.avenue) return ID.oak_planks;
  if (c.floor && zone === ZONE.hall) return c.r < HALL_FLOOR[0] ? ID.gravel : c.r < HALL_FLOOR[1] ? ID.dirt : ID.chalk;
  if (c.r > WALL_BURIED) return c.r > (1 + WALL_BURIED) / 2 ? ID.fo_buried_shell : ID.fo_buried;
  if (c.r < AMBER_CHECK && biomeNoise(seed, "amber").n3(wx / AMBER_SCALE, c.y / AMBER_SCALE, wz / AMBER_SCALE) > AMBER_OVER) {
    const roll = rand01(hash3(seed + SALT.amber, wx, c.y, wz));
    return roll < AMBER_KINDS[0] ? ID.fo_amber_clear : roll < AMBER_KINDS[1] ? ID.fo_amber_beetle : roll < AMBER_KINDS[2] ? ID.fo_amber_fern : ID.fo_amber_feather;
  }
  return c.r < 0.5 ? ID.fossil_stone : c.r < 0.75 ? ID.chalk : 0;
}

/**
 * Command. Writes the dig site into the free air of one column window: the skeleton, the chest, the fence, the masts, the bridge, the props, the light over the skull and the
 * hanging lanterns of the low roof. Every cell comes from its world position and the site, never from what a neighbouring column holds.
 *
 * @param {object} env - decorate.js env
 */
export function decorateFossil(env) {
  const plan = env.ctx.plans.find(p => p?.owner === "fossil_gallery");
  if (!plan?.sites.length) return;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const k = (z + PAD) * SIDE + (x + PAD), wx = env.x0 + x, wz = env.z0 + z;
    for (const {site, mid} of plan.sites) {
      if (plan.zone[k] && plan.mid[k] === mid) columnOf(env, plan, k, x, z, wx, wz, site, mid);
    }
  }
}

/** Command. One column of one site (see decorateFossil). */
function columnOf(env, plan, k, x, z, wx, wz, site, mid) {
  const [u, v] = toLocal(site, wx, wz), pit = mid + FLOOR_REL - PIT_DEPTH, rim = mid + FLOOR_REL, floorY = mid + plan.floor[k], roofY = mid + plan.roof[k], zone = plan.zone[k];
  const col = siteBones(site, u, v);
  if (col) for (let j = 0; j < col.length; j += 2) put(env, x, pit + col[j], z, col[j + 1] === EYE ? ID.fo_amber_clear : ID.bone_block);
  for (const h of site.hangs) if (h.wx === wx && h.wz === wz) floodlight(env, x, z, pit + h.y, roofY);
  if (zone === ZONE.pit) {
    const ep = Math.hypot(u / site.pitA, v / PIT_B);
    if (ep >= WORK_LAMP_RING[0] && ep <= WORK_LAMP_RING[1] && (u * 3 + v * 5 + 90) % WORK_LAMP_EVERY === 0) put(env, x, floorY, z, ID.lantern);
  }
  if (site.chest && zone === ZONE.pit) chestAt(env, site, x, floorY, z, u, v, wx, wz);
  if (zone === ZONE.hall) {
    for (const p of site.props) if (p.wx === wx && p.wz === wz) put(env, x, floorY, z, p.id);
    for (const m of site.masts) if (m.wx === wx && m.wz === wz) mast(env, x, floorY, z);
    const ep = Math.hypot(u / site.pitA, v / PIT_B), onBridge = site.bridge !== null && Math.abs(u - site.bridge) <= BRIDGE_HALF + 1 && Math.abs(v) <= PIT_B + 2;
    if (ep < RAIL_EP && !onBridge && !gap(site, u, v)) {
      put(env, x, floorY, z, ID.fence);
      if ((u * 3 + v * 5) % 7 === 0) put(env, x, floorY + 1, z, ID.lantern);
    }
  }
  if (site.bridge !== null && Math.abs(u - site.bridge) <= BRIDGE_HALF && Math.abs(v) <= PIT_B + 1 && (zone === ZONE.pit || zone === ZONE.hall)) bridge(env, site, x, z, u, v, rim);
  if (u === site.head[0] && v === site.head[2]) for (let y = pit + site.head[1] + 3; y <= roofY; y++) put(env, x, y, z, ID.light_shaft);
  if (roofY - floorY <= LOW_ROOF && rand01(hash3(env.seed + SALT.hang, wx, 0, wz)) < 1 / HANG_ONE_IN) hang(env, x, roofY, z, wx, wz);
}

/** Pure function. Whether a rim cell is in a gap of the fence: where an avenue reaches the pit (along the axis) and next to the bridge. @example gap({pitA: 40, bridge: null}, 41, 0) // true */
const gap = (site, u, v) => Math.abs(v) <= GAP_HALF && Math.abs(u) > site.pitA * 0.7;

/** Command. The hoard chest on the pit floor with a ring of bone piles round half of its cells (a hoard chest is what the Bone Warden keeps: biome `boss`, lairs.js). */
function chestAt(env, site, x, floorY, z, u, v, wx, wz) {
  const du = u - site.chest[0], dv = v - site.chest[1];
  if (!du && !dv) put(env, x, floorY, z, ID.hoard_chest);
  else if (Math.abs(du) <= 1 && Math.abs(dv) <= 1 && rand01(hash3(env.seed + SALT.ring, wx, 0, wz)) < CHEST_RING) put(env, x, floorY, z, ID.dg_bones);
}

/** Command. A floodlight: a lantern hung at height `y` on a chain from the roof cell `roofY`. */
function floodlight(env, x, z, y, roofY) {
  for (let j = roofY; j > y; j--) put(env, x, j, z, ID.chain);
  put(env, x, y, z, ID.hang_lantern);
}

/** Command. A lamp mast: a log post MAST_H high with a lantern on top. */
function mast(env, x, floorY, z) {
  for (let j = 0; j < MAST_H; j++) put(env, x, floorY + j, z, ID.oak_log);
  put(env, x, floorY + MAST_H, z, ID.lantern);
}

/** Command. The bridge over the pit: plank deck level with the rim, a fence on both long edges with a lantern every sixth cell, and a log post down to the floor at each outer cell. */
function bridge(env, site, x, z, u, v, rim) {
  put(env, x, rim - 1, z, ID.oak_planks);
  if (Math.abs(u - site.bridge) === BRIDGE_HALF) {
    put(env, x, rim, z, ID.fence);
    if (v % 6 === 0) put(env, x, rim + 1, z, ID.lantern);
  }
  if (Math.abs(u - site.bridge) === BRIDGE_HALF && Math.abs(v) % 9 === 0) for (let y = rim - 2; y > rim - PIT_DEPTH - 2 && put(env, x, y, z, ID.oak_log); y--);
}

/** Command. A lantern on a chain from the roof cell, the chain 2 to 5 long (HANG_CHAIN). */
function hang(env, x, roofY, z, wx, wz) {
  const len = HANG_CHAIN[0] + Math.floor(rand01(hash3(env.seed + SALT.chain, wx, 0, wz)) * (HANG_CHAIN[1] - HANG_CHAIN[0] + 1));
  for (let j = 0; j < len; j++) put(env, x, roofY - j, z, ID.chain);
  put(env, x, roofY - len, z, ID.hang_lantern);
}

/**
 * Query (reads blocks). Whether a standing spot is among the bones of a skeleton: NEAR_BONES bone blocks within SPOT_REACH blocks (counted on a grid of 2 blocks).
 *
 * @param {{getBlock: Function}} w @param {number} x @param {number} y @param {number} z
 * @returns {boolean}
 */
export function bonesNear(w, x, y, z) {
  let n = 0;
  for (let dx = -SPOT_REACH; dx <= SPOT_REACH; dx += 2) for (let dz = -SPOT_REACH; dz <= SPOT_REACH; dz += 2) for (let dy = 0; dy <= SPOT_REACH; dy += 2) {
    if (w.getBlock(x + dx, y + dy, z + dz) === ID.bone_block && ++n >= NEAR_BONES) return true;
  }
  return false;
}
