/**
 * What stands on the ground of the Cinderlands: Emberwood trees, crystal spires in the gorges, bone ribs in the bone fields, basalt spires and lava falls, boulders,
 * the creatures' spawn points and the arrival gate. Every feature is anchored on a jittered grid (`cellsNear`), so a column draws the part of every feature that reaches
 * it and the whole is the same whichever column is built first. The ribs, spires and falls are the Underworld's own pure shapes (deep/underworld.js), moved up to this
 * world's sea level.
 *
 * `ctx` (gen.js) carries: seed, fields, here(x, z) for a cell of the column being built ({h, code, rim}), and the column's roof height by cell.
 */
import {hash3, rand01, smoothstep} from "../../noise.js";
import {B} from "../../ages/gen/common.js";
import {SEA_Y as UW_SEA, RIB_CELL, RIB_REACH, ribGallery, ribSpans, SPIRES, spireOfCell, spireReach, inSpire, lavaFallAt} from "../../deep/underworld.js";
import {SEA_Y, ROOF_Y, ARRIVAL_Y, ARRIVAL} from "./age.js";
import {CODE} from "./fields.js";
import {stampCells, openingCells, approachCells, cellOf} from "./frame.js";

/** Hash salts, one per feature. */
const SALT = {tree: 6201, crystal: 6202, boulder: 6203, rib: 6204, spire: 6205, fall: 6206, crawler: 6211, wisp: 6212, wretch: 6213, grazer: 6214, bud: 6215, seam: 6216, bone: 6217};
/** A feature's grid cell (blocks) and how far past its anchor it reaches (blocks): trees, crystal spires, boulders. */
const CELLS = {tree: {size: 7, reach: 9}, crystal: {size: 13, reach: 6}, boulder: {size: 23, reach: 4}};
/** Emberwood: chance of a tree per cell inside the region (more toward the middle), trunk height range, cap radius range, and the rim distance (blocks) over which trees thin out toward the edge. */
const TREE = {chance: 0.6, height: [7, 17], radius: [3.4, 6.2], thin: 40};
/** Crystal spires: chance per cell on gorge ground, height range, and the share that grow where the ground is the canyon wall. */
const CRYSTAL = {chance: 0.5, height: [3, 9]};
/** Boulders on the plains: chance per cell, radius range. */
const BOULDER = {chance: 0.35, radius: [1.3, 3.2]};
/** Ember seams: share of ground cells of the plains that are a glowing crack of magma rock (they light the plains). Bone piles: share of cells of the bone fields. Spore buds: share of Emberwood cells. */
const SEAM = 0.012, BONE_PILE = 0.02, BUD = 0.07;
/** Bone ribs: chance of a gallery per Underworld rib cell inside the bone fields, and the rib numbers (a smaller gallery than the Underworld's). */
const RIBS = {arches: 0.85, ribs: [3, 6], ribSpacing: [9, 12], ribSpan: [14, 24], ribHeight: [16, 32], ribThick: [2.6, 3.4]};
/** Slag spires: chance per Underworld spire cell inside the Slag Spires, and a rare lone one elsewhere; lava falls: chance per cell and share of curtains. */
const SPIRE_CHANCE = 0.7, LONE_SPIRE = 0.025, FALL = {chance: 0.5, curtains: 0.3};
/** Spawn points: the cell (blocks) and chance of each creature, and how high a flier hovers over the ground. No creature this close to the arrival (blocks). */
const SPAWN = {
  cn_crawler: {size: 40, chance: 0.5, salt: SALT.crawler, where: [0, CODE.SPIRES, CODE.BONE]},
  cn_wisp: {size: 64, chance: 0.4, salt: SALT.wisp, where: [CODE.EMBER, CODE.GORGE, CODE.SHOALS, 0], fly: 6},
  cn_wretch: {size: 52, chance: 0.55, salt: SALT.wretch, where: [CODE.BONE]},
  cn_grazer: {size: 34, chance: 0.55, salt: SALT.grazer, where: [CODE.EMBER]},
};
const SPAWN_CLEAR = 48;
/** The stone the roof and its spires are made of. */
const ROOF_BLOCK = "basalt";

