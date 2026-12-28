/**
 * Helpers of the wild places (wild/): the creatures that live round a place, a frame-built site on a levelled yard, a ground-hugging stack of blocks.
 * A wild place is a type of the finds registry (structures/finds/kinds.js describes the shape: {key, name, weight, reach, biomes, blurb, plan(gen, spec)}).
 */
import {BIOME, boxAround, unit, yardPart, stampEllipsoid, forCells, ID} from "../structures/finds/wonders/shared.js";
import {makeFrame} from "../structures/kit.js";
import {blocks} from "../blocks.js";

/** Creatures that live round a wild place, by the biome it stands in. Every name is a creature of the bestiary or the mobs list (universe/profiles.js). */
const CRITTERS = {
  [BIOME.FLATS]: ["rabbit", "fox", "finch"], [BIOME.WOODS]: ["deer", "fox", "mouse", "finch"], [BIOME.NEEDLE]: ["deer", "goat", "fox"],
  [BIOME.FROST]: ["waddler", "fox", "rabbit"], [BIOME.MESA]: ["goat", "meerkat"], [BIOME.DUNES]: ["meerkat", "goat"],
  [BIOME.BOG]: ["frog", "mouse", "puddlehop"], [BIOME.HOLLOW]: ["puddlehop", "frog", "mouse"], [BIOME.PEAKS]: ["goat"],
  [BIOME.SAVANNA]: ["meerkat", "deer", "finch"], [BIOME.TAIGA]: ["fox", "rabbit", "deer"], [BIOME.BLOOM]: ["rabbit", "butterfly", "sheep"],
  [BIOME.WEALD]: ["deer", "finch", "fox"], [BIOME.DELL]: ["rabbit", "finch", "deer"], [BIOME.OASIS]: ["meerkat", "frog", "finch"],
  [BIOME.SINKHOLE]: ["frog", "finch"], [BIOME.CRATER]: ["goat", "butterfly"], [BIOME.GLADE]: ["deer", "rabbit", "finch"], [BIOME.MOONSPORE]: ["puddlehop"],
};
/** Creatures of a place whose biome is not listed. */
const DEFAULT_CRITTERS = ["rabbit", "finch"];
/** Salt of the hash that places and picks the creatures. */
const CRITTER_SALT = 90;

/**
 * Pure function. The creature spawn parts of a place: `count` points on a ring half way out, each a creature that lives in the biome.
 *
 * @param {{x: number, z: number, seed: number}} spec
 * @param {number} biome - BIOME id at the middle
 * @param {number} reach - half size of the place
 * @param {(x: number, z: number) => number} standY - the y a creature stands at (ground + 1)
 * @param {number} count
 * @returns {{rect: number[], draw: Function}[]}
 * @example critterParts({x: 0, z: 0, seed: 1}, 1, 10, () => 5, 2).length // 2
 */
export function critterParts(spec, biome, reach, standY, count) {
  return Array.from({length: count}, (_, i) => {
    const angle = unit(spec, CRITTER_SALT, i) * Math.PI * 2;
    return critterAt(spec, biome, i, Math.round(spec.x + Math.cos(angle) * reach / 2), Math.round(spec.z + Math.sin(angle) * reach / 2), standY);
  });
}

/**
 * Pure function. The spawn part of creature number `i` of a place, standing at a chosen cell (for a place whose layout leaves only some cells free). The kind lives in the biome.
 *
 * @param {{x: number, z: number, seed: number}} spec
 * @param {number} biome - BIOME id at the middle @param {number} i - which creature (picks the kind)
 * @param {number} x @param {number} z - the cell @param {(x: number, z: number) => number} standY - the y a creature stands at
 * @returns {{rect: number[], draw: Function}}
 * @example critterAt({x: 0, z: 0, seed: 1}, 1, 0, 3, 4, () => 5).rect // [3, 4, 3, 4]
 */
