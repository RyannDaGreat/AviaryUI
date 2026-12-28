/**
 * Helpers shared by the wonder files: hashes, column drawing, solid stamps (ellipsoids, discs, tubes), rock and tree palettes, the floating
 * island and the one cell parts that carry chests and moving props. A wonder is drawn column by column: every helper clips to the column
 * builder `b` (see ../../kit.js), so a wonder can be described in world coordinates without caring about column borders.
 */
import {ID} from "../../../blocks.js";
import {BIOME} from "../../../biomes.js";
import {hash3, rand01} from "../../../noise.js";
import {rotateOffset, footing, isSoft, levelTerrain, discTarget} from "../../kit.js";
import {boxAround} from "../common.js";

export {ID, BIOME, footing, isSoft, boxAround};

/** Salt added to a wonder's own seed for each kind of hash, so that different uses of the same cell do not correlate. */
const NOISE_SALT = 5100;
/** Steps per block along a tube: dense enough that the stamped spheres overlap with no gaps. */
const TUBE_STEPS_PER_BLOCK = 2;
/** Mesa bands: a band is this many blocks tall (the same ratio as the world's own mesa strata). */
const BAND_HEIGHT = 1 / 0.55;
/** Share of rock cells that use the accent block of a palette. */
const ACCENT_SHARE = 0.3;
/** Pools: the radius of the water, how deep it is cut, and how wide the bank blends into the old ground. */
const POOL_RADIUS = 3.5, POOL_DEPTH = 2, POOL_BLEND = 3;
/** A tree crown is this much lower than wide, and this share of its leaves use the second leaf block. */
const CROWN_FLATTEN = 0.8, ALT_LEAF_SHARE = 0.12;
/** A big tree's foot flares this much wider at the ground and loses it at FLARE_DECAY blocks per block of height. */
const FLARE = 1.6, FLARE_DECAY = 0.4;

/**
 * Pure function. A deterministic float in [0, 1) from a wonder's spec and a cell.
 *
 * @param {{seed: number}} spec
 * @param {number} salt - different salts give different fields
 * @example unit({seed: 5}, 1, 2, 3, 4) === unit({seed: 5}, 1, 2, 3, 4) // true
 */
export const unit = (spec, salt, x, y = 0, z = 0) => rand01(hash3(spec.seed + NOISE_SALT + salt, x, y, z));

/** Pure function. Smoothstep ease of t in [0, 1]. @example ease(0.5) // 0.5 */
export const ease = t => t * t * (3 - 2 * t);

/** Pure function. Linear blend. @example mix(10, 20, 0.25) // 12.5 */
export const mix = (a, b, t) => a + (b - a) * t;

/** Pure function. Clamp. @example clamp(7, 0, 5) // 5 */
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Pure function. Picks an item by a float in [0, 1). @example choose(["a", "b"], 0.9) // "b" */
export const choose = (list, r) => list[Math.floor(r * list.length)];

/**
 * Pure function. Smooth value noise in [0, 1) over the (x, z) plane: lattice hashes blended with smoothstep.
 *
 * @param {number} scale - lattice spacing in blocks
 * @example valueNoise({seed: 1}, 0, 3, 4, 8) >= 0 // true
 */
export function valueNoise(spec, salt, x, z, scale) {
  const fx = x / scale, fz = z / scale, ix = Math.floor(fx), iz = Math.floor(fz), tx = ease(fx - ix), tz = ease(fz - iz);
  /** Pure function. Noise lattice value at a corner of the cell. */
  const corner = (dx, dz) => unit(spec, salt, ix + dx, 0, iz + dz);
  return mix(mix(corner(0, 0), corner(1, 0), tx), mix(corner(0, 1), corner(1, 1), tx), tz);
}

/**
 * Pure function. World offset (dx, dz) turned back into local (u, v) of a frame turned `rot` quarter turns (the inverse of kit.rotateOffset).
 *
 * @example toLocal(0, -5, 0) // [0, -5]
 * @example toLocal(5, 0, 1) // [0, -5] (what points north in the local frame points east in the world when turned once)
 */
export const toLocal = (dx, dz, rot) => rotateOffset(dx, dz, (4 - (rot & 3)) & 3);

/**
 * Pure function. A frame turned `rot` quarter turns around the wonder's middle: local (u, v) are the wonder's own axes (u along, v across),
 * and `y` stays the world y. Gives world points, radii and rectangles, and stamps ellipsoids in local axes.
 *
 * @example localFrame({x: 10, z: 20}, 0).pt(3, 40, -2) // [13, 40, 18]
 * @example localFrame({x: 10, z: 20}, 1).pt(3, 40, 0) // [10, 40, 23]
 */
