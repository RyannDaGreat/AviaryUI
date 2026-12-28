/**
 * Ways into the Larkspur Deep Annex from the overworld. Every annex has one surface entrance over its entrance lift, picked by the ground it
 * stands in (natural.js `entryFor`):
 *   ruin       - the mossy ruin of 2.1 (plan.js drawRuin), in green woods and meadows;
 *   cornfield  - a lone door standing in the middle of a cornfield; open it and the lift plate is right behind it, flush with the soil;
 *   rainforest - a patch of big rainforest round the ruin, and west of it a mat of weeds over a drop shaft: step on it and you fall down the
 *                shaft into a pool in the intake room, which a short passage joins to the hall.
 * Pure plan pieces (ops in the plan's frame) and column drawers (surface blocks), like plan.js. The lift and the hall are plan.js's.
 */
import {ID} from "../blocks.js";
import {levelTerrain, discTarget} from "../structures/kit.js";
import {buildTree} from "../trees.js";
import {rng, hash3} from "../noise.js";
import {CH_H, PIT_DEPTH, TIER_Y, LIFT_SIDE, RUIN_RADIUS} from "./constants.js";

/** The entrance kinds, in the order the world generator may pick them (natural.js). */
export const ENTRY = {ruin: "ruin", cornfield: "cornfield", rainforest: "rainforest"};

/** Cornfield: radius of the field round the door, width of the blend back to natural ground, and how far in front of the door a visitor arrives. */
export const FIELD_RADIUS = 26, FIELD_BLEND = 8, DOOR_VIEW = 7;
/** Every this many rows (z) of corn one row is left open: a furrow you can see along, so the field reads as planted. */
const FURROW_EVERY = 4;

/** Rainforest: radius of the forest round the ruin, the grid step and jitter of the tree spots, and the clear ring round the ruin and the trap. */
export const FOREST_RADIUS = 60;
const TREE_STEP = 7, TREE_JITTER = 5, CLEAR_RUIN = RUIN_RADIUS - 3, CLEAR_TRAP = 5;
/** Giant trees: share of the tree spots, trunk height range and crown radius range (blocks). */
const GIANT_SHARE = 0.22, GIANT_H = [22, 31], GIANT_CROWN = [6, 9];
/** The other trees of the forest, picked by weight (trees.js kinds). */
const TREE_MIX = [["oak", 4], ["willow", 2], ["palm", 2], ["baobab", 1], ["bog", 2]];
/** Undergrowth shares of a forest floor cell, in order: fern, big fern, lush grass, bush, nothing. */
const UNDER = [0.2, 0.14, 0.24, 0.04];
/** The ground a forest grows on (the tops of natural ground), and the share of it that turns to moss. */
const FOREST_FLOOR = new Set([ID.grass, ID.dirt, ID.lushmoss, ID.mossstone].filter(id => id !== undefined)), MOSS_SHARE = 0.35;
/** Share of the hanging cells under a giant crown that grow a vine, and the longest vine (blocks). */
const VINE_SHARE = 0.25, VINE_MAX = 6;

/** Width of the blend from the levelled disc round the ruin back to natural ground (plan.js drawGround uses the same). */
export const GROUND_BLEND = 6;
/** Intake room of the rainforest entrance (local u, v of its interior), its pool (3 x 3, PIT_DEPTH - 1 deep) and the passage to the hall. */
export const INTAKE = {u: [-21, -15], v: [-3, 3], pool: [-19, -17], poolV: [-1, 1], passage: [-14, -5], passageV: [-1, 1]};
/** The drop shaft: its middle (local u, v) and its half size; it is lined with dark panels and a light every LIGHT_STEP blocks. */
const SHAFT = {u: -18, v: 0, half: 1}, LIGHT_STEP = 5;
/** Least fall (blocks, surface to the pool's water) for the rainforest entrance: under it the drop is not much of a drop. */
export const MIN_DROP = 16;

/**
 * Pure function. The pieces of the plan an entrance adds underground: for the rainforest, the intake room, pool, passage and drop shaft
 * (ops through the plan context `k`, rooms and zones in `k.lab`). Nothing for the others.
 *
 * @param {object} k - plan.js plan context {lab, X, Z, lbox, lput}
 * @param {string} entry - an ENTRY value
 * @returns {void}
 */
