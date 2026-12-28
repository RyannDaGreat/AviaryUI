/**
 * What the Flooded Caves put in the water (drowned.js): weed on the beds, the rope lines, and the set pieces of drowned_set.js and drowned_ship.js. Every function is a pure
 * function of the cell and the plan, so each window of the world draws the same thing (decorate.js slab independence).
 *
 * A set piece answers with a KEY; `blockFor` turns it into a block id, the waterlogged twin where the cell is water and the block has one (a lantern or a pane in the water
 * would leave a hole in it otherwise).
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {hash3, rand01} from "../../noise.js";
import {AIR, WATER, SIDE, PAD} from "./kit.js";
import {ZONE, WATER_REL, columnShape, toWorld} from "./drowned_layout.js";
import {shipCell, toShipFrame, HEEL, TRIM} from "./drowned_ship.js";
import {bellCell, vaultCell, campCell, cacheCell, BELL_TOP, BELL_CHAIN} from "./drowned_set.js";

/** Chances per floor cell under water: seaweed, then kelp (cumulative), and the tallest kelp (blocks). The gardens grow more, the wreck's floor less (WEED_SCALE by zone). */
const WEED = {seaweed: 0.05, kelp: 0.075}, KELP_TALLEST = 5;
const WEED_SCALE = {[ZONE.none]: 1, [ZONE.gallery]: 1, [ZONE.gardens]: 2.2, [ZONE.ship]: 0.5};
const SALT = {kelp: 9732};
/** The block each key stands for: [block key, axis rule]. "along" lies the log along the ship's keel, "across" at a right angle to it, "up" stands it. */
export const KEYS = {
  keel: ["oak_log", "along"], plank_old: ["oak_planks"], plank_dark: ["bog_planks"], rib: ["oak_log", "across"], barrel: ["barrel"], crate: ["crate"], chest: ["dg_chest_old"],
  lantern: ["lantern"], lantern_hang: ["hang_lantern"], glass: ["pane_clear"], rail: ["rope_rail"], mast: ["oak_log"], spar: ["oak_log", "across"], air: [null],
  shell: ["copper_verdigris"], rim: ["copper_weathered"], pane: ["pane_clear"], plank: ["oak_planks"], bones: ["dg_bones"], chain: ["chain"],
  plinth: ["stone_brick"], hoard: ["hoard_chest"], pillar: ["chalk_brick"], gilded: ["dg_chest_gilded"], urn: ["old_urn"], coins: ["litter_gold"],
  campfire: ["campfire"], stake: ["oak_log"], rope: ["rope_rail"], lantern_brass: ["lantern_brass"],
};
/**
 * Query. The block id of a key in a cell: the waterlogged twin when the cell is water and the block has one. Throws for a key or a block that does not exist.
 *
 * @param {string} key - a KEYS key @param {boolean} wet - the cell is water @param {string} [axis] - "x" or "z": the world axis the ship's keel runs along
 * @returns {number} block id (0 for air)
 */
export function blockFor(key, wet, axis = "x") {
  const entry = KEYS[key];
  if (!entry) throw new Error(`drowned_props: no block for the key ${key}`);
  let [name, rule] = entry;
  if (name === null) return 0;
  if (rule === "along" || rule === "across") name = `${name}_${(rule === "along") === (axis === "x") ? "x" : "z"}`;
  const id = (wet && ID[`${name}~wet`]) || ID[name];
  if (id === undefined) throw new Error(`drowned_props: the block ${name} does not exist`);
  return id;
}

/**
 * Pure function. The zone a wall cell belongs to: the vault and the abyss own the rock round them (a margin of 2 blocks), every other cell its own column's zone.
 *
 * @param {{zone: Uint8Array, layout: {rooms: object[]}}} plan @param {number} wx @param {number} wz @param {number} k - the cell's column index in the plan
 * @returns {number} a ZONE code
 * @example wallZone({zone: Uint8Array.of(7), layout: {rooms: []}}, 0, 0, 0) // 7
 */
export function wallZone(plan, wx, wz, k) {
  for (const r of plan.layout.rooms) if ((r.zone === ZONE.vault || r.zone === ZONE.abyss) && Math.hypot(wx - r.x, wz - r.z) < r.R + 2) return r.zone;
  return plan.zone[k];
}

