/**
 * What a bird can hold on to (owner msg: "do the birds like to perch on wires and lines and thin things? and posts? ... whatever geometry
 * they'd like to hang on with their little feet"). Every block is read ONCE from its own boxes into a "grip": the standing surface on its
 * top (how high, how narrow, which way it runs) and a kind. A species then says which kinds it likes and how narrow a thing it can stand on.
 *
 * Kinds, from real perches:
 *   line     a top 4/16 wide or less that runs a whole block: wire, rope, iron railing, rail, ridge beam (finches, crows and starlings line up on these)
 *   post     a top 3/16 to 8/16 wide and not a long line: fence post, lamp post, flagpole, stone wall; and a free-standing pillar of wood or brick (piling, mast, chimney)
 *   roof     a slab, stair or thatch under open sky: tiles and ridges (gulls, crows)
 *   foliage  leaves and hedges (tree tops)
 *   crop     wheat and other crops
 * Not gripped: liquids, fire and anything that hurts, bare ground and plain stone (the ground is for walking birds).
 */
import {blocks} from "../blocks.js";

/** Standing surface of a thin box: at most this many 16ths wide it is a "line", at most POST_MAX a "post". Wider tops are floors, not perches. */
const LINE_MAX = 4, POST_MAX = 8;
/** A line must run at least this many 16ths (a poster's edge is not a wire). */
const LINE_RUN_MIN = 12;
/** Blocks that burn or hurt are not perches, whatever their shape. */
const HOT = /torch|fire|flame|lava|campfire|ember|brazier|candle|spike|razor|cactus|thorn|magma/;
/** Materials a free-standing 1x1 pillar must be made of to count as a post (pilings, masts, chimneys): the ground is not a post. */
const PILLAR = /(^|_)(log|logs|plank|planks|brick|bricks|pillar|beam|post|mast|piling|chimney|smokestack|shingle)(_|$)/;
/** Of the four sides of a pillar this many must be open air for it to stand alone (a wall corner is not a post). */
const PILLAR_OPEN_SIDES = 3;
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Per species: `width` the narrowest top (16ths) it will stand on, `slot` the room one bird takes along a line (blocks), `like` how much it
 * likes each kind by day and `roost` by night (0 = never; a bigger number wins from further away), `fly` and `sit` the seconds it flies
 * between landings and sits ([least, extra random]), `roosts` whether it sleeps on a perch at night (owls hunt then).
 */
export const SPECIES = {
  finch: {width: 1, slot: 0.3, like: {line: 1.8, post: 1, roof: 1.2, foliage: 1.4, crop: 1.5}, roost: {line: 0.6, post: 0.6, roof: 0.5, foliage: 3, crop: 0}, fly: [5, 8], sit: [12, 10], roosts: true},
  crow: {width: 2, slot: 0.45, like: {line: 1.6, post: 1.4, roof: 1.8, foliage: 1.4, crop: 1.2}, roost: {line: 0.5, post: 0.8, roof: 0.6, foliage: 3, crop: 0}, fly: [8, 14], sit: [10, 14], roosts: true},
  gull: {width: 3, slot: 0.5, like: {line: 0, post: 3, roof: 2, foliage: 0, crop: 0}, roost: {line: 0, post: 3, roof: 1.5, foliage: 0, crop: 0}, fly: [10, 15], sit: [12, 18], roosts: true},
  owl: {width: 4, slot: 0.6, like: {line: 0, post: 2, roof: 0.4, foliage: 2.5, crop: 0}, roost: {line: 0, post: 1, roof: 0.4, foliage: 2, crop: 0}, fly: [12, 18], sit: [10, 14], roosts: false},
  hawk: {width: 4, slot: 0.7, like: {line: 0, post: 3, roof: 1, foliage: 1, crop: 0}, roost: {line: 0, post: 2, roof: 0.5, foliage: 2, crop: 0}, fly: [25, 40], sit: [20, 25], roosts: true},
};

/**
 * Pure function. The standing surface of a block's top, or null when a bird cannot stand on it. Reads only the definition `d`
 * (blocks.js: `boxes` in 16ths [x0, y0, z0, x1, y1, z1], `shape`, `sound`, `key`).
 *
 * @param {object|undefined} d - a block definition
 * @returns {{kind: string, top: number, width: number, run: number, along: "x"|"z"|null, cx: number, cz: number, pillar: boolean, lip: number}|null}
 *   lip: how far (blocks) the block's collision box stands over its standing surface (a fence's post is 1 block high but stops a body at 1.625), so a bird can only fly down to `top + lip` and hops the rest; top: height of the surface in the block (0..1 of a block); width and run: its short and long side in 16ths; along: the way a line runs; cx, cz: its middle (0..1 of a block); pillar: a plain cube that only counts when it stands alone
 *
 * @example gripOf({key: "iron_fence", shape: "fence", boxes: [[7, 0, 7, 9, 16, 9]], sound: "metal"}).kind // "post" (a bare railing post: 2/16 square, run 2)
 * @example gripOf({key: "wire", shape: "fence", boxes: [[0, 6, 7, 16, 8, 9]], sound: "metal"}) // {kind: "line", top: 0.5, width: 2, run: 16, along: "x", cx: 0.5, cz: 0.5, pillar: false, lip: 0}
 * @example gripOf({key: "stone", shape: "cube", sound: "stone"}) // null (the ground)
 * @example gripOf({key: "oak_leaves", shape: "cube", sound: "leaves"}).kind // "foliage"
 * @example gripOf({key: "oak_log", shape: "cube", sound: "wood"}).pillar // true
 */
