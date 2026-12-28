/**
 * Fallen villages: now and then a village in the far country is one the plague took. Its citizens are infected (they walk as zombies in the tunics they wore,
 * under a hood against the sun), its windows are boarded, cobwebs hang in its doorways, a skull on a stake warns you off the door, crates of what the villagers
 * left stand by some doors, and nobody keeps a stall. A cure (plague/infection.js) turns a citizen back into the gnome it was.
 *
 * It is a village like every other (the same plan, the same houses and lanes); only what its parts draw is changed, by `fallenBuilder`, which wraps the column
 * builder a part draws with. So a fallen village keeps the footprint, doors and floors of its style, and the coherence checker judges it as it judges a living one.
 * Doors stay passable: the cobwebs slow you, they do not stop you.
 */
import {ID, blocks} from "../blocks.js";
import {hash3} from "../noise.js";
import {STEP} from "../structures/kit.js";

/** One natural village in this many has fallen. */
export const FALLEN_ONE_IN = 14;
/** Fallen villages stay this far (blocks) from the world's origin: the demo starts there (structures/villages/natural.js ORIGIN_KEEP_OUT) are tuned to the living villages. */
const FALLEN_KEEP_OUT = 400;
/** Salt of the fallen-village hash. */
const SALT = 7300;
/** Muted tunics of the fallen citizens: faded blue, rust, moss, grey, plum. */
const TUNICS = ["#5a6f8a", "#8a5a3a", "#6a7a4a", "#8a8478", "#7a4a5a"];
/** A door gets a warning post when its hash mod this is 0, and a crate of left-behind goods when it is 1 (so a quarter and a quarter of the doors). */
const POST_EVERY = 4;
/** Height (blocks) of the fence post under a skull. */
const POST_HEIGHT = 2;

/**
 * Pure function. Whether a natural village has fallen: one in FALLEN_ONE_IN, never near the world's origin.
 *
 * @param {number} seed - world seed @param {number} cx @param {number} cz - the village's centre
 * @returns {boolean}
 *
 * @example isFallen(1, 0, 0) // false (the origin keeps its living villages)
 * @example Array.from({length: 2800}, (_, i) => isFallen(7, 500 + i * 37, 900)).filter(Boolean).length > 100 // true (about one in fourteen, 200 of 2800)
 */
export const isFallen = (seed, cx, cz) => Math.hypot(cx, cz) >= FALLEN_KEEP_OUT && hash3(seed, cx, cz, SALT) % FALLEN_ONE_IN === 0;

/**
 * Pure function. The look key of a fallen citizen: "g<tunic>!" (a gnome of that tunic; "!" is the hood that keeps the sun off, see enemies/night.js zombieLook).
 * @example fallenLook(0) // "g#5a6f8a!"
 */
export const fallenLook = n => `g${TUNICS[((n % TUNICS.length) + TUNICS.length) % TUNICS.length]}!`;

/**
 * Pure function. The spawn point of a fallen citizen in place of a village gnome, or null for a gnome that kept a stall (nobody keeps a stall here).
 *
 * @param {{x: number, y: number, z: number, shop?: string}} at - the gnome's spawn: position and extra fields
 * @param {number} n - a number from the position, picks the tunic
 * @returns {{kind: string, variant: {hue: string}, was: {kind: string, hue: string, tunic: string}, gen: number}|null}
 *
 * @example fallenSpawn({shop: "potion"}, 3) // null
 * @example fallenSpawn({}, 1).kind // "zombie"
 * @example fallenSpawn({}, 1).was.tunic // "#8a5a3a"
 */
export function fallenSpawn(at, n) {
  if (at.shop) return null;
  const hue = fallenLook(n), tunic = hue.slice(1, -1);
  return {kind: "zombie", variant: {hue}, was: {kind: "gnome", hue, tunic, name: null, fallen: true}, gen: 1};
}

/** Pure function. Whether a block id is a window pane. @example isPane(ID.pane_clear) // true */
export const isPane = id => id > 0 && blocks[id].key.startsWith("pane_");

/**
 * Pure function. The three cells around a door, as [x, z] pairs: outside it (where the web hangs), and the two beside that (a post on one, a crate on the other).
 *
 * @param {number} x @param {number} z - the door's cell @param {number} facing - the world facing its front points to (0 is -z, 1 +x, 2 +z, 3 -x)
 * @returns {{out: number[], left: number[], right: number[]}}
 * @example doorCells(10, 10, 0) // {out: [10, 9], left: [9, 9], right: [11, 9]}
 */
export function doorCells(x, z, facing) {
  const [fx, fz] = STEP[facing], [sx, sz] = STEP[(facing + 1) % 4];
  const out = [x + fx, z + fz];
  return {out, left: [out[0] - sx, out[1] - sz], right: [out[0] + sx, out[1] + sz]};
}

/**
 * Command. Writes the dressing of one door: a cobweb across the doorway outside it, and by hash a skull on a stake or a crate beside it.
 * @param {object} b - the column builder @param {number} x @param {number} y @param {number} z - the door's cell @param {number} facing
 */
function dressDoor(b, x, y, z, facing) {
  const {out, left, right} = doorCells(x, z, facing), pick = hash3(x, y, z, SALT) % POST_EVERY;
  b.set(out[0], y, out[1], ID.web); b.set(out[0], y + 1, out[1], ID.web);
  if (pick === 0) { for (let k = 0; k < POST_HEIGHT; k++) b.set(left[0], y + k, left[1], ID.fence); b.set(left[0], y + POST_HEIGHT, left[1], ID.bone_block); }
  else if (pick === 1) b.set(right[0], y, right[1], ID.crate);
}

/**
 * Command. A column builder that draws the fallen version of what a part draws: panes become planks, doors get dressed, village gnomes become the fallen.
 * Everything else is the wrapped builder's own.
 *
 * @param {object} b - the column builder (structures/kit.js makeBuilder)
 * @returns {object} a builder with `set`, `mb` and `spawn` replaced
 */
export function fallenBuilder(b) {
  return {
    ...b,
    set: (x, y, z, id) => b.set(x, y, z, isPane(id) ? ID.oak_planks : id),
    mb(key, x, y, z, facing, o) {
      b.mb(key, x, y, z, facing, o);
      if (key.startsWith("door") && b.inside(x, z)) dressDoor(b, x, y, z, facing);
    },
    spawn(kind, x, y, z, extra = {}) {
      if (kind !== "gnome") return b.spawn(kind, x, y, z, extra);
      const f = fallenSpawn(extra, x * 31 + z);
      if (f) b.spawn(f.kind, x, y, z, {...extra, variant: f.variant, was: f.was, gen: f.gen});
    },
  };
}

/**
 * Pure function. The fallen version of a village plan: the same plan, each part drawing through `fallenBuilder`. A plan that has not fallen is returned as it is.
 *
 * @param {object|null} plan - a village plan ({centre: [x, z], parts, ...}) @param {number} seed - world seed
 * @returns {object|null}
 */
export function fallenVillage(plan, seed) {
  if (!plan || !isFallen(seed, plan.centre[0], plan.centre[1])) return plan;
  return {...plan, fallen: true, parts: plan.parts.map(p => ({...p, draw: b => p.draw(fallenBuilder(b))}))};
}