export function buildEntryUnder(k, entry) {
  if (entry !== ENTRY.rainforest) return;
  const {lab, X, Z, lbox, lput} = k, F = TIER_Y[0], L = lab.L, I = INTAKE, S = SHAFT;
  const [u0, u1] = I.u, [v0, v1] = I.v;
  lbox(u0 - 1, F - PIT_DEPTH - 2, v0 - 1, -5, F + CH_H, v1 + 1, "lab_panel_dark"); // the hull of the room and the passage, up to the hall's west wall
  lbox(u0, F, v0, u1, F + CH_H - 1, v1, "air");
  lbox(u0, F - 1, v0, u1, F - 1, v1, "lab_floor_white");
  lbox(u0, F + CH_H, v0, u1, F + CH_H, v1, "lab_ceiling");
  for (const [lu, lv] of [[u0 + 1, v0 + 1], [u1 - 1, v0 + 1], [u0 + 1, v1 - 1], [u1 - 1, v1 - 1]]) lput(lu, F + CH_H, lv, "lab_light");
  // the pool: water from its floor up to the floor surface, a white rim
  const [pu0, pu1] = I.pool, [pv0, pv1] = I.poolV;
  lbox(pu0 - 1, F - PIT_DEPTH + 1, pv0 - 1, pu1 + 1, F - 1, pv1 + 1, "lab_panel_white");
  lbox(pu0, F - PIT_DEPTH + 2, pv0, pu1, F - 1, pv1, "water_8");
  // the passage to the hall: 3 wide, 3 tall, through the hall's west wall
  const [qu0, qu1] = I.passage, [qv0, qv1] = I.passageV, PASSAGE_H = 3;
  lbox(qu0, F, qv0, qu1, F + PASSAGE_H - 1, qv1, "air");
  lbox(qu0, F - 1, qv0, qu1, F - 1, qv1, "lab_floor");
  lbox(qu0, F + PASSAGE_H, qv0, qu1, F + PASSAGE_H, qv1, "lab_ceiling");
  lput((qu0 + qu1) >> 1, F + PASSAGE_H, 0, "lab_light");
  lbox(qu1 + 1, F, qv0, qu1 + 1, F + PASSAGE_H - 1, qv1, "air"); // the hall's west wall (u -5)
  // the drop shaft: from the room's ceiling up to just under the weed mat, lined, with a light in the lining now and then
  const su0 = S.u - S.half, su1 = S.u + S.half, sv0 = S.v - S.half, sv1 = S.v + S.half;
  lbox(su0 - 1, F + CH_H, sv0 - 1, su1 + 1, L - 1, sv1 + 1, "lab_panel_dark");
  lbox(su0, F + CH_H, sv0, su1, L - 1, sv1, "air");
  for (let y = F + CH_H + 2; y < L - 2; y += LIGHT_STEP) lput(su0 - 1, y, S.v, "lab_light");
  lab.rooms.push({kind: "intake", tier: 0, y0: F, y1: F + CH_H - 1, x0: X(u0), x1: X(u1), z0: Z(v0), z1: Z(v1)});
  lab.rooms.push({kind: "passage", tier: 0, y0: F, y1: F + PASSAGE_H - 1, x0: X(qu0), x1: X(qu1 + 1), z0: Z(qv0), z1: Z(qv1)});
  lab.entries.push({x0: X(su0 - 1), y0: F + CH_H, z0: Z(sv0 - 1), x1: X(su1 + 1), y1: L + 2, z1: Z(sv1 + 1)}); // the shaft: SADOS sees you fall
  lab.trap = {x0: X(su0), z0: Z(sv0), x1: X(su1), z1: Z(sv1), y: L, pool: [X(S.u), F - 1, Z(S.v)]};
}

/**
 * Pure function. The fall of a rainforest drop at ground level L (blocks from the weed mat to the pool's water).
 *
 * @example dropOf(55) // 24
 */
export const dropOf = L => L - (TIER_Y[0] - 1);

/**
 * Pure function. The arrival spot and the surface rect of an entrance (the rect is what its column drawers touch).
 *
 * @param {object} lab - plan lab {ox, oz, L}
 * @param {string} entry
 * @returns {{view: object, rect: number[]|null, centre: number[]}} centre: what an arrival looks at (places.js centreOf)
 *
 * @example entryView({ox: 0, oz: 0, L: 50}, "cornfield").view.z // 7.5
 */