/** Pure function. Whether a block id is a plain water cell or air: what a set piece may overwrite. @example overwritable(0) // true */
export const overwritable = id => id === 0 || (id >= ID.water_8 && id <= ID.water_1);

/** Command. Writes a block (or air, `id` 0) into an air or water cell of the window when nothing has taken it. Returns whether it did. */
export function putWet(env, x, y, z, id) {
  if (x < 0 || z < 0 || x >= CS || z >= CS || y <= env.wy0 || y >= env.wy1 - 1) return false;
  const c = env.code(x, y, z);
  if (c !== AIR && c !== WATER) return false;
  const i = colIndex(x, y - env.wy0, z);
  if (!overwritable(env.w[i])) return false;
  env.w[i] = id;
  return true;
}

/**
 * Query (reads the layout). The set pieces of a plan that can reach a rectangle of cells: [{kind, x, z, reach, y0}] with `y0` the world height of the first open cell over
 * the floor at the anchor. The plan keeps this short list so a cell asks only what is near.
 *
 * @param {object} L - layoutOf(...) @param {number} lensMid @param {{x0: number, z0: number, x1: number, z1: number}} rect
 */
export function piecesNear(L, lensMid, rect) {
  const frame = L.frame, one = toWorld(frame, 1, 0), zero = toWorld(frame, 0, 0), across = toWorld(frame, 0, 1);
  const def = [["ship", 24], ["bell", 8], ["camp", 4], ["cache", 4], ["cutEnd", 4]];
  const vault = L.rooms.find(r => r.zone === ZONE.vault);
  const all = [...def.map(([kind, reach]) => ({kind, ...L.sets[kind], reach})), {kind: "vault", x: vault.x, z: vault.z, reach: vault.R}];
  return all.filter(p => p.x + p.reach >= rect.x0 && p.x - p.reach <= rect.x1 && p.z + p.reach >= rect.z0 && p.z - p.reach <= rect.z1)
    .map(p => ({...p, y0: lensMid + columnShape(L, p.x, p.z, 0).floor, eu: {x: one.x - zero.x, z: one.z - zero.z}, ev: {x: across.x - zero.x, z: across.z - zero.z}}));
}

/** Pure function. The key a piece has at a world cell, or null. @param {object} p - a piece of piecesNear @param {number} wx @param {number} y @param {number} wz @param {number} seed */
function pieceKey(p, wx, y, wz, seed, groundY) {
  const dx = wx - p.x, dz = wz - p.z, h = p.kind === "bell" || p.kind === "ship" ? y - p.y0 : y - groundY; // the small pieces stand on the floor of their own column
  switch (p.kind) {
    case "ship": {
      const f = toShipFrame(dx, h - 2, dz, p.eu.x, p.eu.z, p.ev.x, p.ev.z, HEEL, TRIM);
      return shipCell(f.s, f.t, f.h, seed, p.eu.x ? "x" : "z");
    }
    case "bell": return bellCell(dx, dz, h, seed);
    case "vault": return vaultCell(dx, dz, h, seed);
    case "camp": return campCell(dx, dz, h);
    default: return cacheCell(dx, dz, h);
  }
}

/** Angler spots: where an angler hangs over the floor of its room (blocks), the least height the room must have there, and the offsets from the room's middle tried in turn (blocks). */
const ANGLER_UP = 12, ANGLER_ROOM = 14, ANGLER_OFFSETS = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]], ANGLER_BELOW_WATER = 3;

/**
 * Query (reads the layout). The creatures the system holds, as fixed spawn cells: a moray at the far end of each eel hole, and an angler hanging over the floor of the abyss
 * and of the wreck cavern (the first spot of ANGLER_OFFSETS where the room is tall enough). `y` is a world height.
 *
 * @param {object} L - layoutOf(...) @param {number} lensMid
 * @returns {{kind: string, x: number, z: number, y: number}[]}
 * @example creatureCells(layoutOf(1, {cx: 0, cz: 0}), -100).filter(c => c.kind === "moray").length // 11
 */