export function localFrame(spec, rot) {
  /** Pure function. World x and z of local (u, v). */
  const wx = (u, v) => spec.x + rotateOffset(u, v, rot)[0], wz = (u, v) => spec.z + rotateOffset(u, v, rot)[1];
  return {
    rot, wx, wz,
    pt: (u, y, v) => [wx(u, v), y, wz(u, v)],
    rect: (u0, v0, u1, v1) => {
      const xs = [wx(u0, v0), wx(u1, v1)], zs = [wz(u0, v0), wz(u1, v1)];
      return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    },
    /** Command. An ellipsoid centred on local (u, y, v) with radii (ru along, ry up, rv across). */
    ellipsoid: (b, u, y, v, ru, ry, rv, id, only) => {
      const [rx, rz] = rot & 1 ? [rv, ru] : [ru, rv];
      stampEllipsoid(b, wx(u, v), y, wz(u, v), rx, ry, rz, id, only);
    },
    /** Command. A tube between two local points [u, y, v]. */
    tube: (b, a, c, r0, r1, id, only) => stampTube(b, [wx(a[0], a[2]), a[1], wz(a[0], a[2])], [wx(c[0], c[2]), c[1], wz(c[0], c[2])], r0, r1, id, only),
  };
}

/** Pure function. The quarter turns (0..3) of a wonder, from its seed. @example turnsOf({seed: 6}) // 2 */
export const turnsOf = spec => spec.seed & 3;

/**
 * Command. Calls `fn(x, z)` for every cell of the column that lies inside the rectangle [x0, z0, x1, z1].
 *
 * @param {object} b - column builder
 * @param {number[]} rect
 * @param {(x: number, z: number) => void} fn
 */
export function forCells(b, rect, fn) {
  const zEnd = Math.min(b.z1, rect[3]), xEnd = Math.min(b.x1, rect[2]);
  for (let z = Math.max(b.z0, rect[1]); z <= zEnd; z++) for (let x = Math.max(b.x0, rect[0]); x <= xEnd; x++) fn(x, z);
}

/**
 * Pure function. A plan whose main part draws one column cell at a time.
 *
 * @param {{x: number, z: number}} spec
 * @param {number} reach - half size of the plan rectangle
 * @param {(b: object, x: number, z: number) => void} drawCell - Command; draws the cell (x, z) with the column builder
 * @param {object[]} [parts] - more parts (chests, props), drawn after the main part
 * @param {object[]} [before] - parts drawn before the main part (terrain levelling)
 * @returns {{rect: number[], parts: object[]}}
 */
export function columnPlan(spec, reach, drawCell, parts = [], before = []) {
  const rect = boxAround(spec.x, spec.z, reach);
  return {rect, parts: [...before, {rect, draw: b => forCells(b, rect, (x, z) => drawCell(b, x, z))}, ...parts]};
}

/** Pure function. A one cell part that writes a block (a chest, a lamp). */
export const blockPart = (x, y, z, id) => ({rect: [x, z, x, z], draw: b => b.set(x, y, z, id)});

/** Pure function. A part that writes a list of [x, y, z, id] blocks; its rectangle bounds them. @example blocksPart([[1, 5, 2, 3], [4, 5, 0, 3]]).rect // [1, 0, 4, 2] */
export function blocksPart(list) {
  const xs = list.map(c => c[0]), zs = list.map(c => c[2]);
  return {rect: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], draw: b => { for (const [x, y, z, id] of list) b.set(x, y, z, id); }};
}

/** Pure function. A one cell part that drops a moving prop (`kinetic`, `smoke`...) at the middle of block (x, y, z). */
export const propPart = (name, x, y, z, extra = {}) => ({rect: [x, z, x, z], draw: b => b.prop(name, x + 0.5, y, z + 0.5, extra)});

/** Command. Clears trees and plants (not terrain) in a vertical span of one cell. */
export const clearSoft = (b, x, z, y0, y1) => b.fill(x, y0, z, x, y1, z, 0, id => id !== 0 && isSoft(id));

/** Command. Writes a block and a footing of the same block under it, down to the real ground. Only for things that stand on the ground. */
export function settle(b, x, y, z, id) {
  footing(b, x, y, z, id);
  b.set(x, y, z, id);
}

/**
 * Command. Stamps a solid ellipsoid centred on block (cx, cy, cz). `id` is a block id or a function (x, y, z) -> id; `only(oldId)` filters
 * which blocks may be replaced. Cells whose centre lies inside the ellipsoid are written.
 *
 * @param {object} b - column builder
 * @param {number} cx @param {number} cy @param {number} cz - centre
 * @param {number} rx @param {number} ry @param {number} rz - radii in blocks
 */