export function entryView(lab, entry) {
  const {ox, oz, L} = lab;
  if (entry === ENTRY.cornfield) {
    const r = FIELD_RADIUS + FIELD_BLEND;
    return {view: {x: ox + 0.5, y: L + 1, z: oz + DOOR_VIEW + 0.5, yaw: 0, pitch: 0}, rect: [ox - r, oz - r, ox + r, oz + r], centre: [ox, oz + (LIFT_SIDE >> 1) + 1]};
  }
  if (entry === ENTRY.rainforest) {
    const r = FOREST_RADIUS + TREE_STEP;
    // facing the weed mat from the south-east, four blocks off, so it is in plain sight once you know
    return {view: {x: ox + SHAFT.u + 3.5, y: L + 1, z: oz + SHAFT.v + 4.5, yaw: Math.PI / 4, pitch: -0.25}, rect: [ox - r, oz - r, ox + r, oz + r], centre: [ox + SHAFT.u, oz + SHAFT.v]};
  }
  return {view: {x: ox + 0.5, y: L + 1, z: oz + RUIN_RADIUS - 3 + 0.5, yaw: 0, pitch: 0}, rect: null, centre: [ox, oz]};
}

/* ------------------------------------------------------------------ the cornfield */

/**
 * Command. The cornfield: levels a disc round the door and plants rows of corn two blocks tall (a furrow every few rows), keeping the lift
 * plate's cells and the door's row clear (drawDoor stands the door there after the shaft is cut).
 *
 * @param {object} b - column builder
 * @param {object} lab - plan lab {ox, oz, L, seed}
 */
export function drawCornfield(b, lab) {
  const {ox, oz, L} = lab, half = LIFT_SIDE >> 1;
  levelTerrain(b, discTarget(ox, oz, L, FIELD_RADIUS, FIELD_BLEND), 12);
  for (let z = oz - FIELD_RADIUS; z <= oz + FIELD_RADIUS; z++) for (let x = ox - FIELD_RADIUS; x <= ox + FIELD_RADIUS; x++) {
    if (!b.inside(x, z) || Math.hypot(x - ox, z - oz) > FIELD_RADIUS - edgeRag(lab.seed, x, z)) continue;
    const onPlate = Math.abs(x - ox) <= half && Math.abs(z - oz) <= half, atDoor = Math.abs(x - ox) <= 1 && z === oz + half + 1;
    if (onPlate || atDoor) continue;
    b.set(x, L, z, ID.tilled);
    if (((z - oz) % FURROW_EVERY + FURROW_EVERY) % FURROW_EVERY === 2 && Math.abs(x - ox) > 2) continue; // a furrow, except right by the door
    b.set(x, L + 1, z, ID.corn_stalk); b.set(x, L + 2, z, ID.corn_top);
  }
}

/**
 * Command. The lone door of the cornfield, in its frame on the lift plate's south edge, facing south: open it and step north onto the plate.
 *
 * @param {object} b - column builder
 * @param {object} lab - plan lab {ox, oz, L}
 */
export function drawDoor(b, lab) {
  const {ox, oz, L} = lab, half = LIFT_SIDE >> 1;
  // the door: a plain wooden frame (two posts and a lintel) with a panelled door, facing south onto the field
  const dz = oz + half + 1;
  for (const px of [ox - 1, ox + 1]) for (let y = L + 1; y <= L + 2; y++) b.set(px, y, dz, ID.oak_log);
  for (let x = ox - 1; x <= ox + 1; x++) b.set(x, L + 3, dz, ID.oak_log);
  b.set(ox, L, dz, ID.oak_planks);
  b.mb("door_panel_oak", ox, L + 1, dz, 2);
}

/** Pure function. How ragged the edge of a round field or forest is at a cell (0..2 blocks). @example edgeRag(1, 5, 5) >= 0 // true */
const edgeRag = (seed, x, z) => (hash3(seed, x, z, 9131) >>> 0) % 3;

/* ------------------------------------------------------------------ the rainforest */

/**
 * Pure function. The trees of the rainforest round an annex: giant emergent trees and a mix of the world's trees, on a jittered grid inside
 * FOREST_RADIUS, none in the clear rings round the ruin and the weed mat. Deterministic per annex.
 *
 * @param {object} lab - plan lab {ox, oz, seed}
 * @returns {Array<{x: number, z: number, kind: string, seed: number, h?: number, crown?: number}>}
 *
 * @example forestTrees({ox: 0, oz: 0, seed: 1}).length > 100 // true
 */