export function creatureCells(L, lensMid) {
  const morays = L.holes.map(h => ({kind: "moray", x: h.eel.x, z: h.eel.z, y: lensMid + h.eel.y}));
  const anglers = [ZONE.abyss, ZONE.ship].flatMap(zone => {
    const room = L.rooms.find(r => r.zone === zone);
    for (const [dx, dz] of ANGLER_OFFSETS) {
      const x = room.x + dx, z = room.z + dz, shape = columnShape(L, x, z, 0);
      if (shape && shape.roof - shape.floor >= ANGLER_ROOM) return [{kind: "cave_angler", x, z, y: lensMid + Math.min(shape.floor + ANGLER_UP, WATER_REL - ANGLER_BELOW_WATER)}];
    }
    return [];
  });
  return [...morays, ...anglers];
}

/** Pure function. The ship's keel axis in the world, "x" or "z". */
const keelAxis = p => p.eu.x ? "x" : "z";

/**
 * Command. One cell of the Flooded Caves: the set pieces, the rope line, then weed on the beds.
 *
 * @param {object} env - decorate.js env @param {object} cell - {x, y, z, wx, wz, c, floor, ceil, r} @param {object} plan - drowned.js plan
 */
export function decorateDrowned(env, cell, plan) {
  const {x, y, z, wx, wz, c} = cell, k = (z + PAD) * SIDE + x + PAD, wet = c === WATER;
  for (const s of plan.creatures) if (wx === s.x && wz === s.z && y === s.y) env.spawns.push({kind: s.kind, x: wx + 0.5, y, z: wz + 0.5});
  for (const p of plan.pieces) {
    if (Math.abs(wx - p.x) > p.reach || Math.abs(wz - p.z) > p.reach) continue;
    const key = pieceKey(p, wx, y, wz, env.seed, plan.lensMid + plan.floor[k]);
    if (key !== null) { putWet(env, x, y, z, blockFor(key, wet, p.kind === "ship" ? keelAxis(p) : "x")); return; }
  }
  if (plan.rope[k] && ropeCell(env, cell, plan, k)) return;
  if (c === WATER && cell.floor) weed(env, cell, WEED_SCALE[plan.zone[k]] ?? 0);
}

/**
 * Command. The rope line: a rail on the floor along the plan's rope columns, filled up where the floor steps so the line is whole, and a lantern on the posts at its corners and ends.
 * Returns whether it put something.
 */
function ropeCell(env, {x, y, z, wx, wz, c}, plan, k) {
  const rel = y - plan.lensMid, fl = plan.floor[k], wet = c === WATER;
  let top = fl;
  for (const kk of [k + 1, k - 1, k + SIDE, k - SIDE]) if (plan.rope[kk] && plan.floor[kk] > top && plan.floor[kk] - fl <= ROPE_STEP) top = plan.floor[kk];
  if (rel < fl || rel > top) {
    return rel === top + 1 && isNode(plan.layout, wx, wz) && putWet(env, x, y, z, blockFor("lantern", wet));
  }
  return putWet(env, x, y, z, blockFor("rope", wet));
}
/** The tallest step of the floor a rope line is filled over (blocks). */
const ROPE_STEP = 2;

/** Pure function. Whether a column is a corner or an end of a rope line (the posts that carry a lantern). @example isNode({ropes: [{pts: [{x: 1, z: 2}]}]}, 1, 2) // true */
export const isNode = (L, wx, wz) => L.ropes.some(r => r.pts.some(p => p.x === wx && p.z === wz));

/** Command. Seaweed and kelp on a bed cell; `scale` times the usual chances. */
function weed(env, {x, y, z, wx, wz, r}, scale) {
  const {w, wy0, seed} = env;
  if (r < WEED.seaweed * scale) w[colIndex(x, y - wy0, z)] = ID.seaweed;
  else if (r < WEED.kelp * scale) {
    const n = 1 + Math.floor(rand01(hash3(seed + SALT.kelp, wx, y, wz)) * KELP_TALLEST);
    for (let j = 0; j < n && env.code(x, y + j, z) === WATER; j++) w[colIndex(x, y + j - wy0, z)] = ID.kelp;
  }
}