/**
 * Pure function. The grid cells [[ix, iz]] of size `size` whose anchors may lie within `reach` blocks of the rectangle.
 *
 * @example cellsNear(0, 15, 0, 15, 8, 0) // [[0, 0], [1, 0], [0, 1], [1, 1]]
 * @example cellsNear(0, 15, 0, 15, 8, 8).length // 16
 */
export function cellsNear(x0, x1, z0, z1, size, reach) {
  const out = [];
  for (let iz = Math.floor((z0 - reach) / size); iz <= Math.floor((z1 + reach) / size); iz++) for (let ix = Math.floor((x0 - reach) / size); ix <= Math.floor((x1 + reach) / size); ix++) out.push([ix, iz]);
  return out;
}

/** Pure function. The anchor of a feature cell: jittered inside the cell, away from its edges. @example cellPoint(1, 0, 0, 10, 5).every(v => v >= 1 && v <= 9) // true */
export function cellPoint(seed, ix, iz, size, salt) {
  const h = k => rand01(hash3(seed + salt, ix, k, iz));
  return [Math.floor((ix + 0.1 + 0.8 * h(1)) * size), Math.floor((iz + 0.1 + 0.8 * h(2)) * size)];
}

/** Pure function. A feature's roll in [0, 1) for a cell: the same whichever column asks. */
const cellRoll = (seed, ix, iz, salt, k = 0) => rand01(hash3(seed + salt, ix, 90 + k, iz));

/** Pure function. A value in [lo, hi] from a roll. @example between([2, 4], 0.5) // 3 */
const between = ([lo, hi], r) => lo + (hi - lo) * r;

/**
 * Command. An Emberwood tree: a stem with a glowing cap on top (a flattened ball) and gills hanging under the cap.
 *
 * @param {object} c - column kit @param {number} x @param {number} z - the foot @param {number} y - the ground's top block
 * @param {number} height - stem blocks @param {number} radius - cap radius @param {number} seed - for the gills
 */
export function drawTree(c, x, y, z, height, radius, seed) {
  const stem = B("cn_ember_stem"), cap = B("cn_ember_cap"), gill = B("cn_gill");
  c.box(x, y + 1, z, x, y + height, z, stem);
  const top = y + height, flat = radius * 0.5, r = Math.ceil(radius);
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) for (let dy = -1; dy <= Math.ceil(flat); dy++) {
    if ((dx * dx + dz * dz) / (radius * radius) + (dy * dy) / (flat * flat) > 1) continue;
    c.setAir(x + dx, top + dy, z + dz, cap);
    if (dy === -1 && rand01(hash3(seed, x + dx, 5, z + dz)) < 0.4) c.setAir(x + dx, top - 1 - 1, z + dz, gill);
  }
}

/**
 * Command. A crystal spire: a stack of Ember Crystal that narrows toward its tip, leaning with its anchor's hash.
 *
 * @param {object} c @param {number} x @param {number} y @param {number} z - the ground's top block @param {number} height @param {number} lean - sideways blocks at the top (-1, 0, 1)
 */
export function drawCrystal(c, x, y, z, height, lean) {
  const id = B("cn_ember_crystal");
  for (let k = 1; k <= height; k++) {
    const w = k <= height * 0.45 ? 1 : 0, ox = Math.round(lean * k / height);
    for (let dz = -w; dz <= w; dz++) for (let dx = -w; dx <= w; dx++) if (w === 0 || Math.abs(dx) + Math.abs(dz) <= 1) c.setAir(x + ox + dx, y + k, z + dz, id);
  }
}