export function stampEllipsoid(b, cx, cy, cz, rx, ry, rz, id, only) {
  const xEnd = Math.min(b.x1, Math.floor(cx + rx)), zEnd = Math.min(b.z1, Math.floor(cz + rz));
  for (let z = Math.max(b.z0, Math.ceil(cz - rz)); z <= zEnd; z++) for (let x = Math.max(b.x0, Math.ceil(cx - rx)); x <= xEnd; x++) {
    const t = 1 - ((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2;
    if (t < 0) continue;
    const half = ry * Math.sqrt(t), ya = Math.ceil(cy - half), yb = Math.floor(cy + half);
    if (typeof id === "number") b.fill(x, ya, z, x, yb, z, id, only);
    else for (let y = ya; y <= yb; y++) if (!only || only(b.get(x, y, z))) b.set(x, y, z, id(x, y, z));
  }
}

/** Command. Stamps a sphere: an ellipsoid with one radius. */
export const stampSphere = (b, cx, cy, cz, r, id, only) => stampEllipsoid(b, cx, cy, cz, r, r, r, id, only);

/**
 * Command. Stamps a tube (a tapered capsule) from point `p0` to `p1`, each [x, y, z], with radius r0 at the start and r1 at the end.
 * Used for fingers, branches, slanted crystals and bones.
 */
export function stampTube(b, p0, p1, r0, r1, id, only) {
  const slack = Math.max(r0, r1) + 1;
  if (Math.max(p0[0], p1[0]) + slack < b.x0 || Math.min(p0[0], p1[0]) - slack > b.x1 || Math.max(p0[2], p1[2]) + slack < b.z0 || Math.min(p0[2], p1[2]) - slack > b.z1) return;
  const length = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), steps = Math.max(1, Math.ceil(length * TUBE_STEPS_PER_BLOCK));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, r = mix(r0, r1, t);
    stampSphere(b, Math.round(mix(p0[0], p1[0], t)), Math.round(mix(p0[1], p1[1], t)), Math.round(mix(p0[2], p1[2], t)), r, id, only);
  }
}

/**
 * Command. Stamps a vertical cylinder (or a tube wall when `inner` > 0) of block cells with centre distance in [inner, r].
 *
 * @param {number} y0 @param {number} y1 - inclusive y range
 */
export function stampCylinder(b, cx, cz, y0, y1, r, id, only, inner = 0) {
  const xEnd = Math.min(b.x1, Math.floor(cx + r)), zEnd = Math.min(b.z1, Math.floor(cz + r));
  for (let z = Math.max(b.z0, Math.ceil(cz - r)); z <= zEnd; z++) for (let x = Math.max(b.x0, Math.ceil(cx - r)); x <= xEnd; x++) {
    const d = Math.hypot(x - cx, z - cz);
    if (d <= r && d >= inner) b.fill(x, y0, z, x, y1, z, typeof id === "function" ? id(x, z) : id, only);
  }
}

/** Palettes of rock by biome: the main blocks (listed more often) and whether they lie in bands like mesa strata. */
const ROCKS = {
  mesa: {blocks: [ID.mesa_orange, ID.mesa_cream, ID.mesa_brown, ID.rustrock], banded: true},
  pale: {blocks: [ID.chalk, ID.mesa_cream, ID.chalk, ID.stone], banded: false},
  cold: {blocks: [ID.slate, ID.stone, ID.slate, ID.chalk], banded: false},
  grey: {blocks: [ID.stone, ID.slate, ID.stone, ID.basalt], banded: false},
  mossy: {blocks: [ID.stone, ID.mossstone, ID.stone, ID.slate], banded: false},
};
const ROCK_OF_BIOME = {[BIOME.MESA]: "mesa", [BIOME.DUNES]: "pale", [BIOME.OASIS]: "pale", [BIOME.SAVANNA]: "pale", [BIOME.FROST]: "cold", [BIOME.PEAKS]: "grey", [BIOME.NEEDLE]: "grey", [BIOME.CRATER]: "grey"};

/** Pure function. The rock palette that suits a biome. @example rockPalette(BIOME.MESA).banded // true */
export const rockPalette = biome => ROCKS[ROCK_OF_BIOME[biome] ?? "mossy"];

/**
 * Pure function. The rock block at a cell: banded palettes follow height, the others are a speckle with a few accent blocks.
 *
 * @example rockAt(rockPalette(BIOME.PEAKS), {seed: 1}, 0, 50, 0) // a stone id
 */