export function forestTrees(lab) {
  const {ox, oz, seed} = lab, out = [], tx = ox + SHAFT.u, tz = oz + SHAFT.v, total = TREE_MIX.reduce((a, [, w]) => a + w, 0);
  for (let gz = -FOREST_RADIUS; gz <= FOREST_RADIUS; gz += TREE_STEP) for (let gx = -FOREST_RADIUS; gx <= FOREST_RADIUS; gx += TREE_STEP) {
    const r = rng(hash3(seed, ox + gx, oz + gz, 4417));
    const x = ox + gx + Math.floor((r() - 0.5) * TREE_JITTER), z = oz + gz + Math.floor((r() - 0.5) * TREE_JITTER);
    if (Math.hypot(x - ox, z - oz) > FOREST_RADIUS || Math.hypot(x - ox, z - oz) < CLEAR_RUIN || Math.hypot(x - tx, z - tz) < CLEAR_TRAP) continue;
    const s = Math.floor(r() * 2 ** 31);
    if (r() < GIANT_SHARE) { out.push({x, z, kind: "giant", seed: s, h: GIANT_H[0] + Math.floor(r() * (GIANT_H[1] - GIANT_H[0] + 1)), crown: GIANT_CROWN[0] + Math.floor(r() * (GIANT_CROWN[1] - GIANT_CROWN[0] + 1))}); continue; }
    let w = r() * total, kind = TREE_MIX[0][0];
    for (const [k, kw] of TREE_MIX) { if ((w -= kw) < 0) { kind = k; break; } }
    out.push({x, z, kind, seed: s});
  }
  return out;
}

/**
 * Pure function. The cells of a giant rainforest tree relative to its base: a 2 x 2 trunk, buttress roots, a few side boughs and a wide flat
 * crown on top, with vines hanging from the crown's underside. [dx, dy, dz, id].
 *
 * @param {{seed: number, h: number, crown: number}} t
 * @returns {Array<number[]>}
 *
 * @example giantCells({seed: 3, h: 24, crown: 7}).some(c => c[1] === 23 && c[3] === ID.oak_log) // true
 */
export function giantCells({seed, h, crown}) {
  const r = rng(seed), cells = [], log = ID.oak_log, leaf = ID.oak_leaves;
  for (let y = 0; y < h; y++) for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) cells.push([dx, y, dz, log]);
  for (const [dx, dz, len] of [[-1, 0, 3], [2, 1, 3], [0, -1, 2], [1, 2, 2], [-1, 1, 2], [2, 0, 2]]) for (let y = 0; y < len; y++) cells.push([dx, y, dz, log]); // buttress roots
  const crownY = h - 2, THICK = 3;
  for (let dy = 0; dy < THICK; dy++) {
    const rad = crown - dy * 1.5;
    for (let dz = -Math.ceil(rad); dz <= Math.ceil(rad) + 1; dz++) for (let dx = -Math.ceil(rad); dx <= Math.ceil(rad) + 1; dx++) {
      const d = Math.hypot(dx - 0.5, dz - 0.5);
      if (d > rad || (d > rad - 1 && r() < 0.35)) continue;
      cells.push([dx, crownY + dy, dz, leaf]);
      if (dy === 0 && d > 2 && r() < VINE_SHARE) for (let k = 1; k <= 1 + Math.floor(r() * VINE_MAX); k++) cells.push([dx, crownY - k, dz, ID.hangvine]);
    }
  }
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // two boughs out of the upper trunk, each with a tuft of leaves
    if (r() < 0.5) continue;
    const by = Math.floor(h * 0.6 + r() * h * 0.2), len = 3 + Math.floor(r() * 3);
    for (let i = 1; i <= len; i++) cells.push([(ax > 0 ? 1 : 0) + ax * i, by + (i >> 1), (az > 0 ? 1 : 0) + az * i, log]);
    const ex = (ax > 0 ? 1 : 0) + ax * len, ez = (az > 0 ? 1 : 0) + az * len, ey = by + (len >> 1);
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dz) <= 3) { cells.push([ex + dx, ey + 1, ez + dz, leaf]); if (Math.abs(dx) + Math.abs(dz) <= 1) cells.push([ex + dx, ey + 2, ez + dz, leaf]); }
  }
  return cells;
}