export function critterAt(spec, biome, i, x, z, standY) {
  const kinds = CRITTERS[biome] ?? DEFAULT_CRITTERS, kind = kinds[Math.floor(unit(spec, CRITTER_SALT + 1, i) * kinds.length)], y = standY(x, z);
  return {rect: [x, z, x, z], draw: b => b.spawn(kind, x, y, z)};
}

/** Blocks beyond the yard over which the ground blends back, and the height cleared above it (trees, bushes). */
export const YARD_BLEND = 3;
const YARD_CLEAR = 14;

/**
 * Pure function. A plan of a built site: a levelled square yard and a frame (kit.js makeFrame) the site is drawn in. `build(f, L, b)` draws the site;
 * local (u, v) turn with the site, y stays the world y, and L is the level of the yard.
 *
 * @param {{x: number, z: number, L: number, seed: number}} spec
 * @param {number} yard - half size of the levelled square
 * @param {number} rot - quarter turns
 * @param {(f: object, L: number, b: object) => void} build - Command
 * @param {object[]} [extra] - more parts (spawns), drawn after
 * @param {number} [reach] - half size of the plan's rectangle when the site reaches beyond its yard (a line of pylons); the yard blend by default
 * @returns {{rect: number[], parts: object[]}}
 */
export function yardPlan(spec, yard, rot, build, extra = [], reach = yard + YARD_BLEND) {
  const rect = boxAround(spec.x, spec.z, reach);
  return {rect, parts: [yardPart(boxAround(spec.x, spec.z, yard), spec.L, YARD_BLEND, YARD_CLEAR), {rect, draw: b => build(makeFrame(b, spec.x, spec.z, rot), spec.L, b)}, ...extra]};
}

/**
 * Command. Stacks `height` blocks of `id` on the ground of the local cell (u, v): from the ground up, so a wall stands on uneven ground. Does nothing outside the column.
 *
 * @param {object} f - frame (kit.js makeFrame) @param {object} b - column builder
 * @param {number} u @param {number} v @param {number} height @param {number} id
 */
export function stackOnGround(f, b, u, v, height, id) {
  if (!f.inside(u, v) || height < 1) return;
  const x = f.wx(u, v), z = f.wz(u, v), g = b.groundAt(x, z);
  b.fill(x, g + 1, z, x, g + height, z, id);
}

/** Pure function. The wood of a biome's logs, for frames and posts. @example woodOf(BIOME.SAVANNA) === ID.acacia_log */
export const woodOf = biome => ({[BIOME.SAVANNA]: ID.acacia_log, [BIOME.MESA]: ID.acacia_log, [BIOME.DUNES]: ID.palm_log, [BIOME.OASIS]: ID.palm_log, [BIOME.NEEDLE]: ID.pine_log, [BIOME.TAIGA]: ID.pine_log, [BIOME.FROST]: ID.pine_log, [BIOME.PEAKS]: ID.pine_log, [BIOME.BOG]: ID.bog_log}[biome] ?? ID.oak_log);

/** Pure function. The masonry of a biome: [wall, mossy or worn wall, floor]. @example masonryOf(BIOME.DUNES)[0] === ID.chalk_brick */
export function masonryOf(biome) {
  if ([BIOME.DUNES, BIOME.MESA, BIOME.OASIS, BIOME.SAVANNA].includes(biome)) return [ID.chalk_brick, ID.salt_brick, ID.chalk];
  if ([BIOME.FROST, BIOME.TAIGA, BIOME.PEAKS, BIOME.NEEDLE].includes(biome)) return [ID.stone_brick, ID.slate_tile, ID.slate];
  return [ID.stone_brick, ID.mossy_brick, ID.mossstone];
}


/** Query. The biome at the middle of a place (reads the generator's profile). */
export const biomeAt = (gen, spec) => gen.profile(spec.x, spec.z).biome;

/** A creature on natural ground spawns this many blocks above the surface block: a layer of snow or a plant on the ground is solid to the check that no creature starts inside a block, and it just drops the last block. */
export const GROUND_CLEARANCE = 2;