export function rockAt(palette, spec, x, y, z) {
  const list = palette.blocks;
  if (palette.banded) return list[Math.floor(y / BAND_HEIGHT + 4 * valueNoise(spec, 1, x, z, 12)) % list.length];
  const r = unit(spec, 2, x, y, z);
  return r < ACCENT_SHARE ? list[1 + (Math.floor(r * 1e4) % (list.length - 1))] : list[0];
}

/** Trees by biome: log block, leaf block and a second leaf block that is sprinkled in. */
const TREES = {
  oak: {log: ID.oak_log, leaves: ID.oak_leaves, alt: ID.blossom_leaves},
  pine: {log: ID.pine_log, leaves: ID.pine_leaves, alt: ID.pine_leaves},
  cloud: {log: ID.cloud_log, leaves: ID.cloud_leaves, alt: ID.blossom_leaves},
  ember: {log: ID.oak_log, leaves: ID.ember_leaves, alt: ID.oak_leaves},
  bog: {log: ID.bog_log, leaves: ID.bog_leaves, alt: ID.oak_leaves},
};
const TREE_OF_BIOME = {[BIOME.NEEDLE]: "pine", [BIOME.TAIGA]: "pine", [BIOME.FROST]: "pine", [BIOME.BLOOM]: "cloud", [BIOME.GLADE]: "cloud", [BIOME.SAVANNA]: "ember", [BIOME.MESA]: "ember", [BIOME.BOG]: "bog"};

/** Pure function. The tree blocks that suit a biome. @example treeKit(BIOME.BOG).log === ID.bog_log */
export const treeKit = biome => TREES[TREE_OF_BIOME[biome] ?? "oak"];

/** Query. The biome at a wonder's middle (plans read it once, so that their palettes stay fixed for the whole wonder). */
export const biomeOf = (gen, spec) => gen.profile(spec.x, spec.z).biome;

/** Query. The ground height at a world cell (as the generator will build it, trees ignored). For plan time anchors only. */
export const groundOf = (gen, x, z) => gen.surfaceY(x, z);

/**
 * Pure function. How far below the top of a floating island its underside lies at distance r from the middle: a smooth bowl.
 *
 * @param {number} r - distance from the middle
 * @param {number} radius - island radius
 * @param {number} depth - bowl depth below the rim
 * @example bowlDepth(0, 10, 12) // 12
 * @example bowlDepth(10, 10, 12) // 0
 */
export const bowlDepth = (r, radius, depth) => depth * Math.max(0, 1 - (r / radius) ** 2);

/** Edge wobble of a floating island: the radius is scaled by this much either way. */
const ISLAND_WOBBLE = 0.1;

/**
 * Pure function. Distance of a cell from an island's middle, divided by the island's wobble, so that `result <= radius` is the island's outline.
 *
 * @example islandDistance({seed: 1}, 5, 0, 0, 0) >= 0 // true
 */
export const islandDistance = (spec, x, z, cx, cz) => Math.hypot(x - cx, z - cz) / (1 - ISLAND_WOBBLE + 2 * ISLAND_WOBBLE * valueNoise(spec, 3, x, z, 7));

/**
 * Command. Draws one cell of a floating island: grass on top, two blocks of dirt, then rock down to a bowl shaped underside.
 * Returns the top y written, or null when the cell is outside the island.
 *
 * @param {object} b
 * @param {object} spec
 * @param {{cx: number, cz: number, top: number, radius: number, depth: number, thick: number, rock: object}} isl - middle, top block y, outline radius, bowl depth, rim thickness, rock palette
 * @returns {number|null}
 */
export function drawIslandCell(b, spec, x, z, isl) {
  const r = islandDistance(spec, x, z, isl.cx, isl.cz);
  if (r > isl.radius) return null;
  const bottom = isl.top - isl.thick - Math.round(bowlDepth(r, isl.radius, isl.depth));
  for (let y = bottom; y < isl.top - 2; y++) b.set(x, y, z, rockAt(isl.rock, spec, x, y, z));
  b.fill(x, Math.max(bottom, isl.top - 2), z, x, isl.top - 1, z, ID.dirt);
  b.set(x, isl.top, z, ID.grass);
  return isl.top;
}

/**
 * Pure function. A part that digs a round pool at (cx, cz): the ground is levelled to a basin and filled with still water up to `surfaceY`.
 * Draw it before the things that stand next to the pool (levelling clears everything near the pool).
 *
 * @param {number} cx @param {number} cz - middle (may be a half block)
 * @param {number} surfaceY - y of the top water block
 * @example poolPart(10, 10, 50).rect // [3, 3, 17, 17]
 */