/** The memo key of the tree list (drawRainforest). */
const TREE_LIST = "trees";
/** Largest horizontal reach (blocks) of any tree of the forest from its base: a giant's crown plus its boughs. */
const FOREST_REACH = GIANT_CROWN[1] + 4;

/**
 * Command. The rainforest: undergrowth on every floor cell, moss on the ground, the trees of `forestTrees`, and the weed mat over the drop
 * shaft with ferns round it so it does not stand out. Column by column: each column draws only the trees that reach into it.
 *
 * @param {object} b - column builder
 * @param {object} lab - plan lab {ox, oz, L, seed, trap}
 * @param {Map} memo - the tree list and the cells of each tree, kept between the columns of one plan (both are pure, so they are made once)
 */
export function drawRainforest(b, lab, memo) {
  const {ox, oz, L, seed, trap} = lab, gen = b.ctx.gen, level = discTarget(ox, oz, L, lab.groundR, GROUND_BLEND);
  for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) {
    const d = Math.hypot(x - ox, z - oz);
    if (d > FOREST_RADIUS - edgeRag(seed, x, z) || d < RUIN_RADIUS + 1) continue;
    const g = b.groundAt(x, z), above = b.get(x, g + 1, z), top = b.get(x, g, z);
    if (above !== 0 || !FOREST_FLOOR.has(top)) continue; // open natural ground only: roads, farms and shrines stay as they are
    const r = (hash3(seed, x, z, 515) >>> 0) / 4294967296;
    if (r < MOSS_SHARE && top !== ID.lushmoss) b.set(x, g, z, ID.lushmoss);
    const kind = r < UNDER[0] ? ID.fern : r < UNDER[0] + UNDER[1] ? ID.fern_big : r < UNDER[0] + UNDER[1] + UNDER[2] ? ID.grass_lush : r < UNDER[0] + UNDER[1] + UNDER[2] + UNDER[3] ? ID.bush : 0;
    if (kind) b.set(x, g + 1, z, kind);
  }
  if (!memo.has(TREE_LIST)) memo.set(TREE_LIST, forestTrees(lab));
  for (const t of memo.get(TREE_LIST)) {
    if (t.x + FOREST_REACH < b.x0 || t.x - FOREST_REACH > b.x1 || t.z + FOREST_REACH < b.z0 || t.z - FOREST_REACH > b.z1) continue;
    const natural = gen.surfaceY(t.x, t.z), base = (level(t.x, t.z, natural) ?? natural) + 1; // on the levelled ground near the ruin, the natural ground beyond
    if (!memo.has(t)) memo.set(t, t.kind === "giant" ? giantCells(t) : buildTree(t.kind, rng(t.seed), {big: 1}).map(([dx, dy, dz, id]) => [dx, dy, dz, id]));
    for (const [dx, dy, dz, id] of memo.get(t)) {
      const x = t.x + dx, y = base + dy, z = t.z + dz;
      if (!b.inside(x, z)) continue;
      const old = b.get(x, y, z);
      if (old === 0 || old === -1 || blockIsSoft(old)) b.set(x, y, z, id);
    }
  }
  if (!trap) return;
  for (let z = trap.z0; z <= trap.z1; z++) for (let x = trap.x0; x <= trap.x1; x++) { b.set(x, trap.y, z, ID.lab_weeds); b.set(x, trap.y + 1, z, 0); }
  for (let z = trap.z0 - 1; z <= trap.z1 + 1; z++) for (let x = trap.x0 - 1; x <= trap.x1 + 1; x++) { // ferns round the mat
    if (x >= trap.x0 && x <= trap.x1 && z >= trap.z0 && z <= trap.z1) continue;
    if (b.inside(x, z) && b.get(x, trap.y + 1, z) === 0) b.set(x, trap.y + 1, z, (x + z) % 2 ? ID.fern_big : ID.fern);
  }
}

/** Pure function. Whether a block id is a plant a tree may grow through (cells the undergrowth wrote). @example blockIsSoft(0) // false */
const blockIsSoft = id => id === ID.fern || id === ID.fern_big || id === ID.grass_lush || id === ID.bush || id === ID.tallgrass || id === ID.grass_tall;