/** Query. The creature parts of a place standing on natural ground: `count` of them, each just above the ground at its point (critterParts at GROUND_CLEARANCE). */
export const groundCritters = (gen, spec, reach, count) => critterParts(spec, biomeAt(gen, spec), reach, (x, z) => gen.surfaceY(x, z) + GROUND_CLEARANCE, count);


/**
 * Pure function. A plan of a built site on the natural ground (no levelling): a frame (kit.js makeFrame) the site is drawn in. `build(f, L, b)` draws it; local (u, v) turn
 * with the site, y stays the world y, and L is the ground level at the middle.
 *
 * @param {{x: number, z: number, L: number}} spec
 * @param {number} reach - half size of the plan
 * @param {number} rot - quarter turns
 * @param {(f: object, L: number, b: object) => void} build - Command
 * @param {object[]} [extra] - more parts (spawns), drawn after
 * @returns {{rect: number[], parts: object[]}}
 * @example framePlan({x: 0, z: 0, L: 40}, 10, 0, () => {}).rect // [-10, -10, 10, 10]
 */
export function framePlan(spec, reach, rot, build, extra = []) {
  const rect = boxAround(spec.x, spec.z, reach);
  return {rect, parts: [{rect, draw: b => build(makeFrame(b, spec.x, spec.z, rot), spec.L, b)}, ...extra]};
}

/**
 * Command. Stamps an ellipsoid in the local axes of a frame: radii (ru along u, ry up, rv along v), centred on local (u, y, v). Turns the radii with the frame.
 *
 * @param {object} f - frame (kit.js makeFrame) @param {object} b - column builder
 * @param {number} u @param {number} y @param {number} v - centre
 * @param {number} ru @param {number} ry @param {number} rv - radii
 * @param {number|Function} id - block id or (x, y, z) -> id @param {Function} [only] - which old blocks may be replaced
 */
export function frameEllipsoid(f, b, u, y, v, ru, ry, rv, id, only) {
  const [rx, rz] = f.rot & 1 ? [rv, ru] : [ru, rv];
  stampEllipsoid(b, f.wx(u, v), y, f.wz(u, v), rx, ry, rz, id, only);
}

/** Heights under and over the shore level that the sweep for hanging plants looks through (a cave carved under a hillside, a mass of rock over it). */
export const SWEEP_BELOW = 6, SWEEP_ABOVE = 24;

/**
 * Command. Removes plants that stand on air in a rectangle (the ground under them was carved away by a cave or a mass of rock): a plant is attached to the floor.
 *
 * @param {object} b - column builder @param {number[]} rect @param {number} y0 @param {number} y1 - heights swept
 */
export function dropHanging(b, rect, y0, y1) {
  forCells(b, rect, (x, z) => {
    for (let y = y0; y <= y1; y++) if (blocks[b.get(x, y, z)]?.attached === "floor" && b.get(x, y - 1, z) === ID.air) b.set(x, y, z, ID.air);
  });
}

/**
 * Pure function. A part that sweeps a plan's rectangle for hanging plants after the other parts: put it last in a plan that carves the ground (pools, pits).
 *
 * @param {number[]} rect @param {number} L - the plan's ground level
 * @returns {{rect: number[], draw: Function}}
 * @example sweepPart([0, 0, 9, 9], 40).rect // [0, 0, 9, 9]
 */
export const sweepPart = (rect, L) => ({rect, draw: b => dropHanging(b, rect, L - SWEEP_BELOW, L + SWEEP_ABOVE)});

/**
 * Pure function. A plan function that also sweeps its rectangle for hanging plants (sweepPart) after its own parts.
 *
 * @param {(gen: object, spec: object) => {rect: number[], parts: object[]}} plan
 * @returns {(gen: object, spec: object) => {rect: number[], parts: object[]}}
 * @example swept(() => ({rect: [0, 0, 3, 3], parts: []}))({}, {L: 40}).parts.length // 1
 */
export const swept = plan => (gen, spec) => { const made = plan(gen, spec); return {...made, parts: [...made.parts, sweepPart(made.rect, spec.L)]}; };

export {BIOME, ID};