/** Command. A boulder: a ball of cinderstone half sunk into the ground, a few cells of magma rock on its flank. */
function drawBoulder(c, x, y, z, radius, roll) {
  c.ball(x, y + radius * 0.4, z, radius, B(roll < 0.25 ? "magmarock" : roll < 0.6 ? "basalt" : "cn_cinderstone"), id => id === 0 || id === B("cn_ash_turf") || id === B("cn_glow_turf"));
}

/**
 * Command. Draws the anchored features that reach a column.
 *
 * @param {object} c - the column kit (ages/kit.js) @param {{seed: number, fields: object, here: Function, roof: Function}} ctx
 */
export function drawFeatures(c, ctx) {
  const {seed, fields} = ctx, {x0, x1, z0, z1} = c;

  for (const [ix, iz] of cellsNear(x0, x1, z0, z1, CELLS.tree.size, CELLS.tree.reach)) {
    if (cellRoll(seed, ix, iz, SALT.tree) >= TREE.chance) continue;
    const [x, z] = cellPoint(seed, ix, iz, CELLS.tree.size, SALT.tree), g = fields.land(x, z);
    if (g.code !== CODE.EMBER || g.h <= SEA_Y + 1) continue;
    if (cellRoll(seed, ix, iz, SALT.tree, 1) > smoothstep(0, TREE.thin, g.rim)) continue; // thinner toward the region's rim
    drawTree(c, x, g.h, z, Math.round(between(TREE.height, cellRoll(seed, ix, iz, SALT.tree, 2))), between(TREE.radius, cellRoll(seed, ix, iz, SALT.tree, 3)), hash3(seed, x, 7, z));
  }

  for (const [ix, iz] of cellsNear(x0, x1, z0, z1, CELLS.crystal.size, CELLS.crystal.reach)) {
    if (cellRoll(seed, ix, iz, SALT.crystal) >= CRYSTAL.chance) continue;
    const [x, z] = cellPoint(seed, ix, iz, CELLS.crystal.size, SALT.crystal), g = fields.land(x, z);
    if (g.code !== CODE.GORGE || g.h <= SEA_Y + 1) continue;
    drawCrystal(c, x, g.h, z, Math.round(between(CRYSTAL.height, cellRoll(seed, ix, iz, SALT.crystal, 1))), Math.floor(cellRoll(seed, ix, iz, SALT.crystal, 2) * 3) - 1);
  }

  for (const [ix, iz] of cellsNear(x0, x1, z0, z1, CELLS.boulder.size, CELLS.boulder.reach)) {
    if (cellRoll(seed, ix, iz, SALT.boulder) >= BOULDER.chance) continue;
    const [x, z] = cellPoint(seed, ix, iz, CELLS.boulder.size, SALT.boulder), g = fields.land(x, z);
    if (g.h <= SEA_Y + 1 || Math.hypot(x, z) < ARRIVAL.clear) continue;
    drawBoulder(c, x, g.h, z, between(BOULDER.radius, cellRoll(seed, ix, iz, SALT.boulder, 1)), cellRoll(seed, ix, iz, SALT.boulder, 2));
  }

  drawRibs(c, ctx);
  drawSpires(c, ctx);
  drawArrivalGate(c);
}

/** Command. Bone ribs: the Underworld's rib galleries, in bone, at this world's sea level, inside the Bone Fields. */
function drawRibs(c, {seed, fields}) {
  const bone = B("bone_block"), shift = SEA_Y - UW_SEA, numbersAt = (x, z) => fields.regionAt(x, z).code === CODE.BONE ? RIBS : {arches: 0};
  for (const [ix, iz] of cellsNear(c.x0, c.x1, c.z0, c.z1, RIB_CELL, RIB_REACH)) {
    const g = ribGallery(seed + SALT.rib, ix, iz, numbersAt);
    if (!g) continue;
    for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) for (const [lo, hi] of ribSpans(g, x, z)) c.box(x, lo + shift, z, x, hi + shift, z, bone);
  }
}