export function gripOf(d) {
  if (!d || d.liquid || d.damage || HOT.test(d.key) || d.attached === "wall") return null;
  const whole = {top: 1, width: 16, run: 16, along: null, cx: 0.5, cz: 0.5, pillar: false, lip: 0};
  if (d.sound === "leaves") return {kind: "foliage", ...whole};
  if (d.key.startsWith("thatch")) return {kind: "roof", ...whole};
  if (d.key.startsWith("crop_")) return {kind: "crop", ...whole, top: 14 / 16};
  const boxes = d.boxes?.filter(b => b.length >= 6);
  if (!boxes?.length) return d.shape === "cube" && d.solid !== false && PILLAR.test(d.key) ? {kind: "post", ...whole, pillar: true} : null;
  const high = Math.max(...boxes.map(b => b[4])), tops = boxes.filter(b => b[4] === high);
  const x0 = Math.min(...tops.map(b => b[0])), x1 = Math.max(...tops.map(b => b[3])), z0 = Math.min(...tops.map(b => b[2])), z1 = Math.max(...tops.map(b => b[5]));
  const wx = x1 - x0, wz = z1 - z0, width = Math.min(wx, wz), run = Math.max(wx, wz), along = wx === wz ? null : wx > wz ? "x" : "z";
  const stops = d.collide?.length ? Math.max(...d.collide.map(b => b[4])) : high;
  const at = {top: high / 16, width, run, along, cx: (x0 + x1) / 32, cz: (z0 + z1) / 32, pillar: false, lip: Math.max(0, stops - high) / 16};
  if (d.shape === "slab" || d.shape === "stair") return {kind: "roof", ...at};
  if (width <= LINE_MAX && run >= LINE_RUN_MIN) return {kind: "line", ...at};
  if (width <= POST_MAX && run <= 2 * width) return {kind: "post", ...at};
  if (width <= POST_MAX && run >= LINE_RUN_MIN) return {kind: "line", ...at}; // a stone wall: a broad ledge that runs
  return null;
}

/**
 * Pure function. Whether a bird of this species can stand on a surface, and how much it wants to: 0 when it cannot or will not.
 *
 * @param {object|null} g - gripOf's result
 * @param {object} species - a SPECIES row
 * @param {boolean} roosting - judge it as a bed for the night
 * @param {boolean} cold - cold weather: sheltering foliage is worth more, open wires and ridges less
 * @returns {number}
 *
 * @example appeal({kind: "line", width: 2}, SPECIES.finch, false, false) // 1.8 (finches line up on wires)
 * @example appeal({kind: "line", width: 2}, SPECIES.gull, false, false) // 0 (a gull does not stand on a wire)
 * @example appeal({kind: "post", width: 16}, SPECIES.gull, false, false) // 3 (a gull loves a piling)
 * @example appeal({kind: "foliage", width: 16}, SPECIES.finch, true, true) // 6 (a cold night: into the leaves)
 * @example appeal({kind: "post", width: 2}, SPECIES.owl, false, false) // 0 (too thin for an owl)
 */
export function appeal(g, species, roosting, cold) {
  if (!g || g.width < species.width) return 0;
  const w = (roosting ? species.roost : species.like)[g.kind];
  if (!roosting || !cold) return w;
  return g.kind === "foliage" ? w * 2 : g.kind === "line" || g.kind === "roof" ? w / 2 : w;
}

/**
 * Pure function. How many birds one block's surface holds side by side: a line takes one bird per `slot` blocks, anything else one.
 * @param {object} g - gripOf's result @param {object} species
 * @returns {number}
 * @example slotsOn({kind: "line", run: 16}, SPECIES.finch) // 3
 * @example slotsOn({kind: "line", run: 16}, SPECIES.crow) // 2
 * @example slotsOn({kind: "post", run: 6}, SPECIES.finch) // 1
 */
export const slotsOn = (g, species) => (g.kind === "line" ? Math.max(1, Math.floor(g.run / 16 / species.slot)) : 1);

/**
 * Pure function. The yaw (0 faces -z, like heading in bestiary/kit.js) along a line in the direction `sign` (+1 or -1 along +x or +z).
 * @param {"x"|"z"} along @param {number} sign
 * @returns {number}
 * @example lineYaw("z", 1) // Math.PI (looking +z)
 * @example lineYaw("x", 1) // -Math.PI / 2 (looking +x)
 */
export const lineYaw = (along, sign) => (along === "x" ? -sign * Math.PI / 2 : sign > 0 ? Math.PI : 0);

const cache = [];
/** Query (cached per id; the registry is fixed after load). The grip of block `id`, or null. */
export function gripOfId(id) {
  let g = cache[id];
  if (g === undefined) cache[id] = g = gripOf(blocks[id]);
  return g;
}

/**
 * Query. Whether a plain cube stands alone: at least PILLAR_OPEN_SIDES of its four sides are open (a piling, a mast, a chimney, a sea stack of bricks).
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @returns {boolean}
 */
export function standsAlone(getBlock, x, y, z) {
  let open = 0;
  for (const [dx, dz] of NEIGHBOURS) if (!blocks[getBlock(x + dx, y, z + dz)]?.solid) open++;
  return open >= PILLAR_OPEN_SIDES;
}

/**
 * Query. The way a gripped block runs when its own shape does not say (a fence post): the axis with neighbours that are also gripped lines or posts.
 * @returns {"x"|"z"|null}
 */
export function runsAlong(getBlock, x, y, z) {
  const on = (dx, dz) => { const g = gripOfId(getBlock(x + dx, y, z + dz)); return g && (g.kind === "line" || g.kind === "post" && !g.pillar); };
  const ax = on(1, 0) + on(-1, 0), az = on(0, 1) + on(0, -1);
  return ax === az ? null : ax > az ? "x" : "z";
}
