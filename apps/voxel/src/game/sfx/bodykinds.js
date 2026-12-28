/**
 * Which body sound a moment calls for: the kind of a food (its bite) and the voice of a hurt (its cause). Pure, no imports, so the game
 * code can pick a name without loading the effect library (sfx/body.js plays them).
 */

/** Kinds by name, checked in order; a food that matches none is chewy. */
const FOOD_WORDS = [["soup", /stew|soup|broth|milk/], ["bread", /bread|loaf|pie|cake|bun/], ["juicy", /berr|cherr|melon|orange|fruit|grape|peach/],
  ["crunchy", /apple|nut|acorn|coconut|mix|carrot|seed|cracker/]];

/**
 * Pure function. The kind of a food, which picks its bite sound.
 *
 * @param {string} key - item key
 * @returns {"crunchy"|"juicy"|"chewy"|"bread"|"soup"}
 * @example foodKind("apple") // "crunchy"
 * @example foodKind("melon_slice") // "juicy"
 * @example foodKind("moon_stew") // "soup"
 * @example foodKind("grilled_chop") // "chewy"
 */
export function foodKind(key) {
  return (FOOD_WORDS.find(([, re]) => re.test(key)) ?? ["chewy"])[0];
}

/** Damage from one hit at which the hurt sound is the big one. */
const BIG_HIT = 6;

/**
 * Pure function. The voice sound of a hurt: the cause picks it (a fall, drowning, fire), then the size of the hit.
 *
 * @param {{amount?: number, cause?: string}} hurt - the player's hurt event
 * @returns {string} sound name
 * @example hurtSound({amount: 2}) // "hurt"
 * @example hurtSound({amount: 7, cause: "mob"}) // "hurt_big"
 * @example hurtSound({amount: 3, cause: "fall"}) // "hurt_fall"
 * @example hurtSound({amount: 2, cause: "drown"}) // "hurt_drown"
 */
export function hurtSound({amount = 1, cause} = {}) {
  if (cause === "fall" || cause === "drown" || cause === "burn") return `hurt_${cause}`;
  return amount >= BIG_HIT ? "hurt_big" : "hurt";
}
