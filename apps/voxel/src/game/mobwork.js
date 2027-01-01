/**
 * The ONE copy of the rules of striking a creature with what is in hand: how far the hand reaches, how hard a swing hits, how long it takes, what wears.
 * The player's left click (interact.js) and a villager's swing (actor/actor.js attackJob) both read these, so the two cannot drift apart.
 */

/** Reach (blocks) of a bare hand or a tool with no reach of its own; the damage of a bare fist; of a tool that is no weapon. These are the game's own numbers (moved here from interact.js, unchanged). */
export const FIST_REACH = 3, FIST_DAMAGE = 1.5, TOOL_DAMAGE = 2.5;
/** A blow struck while falling is worth this much more. */
export const CRIT_MULTIPLIER = 1.5;
/** Seconds between two swings of an item that names no cooldown of its own. */
export const SWING_COOLDOWN = 0.4;
/** Level of the swing whoosh of a weapon or tool (the hit that follows is louder). */
export const SWING_SOUND_VOLUME = 0.6;

/**
 * Pure function. How far the hand reaches a creature: the block reach, shortened to the held item's own reach (a bare hand: FIST_REACH).
 *
 * @param {number} blockReach - the reach of the mode (REACH.survival)
 * @param {{reach?: number}|null} held - the item definition in hand
 * @returns {number} blocks
 *
 * @example mobReachOf(5, null) // 3
 * @example mobReachOf(5, {reach: 4.5}) // 4.5
 * @example mobReachOf(5, {reach: 7}) // 5
 */
export const mobReachOf = (blockReach, held) => Math.min(blockReach, held?.reach ?? FIST_REACH);

/**
 * Pure function. The damage of one swing: the item's own damage, else TOOL_DAMAGE for a tool, else FIST_DAMAGE; times CRIT_MULTIPLIER for a blow struck while falling.
 *
 * @param {{damage?: number, kind?: string}|null} held
 * @param {boolean} [falling]
 * @returns {number}
 *
 * @example swingDamage(null) // 1.5
 * @example swingDamage({kind: "tool"}) // 2.5
 * @example swingDamage({kind: "weapon", damage: 6}, true) // 9
 */
export const swingDamage = (held, falling = false) => (held?.damage ?? (held?.kind === "tool" ? TOOL_DAMAGE : FIST_DAMAGE)) * (falling ? CRIT_MULTIPLIER : 1);

/**
 * Pure function. Seconds before the next swing can be struck.
 *
 * @example swingCooldown(null) // 0.4
 * @example swingCooldown({cooldown: 0.9}) // 0.9
 */
export const swingCooldown = held => held?.cooldown ?? SWING_COOLDOWN;

/**
 * Pure function. Whether a blow wears the held item down: a weapon or a tool does, a bare hand or any other item does not.
 *
 * @example wearsOnStrike({kind: "weapon"}) // true
 * @example wearsOnStrike(null) // false
 */
export const wearsOnStrike = held => held?.kind === "weapon" || held?.kind === "tool";

/**
 * Pure function. Why a creature may not be struck or shot, or null. A resident of the Frontier (`mob.frontier`) is not hurt by the player's click (it shows who they are, interact.js), so a villager
 * does not hurt one either: if violence between people comes it comes for the player and the villagers together, as one rule.
 *
 * @param {{frontier?: object, gnomeName?: string, def?: {name: string}}} mob
 * @returns {string|null}
 *
 * @example sparedReason({frontier: {town: 1}, gnomeName: "Mara"}) // "Mara is a person of the town: nobody strikes them"
 * @example sparedReason({def: {name: "Chicken"}}) // null
 */
export const sparedReason = mob => mob?.frontier ? `${mob.gnomeName ?? mob.def?.name ?? "a resident"} is a person of the town: nobody strikes them` : null;