/** Command. Basalt spires from the sea bed to the roof, glowing at the foot, and lava falls from the roof, inside the Slag Spires (and a rare lone spire elsewhere). */
function drawSpires(c, {seed, fields, here, roof}) {
  const grid = {...SPIRES, salt: SPIRES.salt + SALT.spire}, rock = B(ROOF_BLOCK), glow = B("magmarock"), lava = B("lava_8"), reach = spireReach(grid);
  const chanceAt = (x, z) => { const r = fields.regionAt(x, z); return r.code === CODE.SPIRES ? SPIRE_CHANCE * smoothstep(0, 30, r.rim) : LONE_SPIRE; };
  for (const [ix, iz] of cellsNear(c.x0, c.x1, c.z0, c.z1, grid.cell, reach)) {
    const s = spireOfCell(seed, ix, iz, chanceAt, grid);
    if (!s || Math.hypot(s.x, s.z) < ARRIVAL.clear + reach) continue;
    for (let z = Math.max(c.z0, Math.floor(s.z - s.r) - 1); z <= Math.min(c.z1, Math.ceil(s.z + s.r) + 1); z++) for (let x = Math.max(c.x0, Math.floor(s.x - s.r) - 1); x <= Math.min(c.x1, Math.ceil(s.x + s.r) + 1); x++) {
      const {h} = here(x, z), top = roof(x, z), bottom = SEA_Y - 3;
      for (let y = Math.max(bottom, h - 1); y < top; y++) if (inSpire(s, x, y, z, bottom, top)) c.set(x, y, z, y <= Math.max(h, SEA_Y) + 2 ? glow : rock);
    }
  }
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const {code, h, rim} = here(x, z);
    if (code !== CODE.SPIRES || rim < 20 || Math.hypot(x, z) < ARRIVAL.clear || !lavaFallAt(seed + SALT.fall, x, z, FALL.chance, FALL.curtains)) continue;
    c.box(x, Math.max(h, SEA_Y) + 1, z, x, roof(x, z) - 1, z, lava);
  }
}

/** Command. The arrival: a lit Cinder Gate on the apron at the origin, two lamps beside it, the approach cleared. Written whole by whichever column holds each cell. */
function drawArrivalGate(c) {
  if (!c.hits(-ARRIVAL.clear, -ARRIVAL.clear, ARRIVAL.clear, ARRIVAL.clear)) return;
  const gate = {axis: "x", origin: [0, ARRIVAL_Y, 0]}, frame = B("cn_frame"), light = B("cn_gate"), lamp = B("cn_ember_lamp");
  for (const [x, y, z] of approachCells(gate)) c.set(x, y, z, 0);
  for (const [x, y, z] of openingCells(gate)) c.set(x, y, z, light);
  for (const [x, y, z] of stampCells(gate)) c.set(x, y, z, frame);
  for (const a of [-4, 4]) { const [x, y, z] = cellOf(gate, a, 1); c.set(x, y, z, lamp); }
}

/**
 * Query. The spawn points of the creatures that reach a column: [{kind, x, y, z}].
 *
 * @param {object} c - the column kit @param {{seed: number, fields: object}} ctx
 * @returns {object[]}
 */
export function spawnPoints(c, {seed, fields}) {
  const out = [];
  for (const [kind, s] of Object.entries(SPAWN)) {
    for (const [ix, iz] of cellsNear(c.x0, c.x1, c.z0, c.z1, s.size, 0)) {
      if (cellRoll(seed, ix, iz, s.salt) >= s.chance) continue;
      const [x, z] = cellPoint(seed, ix, iz, s.size, s.salt);
      if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1 || Math.hypot(x, z) < SPAWN_CLEAR) continue;
      const g = fields.land(x, z);
      if (!s.where.includes(g.code) || (g.h <= SEA_Y && !s.fly)) continue;
      out.push({kind, x, y: Math.max(g.h, SEA_Y) + 1 + (s.fly ?? 0), z});
    }
  }
  return out;
}

export {SALT, SEAM, BONE_PILE, BUD, ROOF_Y};
