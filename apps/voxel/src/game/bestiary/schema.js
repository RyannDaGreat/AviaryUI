/**
 * The Buddy record of a creature kind (agents/plans/bestiary.md, "Buddy schema"): what a Buddyball needs to catch any creature and what a
 * summoned Buddy knows about itself. A kind carries it as `def.buddy`; kinds without one get a derived record from `buddyOf`, so every
 * creature of the game is catchable.
 *
 *   {element, rarity 1..5, catch 0..1, moves: [{id, name, element, power, kind}], size}
 */

/** The elements, in the order a menu lists them. "beast" is the plain element of ordinary animals and people. */
export const ELEMENTS = ["water", "grass", "fire", "stone", "air", "ice", "electric", "shadow", "light", "poison", "metal", "beast"];
/** Move kinds: a blow at arm's length, a projectile, an area around the Buddy, a boost to itself or its owner. */
export const MOVE_KINDS = ["melee", "shot", "area", "buff"];
/** Size classes, smallest first: how big a summoned Buddy stands. */
export const SIZES = ["tiny", "small", "medium", "large", "huge"];
/** Body height (blocks) under which a creature falls in each size class but the last. */
const SIZE_LIMITS = [0.5, 1.0, 1.9, 3.0];
/** Rarity bounds (1 common .. 5 legendary). */
const RARITY_MIN = 1, RARITY_MAX = 5;
/** Derived records: catch chance of a common creature, and how much each rarity step above common takes off it. */
const BASE_CATCH = 0.6, CATCH_PER_RARITY = 0.12;
/** Bosses can be caught only when weakened below this share of their health (the catch chance is 0 above it). */
export const BOSS_CATCH_BELOW = 0.2;

/**
 * Pure function. The size class of a body height.
 *
 * @param {number} h - body height in blocks
 * @returns {string}
 * @example sizeOf(0.4) // "tiny"
 * @example sizeOf(1.8) // "medium"
 * @example sizeOf(3.6) // "huge"
 */
export const sizeOf = h => { const i = SIZE_LIMITS.findIndex(limit => h < limit); return SIZES[i === -1 ? SIZES.length - 1 : i]; };

/**
 * Pure function. Throws with the reason when a Buddy record is not valid; returns it otherwise.
 *
 * @param {object} b - a Buddy record
 * @param {string} [kind] - the creature kind, for the message
 * @returns {object} the same record
 * @example validBuddy({element: "fire", rarity: 2, catch: 0.5, size: "small", moves: [{id: "singe", name: "Singe", element: "fire", power: 3, kind: "shot"}]}).element // "fire"
 * @example validBuddy({element: "lava", rarity: 1, catch: 1, size: "small", moves: []}) // throws: unknown element "lava"
 */
export function validBuddy(b, kind = "?") {
  const fail = why => { throw new Error(`buddy of ${kind}: ${why}`); };
  if (!ELEMENTS.includes(b.element)) fail(`unknown element "${b.element}"`);
  if (!(Number.isInteger(b.rarity) && b.rarity >= RARITY_MIN && b.rarity <= RARITY_MAX)) fail(`rarity ${b.rarity} is not ${RARITY_MIN}..${RARITY_MAX}`);
  if (!(b.catch >= 0 && b.catch <= 1)) fail(`catch ${b.catch} is not 0..1`);
  if (!SIZES.includes(b.size)) fail(`unknown size "${b.size}"`);
  if (!Array.isArray(b.moves)) fail("moves is not a list");
  for (const mv of b.moves) {
    if (!mv.id || !mv.name) fail("a move needs an id and a name");
    if (!ELEMENTS.includes(mv.element)) fail(`move ${mv.id}: unknown element "${mv.element}"`);
    if (!MOVE_KINDS.includes(mv.kind)) fail(`move ${mv.id}: unknown kind "${mv.kind}"`);
    if (!(mv.power >= 0)) fail(`move ${mv.id}: power ${mv.power} is not a number of at least 0`);
  }
  return b;
}

/**
 * Pure function. A move record.
 *
 * @example move("singe", "Singe", "fire", 3, "shot") // {id: "singe", name: "Singe", element: "fire", power: 3, kind: "shot"}
 */
export const move = (id, name, element, power, kind) => ({id, name, element, power, kind});

/** Element guesses for the kinds that existed before the bestiary (by kind key), so the derived records are not all "beast". */
const OLD_ELEMENTS = {
  glowmoth: "light", firefly: "light", mite: "fire", magmaleaper: "fire", wickimp: "fire", sporeling: "poison", mycelid: "poison", puffcap: "poison", sporedrifter: "poison",
  boulderback: "stone", geodebrute: "stone", shardhopper: "stone", glintswarm: "light", prismeye: "light", puddlehop: "water", fish: "water", cavefin: "water", waddler: "ice",
  dripfang: "ice", finch: "air", butterfly: "air", nightkite: "air", gloombat: "shadow", cellghost: "shadow", zombie: "shadow", hollowarmor: "metal", sentinel: "metal",
  wardrone: "metal", snarevine: "grass", glowsnail: "grass", mudmaw: "water",
};

/**
 * Pure function. The Buddy record of a creature kind: its own `def.buddy`, or one derived from what it is (element by kind, size by height,
 * rarer and harder to catch when hostile or a boss, one move: a bite or a shot of its element).
 *
 * @param {string} kind
 * @param {{name: string, size: number[], health: number, hostile?: boolean, boss?: boolean, buddy?: object}} def - the kind definition (mobs.js KINDS)
 * @returns {object} a valid Buddy record
 * @example buddyOf("sheep", {name: "Sheep", size: [0.9, 1.3], health: 8}).element // "beast"
 * @example buddyOf("mite", {name: "Slag Mite", size: [0.8, 0.5], health: 6, hostile: true}).moves[0].element // "fire"
 * @example buddyOf("x", {name: "X", size: [1, 1], health: 9, buddy: {element: "ice", rarity: 1, catch: 1, size: "small", moves: []}}).element // "ice"
 */
export function buddyOf(kind, def) {
  if (def.buddy) return validBuddy(def.buddy, kind);
  const element = OLD_ELEMENTS[kind] ?? "beast";
  const rarity = def.boss ? RARITY_MAX : def.hostile ? 2 : 1;
  return validBuddy({
    element, rarity, catch: def.boss ? 0 : Math.max(0, BASE_CATCH - CATCH_PER_RARITY * (rarity - 1)), size: sizeOf(def.size[1]),
    moves: [move(`${kind}_strike`, def.hostile ? "Strike" : "Nudge", element, Math.max(1, Math.round(def.health / 6)), "melee")],
  }, kind);
}