export function poolPart(cx, cz, surfaceY, radius = POOL_RADIUS, depth = POOL_DEPTH, blend = POOL_BLEND) {
  const reach = Math.ceil(radius + blend), rect = [Math.floor(cx) - reach, Math.floor(cz) - reach, Math.ceil(cx) + reach, Math.ceil(cz) + reach];
  return {rect, draw: b => {
    levelTerrain(b, discTarget(cx, cz, surfaceY - depth, radius, blend), depth + 1);
    forCells(b, rect, (x, z) => { if (Math.hypot(x - cx, z - cz) <= radius) b.fill(x, surfaceY - depth + 1, z, x, surfaceY, z, ID.water_8); });
  }};
}

/**
 * Pure function. A `levelTerrain` target for a flat rectangle: height `L` inside it, then a smooth blend back to the natural ground over `blend` blocks, untouched beyond.
 *
 * @param {number[]} rect - [x0, z0, x1, z1], inclusive
 * @param {number} L - ground height inside the rectangle
 * @param {number} blend - blocks of blend outside the rectangle
 * @example rectTarget([0, 0, 9, 9], 50, 4)(5, 5, 60) // 50 (inside)
 * @example rectTarget([0, 0, 9, 9], 50, 4)(20, 5, 60) // null (too far out)
 * @example rectTarget([0, 0, 9, 9], 50, 4)(11, 5, 60) // 55 (halfway through the blend: L + (g - L) / 2)
 */
export const rectTarget = (rect, L, blend) => (x, z, g) => {
  const d = Math.hypot(Math.max(rect[0] - x, 0, x - rect[2]), Math.max(rect[1] - z, 0, z - rect[3]));
  if (d === 0) return L;
  if (d >= blend) return null;
  const t = d / blend;
  return Math.round(L + (g - L) * t * t * (3 - 2 * t));
};

/** Pure function. A part that levels a flat yard: the ground inside `rect` becomes height `L`, blending out over `blend` blocks. Draw it before the things on it. */
export const yardPart = (rect, L, blend, clearAbove) => ({
  rect: [rect[0] - blend, rect[1] - blend, rect[2] + blend, rect[3] + blend],
  draw: b => levelTerrain(b, rectTarget(rect, L, blend), clearAbove),
});

/**
 * Command. A small tree: a straight trunk and a rounded crown of leaves (air only, so it never cuts into other things).
 *
 * @param {number} x @param {number} y @param {number} z - the ground block it stands on
 * @param {{log: number, leaves: number, alt: number}} kit - see treeKit
 * @param {number} height - trunk height
 * @param {number} crown - crown radius
 */
export function smallTree(b, spec, x, y, z, kit, height, crown) {
  b.fill(x, y + 1, z, x, y + height, z, kit.log, isSoft);
  stampEllipsoid(b, x, y + height, z, crown, crown * CROWN_FLATTEN, crown, (lx, ly, lz) => unit(spec, 4, lx, ly, lz) < ALT_LEAF_SHARE ? kit.alt : kit.leaves, id => id === 0);
}

/** Pure function. A part that draws a small tree (see smallTree); its rectangle covers the crown. */
export const treePart = (spec, x, y, z, kit, height, crown) => ({rect: [x - crown, z - crown, x + crown, z + crown], draw: b => smallTree(b, spec, x, y, z, kit, height, crown)});

/**
 * Command. A big tree: a tapering round trunk with a flared foot and a crown made of a few overlapping blobs of leaves (air only).
 * `crown.blobs` are [dx, dy, dz, radius] around the crown's middle point (x, y + height).
 *
 * @param {number} x @param {number} y @param {number} z - the ground block it stands on
 * @param {{log: number, leaves: number, alt: number}} kit - see treeKit
 * @param {{height: number, trunk: number, tip: number, blobs: number[][]}} shape - trunk radius at the foot and at the top, crown blobs
 */
export function bigTree(b, spec, x, y, z, kit, shape) {
  for (let k = 1; k <= shape.height; k++) {
    const r = mix(shape.trunk, shape.tip, k / shape.height) + Math.max(0, FLARE - k * FLARE_DECAY);
    stampCylinder(b, x, z, y + k, y + k, r, kit.log, isSoft);
  }
  for (const [dx, dy, dz, r] of shape.blobs) stampEllipsoid(b, x + dx, y + shape.height + dy, z + dz, r, r * CROWN_FLATTEN, r, (lx, ly, lz) => unit(spec, 5, lx, ly, lz) < ALT_LEAF_SHARE ? kit.alt : kit.leaves, id => id === 0);
}
