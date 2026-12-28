/**
 * Snowballs: the numbers and rules, pure (no game state). Snow is worth snowballs at one snowball per two eighths of a block, so a snow
 * block is four snowballs and four snowballs craft back into one block; digging, scooping and crafting never make snow from nothing.
 * The runtime (throwables/runtime.js) throws them and scoops them out of snow.
 */

/** Snowballs in one snow block (and in the recipe back to one block). */
export const BALLS_PER_BLOCK = 4;
/** Eighths of a block in a full snow block; a snow layer holds 1..7 of them (nature/blockdefs.js SNOW_LEVELS). */
export const FULL_SNOW = 8;
/** Eighths of snow in one snowball. */
export const EIGHTHS_PER_BALL = FULL_SNOW / BALLS_PER_BLOCK;
/** Throw speed (blocks per second) and fall (blocks per second squared): a lob that flies about 40 blocks on flat land at its best angle. No range limit: it flies until it lands. */
export const THROW_SPEED = 24, THROW_GRAVITY = 14;
/** Knockback of a hit (the push mobs.hurt gives, blocks per second); it hurts nothing but fire creatures. */
export const HIT_KNOCK = 3.2;
/** Damage to a creature that hates snow (fire creatures: lava leapers, dragons, fire Buddies), in health points. */
export const SNOW_HATER_DAMAGE = 3;
/** Push (blocks per second) a snowball thrown by another player gives you when it hits, and its lift. */
export const PLAYER_PUSH = 3, PLAYER_LIFT = 2;

/** Fire creatures whose definition carries no fire flag: the candle imps of the keep and the magma caves. */
const SNOW_HATING_KINDS = new Set(["wickimp"]);

/**
 * Pure function. Whether a creature kind hates snow: fire creatures (`fireproof`, or one of SNOW_HATING_KINDS) and any kind that says
 * `hatesSnow: true`. A Buddy's fire element alone does not count (a lion that roars is not made of fire).
 *
 * @param {{fireproof?: boolean, hatesSnow?: boolean}} def - a creature definition (mobs.js KINDS)
 * @param {string} [kind] - the kind's key
 * @returns {boolean}
 *
 * @example hatesSnow({name: "Magmaleaper", fireproof: true}) // true
 * @example hatesSnow({name: "Cinderkit", fireproof: true}) // true
 * @example hatesSnow({name: "Wick Imp"}, "wickimp") // true
 * @example hatesSnow({name: "Deer"}, "deer") // false
 */
export const hatesSnow = (def, kind) => Boolean(def.hatesSnow || def.fireproof || SNOW_HATING_KINDS.has(kind));

/**
 * Pure function. Damage a snowball does to a creature: SNOW_HATER_DAMAGE to the ones that hate snow, 0 (only a push) to the rest.
 *
 * @param {object} def - a creature definition
 * @param {string} [kind] - the kind's key
 * @returns {number} health points
 *
 * @example snowballDamage({fireproof: true}) // 3
 * @example snowballDamage({name: "Wolf"}, "wolf") // 0
 */
export const snowballDamage = (def, kind) => hatesSnow(def, kind) ? SNOW_HATER_DAMAGE : 0;

/**
 * Pure function. What digging a snow layer of `level` eighths drops: level / 2 snowballs. An odd level rounds up or down at random
 * (half the time each), so the snowballs on average match the snow; a one-eighth layer drops one snowball half the time.
 *
 * @param {number} level - 1..7 eighths
 * @returns {{drop: string, dropMin: number, dropMax: number, dropChance?: number}} fields for the block definition (game.js breakDrops reads them)
 *
 * @example snowLayerDrop(4) // {drop: "snowball", dropMin: 2, dropMax: 2}
 * @example snowLayerDrop(5) // {drop: "snowball", dropMin: 2, dropMax: 3}
 * @example snowLayerDrop(1) // {drop: "snowball", dropMin: 1, dropMax: 1, dropChance: 0.5}
 */
export function snowLayerDrop(level) {
  const lo = Math.floor(level / EIGHTHS_PER_BALL), hi = Math.ceil(level / EIGHTHS_PER_BALL);
  if (lo === 0) return {drop: "snowball", dropMin: 1, dropMax: 1, dropChance: level / EIGHTHS_PER_BALL};
  return {drop: "snowball", dropMin: lo, dropMax: hi};
}

/**
 * Pure function. Scooping a snowball out of snow by hand: two eighths come off the top (a full block becomes a 6/8 layer). A one-eighth
 * layer goes away and gives a snowball half the time (`chance`), so scooping never makes more snow than there was.
 *
 * @param {number} level - eighths of snow there now: FULL_SNOW for a snow block, 1..7 for a layer
 * @returns {{left: number, chance: number}} eighths left (0: the snow is gone) and the chance of getting one snowball
 *
 * @example scoopSnow(8) // {left: 6, chance: 1}
 * @example scoopSnow(3) // {left: 1, chance: 1}
 * @example scoopSnow(1) // {left: 0, chance: 0.5}
 */
export function scoopSnow(level) {
  const take = Math.min(EIGHTHS_PER_BALL, level);
  return {left: level - take, chance: take / EIGHTHS_PER_BALL};
}
