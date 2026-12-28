/**
 * Difficulty of the dungeons: five tiers by distance from the world's spawn, and an optional delve level raised with Delve Keys. Pure data and
 * arithmetic: the generator (chest quality), the encounter plan and the boss scaling all read the same numbers.
 *
 * Tier: a dungeon within the Old Lands is tier 1 (the demos); every TIER_STEP blocks farther out is one more, up to TIERS.
 * Delve level: how many Delve Keys the player carries when they enter (the keys are not used up). Each level adds more creatures and tougher ones.
 */
import {OLD_LANDS} from "./constants.js";

/** The tiers run 1 to TIERS (owner msg 290: "tiers 1-5"). */
export const TIERS = 5;
/** Blocks of distance from the spawn for each tier beyond the Old Lands (a dungeon site cell is 1600 blocks, so a tier spans a few cells). */
export const TIER_STEP = 2500;

/** Pure function. @example clampTier(9) // 5 */
const clampTier = t => Math.max(1, Math.min(TIERS, t));

/**
 * Pure function. The tier of a place by its distance from the spawn at (0, 0).
 *
 * @param {number} x @param {number} z
 * @returns {number} 1..TIERS
 * @example tierAt(1000, 300) // 1 (inside the Old Lands)
 * @example tierAt(5200, 0) // 2
 * @example tierAt(-6000, 6000) // 3
 * @example tierAt(10000, 0) // 4
 * @example tierAt(90000, 0) // 5
 */
export const tierAt = (x, z) => clampTier(1 + Math.floor((Math.hypot(x, z) - OLD_LANDS) / TIER_STEP));

/** Shares of the scaling: more creatures per tier, more creatures per delve level, tougher per tier and per delve level. */
const COUNT_BASE = 0.75, COUNT_PER_TIER = 0.25, COUNT_PER_DELVE = 0.5, HEALTH_PER_TIER = 0.2, HEALTH_PER_DELVE = 0.15;

/**
 * Pure function. How many creatures a room holds: the base count of its role times the tier's share, plus the delve level's extras. The tier
 * share is rounded to the nearest whole creature; delve extras are whole creatures per base creature.
 *
 * @param {number} base - creatures the room holds at tier 1
 * @param {number} tier
 * @param {number} [delve] - delve level, 0 for none
 * @returns {number}
 * @example guardCount(2, 1) // 2
 * @example guardCount(2, 5) // 4
 * @example guardCount(2, 3, 2) // 5
 * @example guardCount(0, 5, 3) // 0
 */
export const guardCount = (base, tier, delve = 0) => Math.round(base * (COUNT_BASE + COUNT_PER_TIER * tier)) + Math.floor(base * COUNT_PER_DELVE * delve);

/**
 * Pure function. The health multiplier of the creatures of a tier and delve level.
 *
 * @example healthMult(1, 0) // 1
 * @example healthMult(5, 2) // 2.1
 */
export const healthMult = (tier, delve = 0) => 1 + HEALTH_PER_TIER * (tier - 1) + HEALTH_PER_DELVE * delve;

/**
 * Pure function. Which creatures of a kind's roster (weakest first) may appear: tier 1 the first two, each tier one more, then the whole roster.
 *
 * @param {string[]} roster
 * @param {number} tier
 * @returns {string[]}
 * @example rosterFor(["a", "b", "c", "d"], 1) // ["a", "b"]
 * @example rosterFor(["a", "b", "c", "d"], 4) // ["a", "b", "c", "d"]
 */
export const rosterFor = (roster, tier) => roster.slice(0, Math.min(roster.length, 1 + tier));

/** Chances (0..1) of an extra rare drop from a boss by tier and delve level, and of a second rare. */
const RARE_BASE = 0.3, RARE_PER_TIER = 0.1, RARE_PER_DELVE = 0.05;

/**
 * Pure function. The chance that a boss adds a roll of the rare loot table when it dies. The Relic Chest table already holds the rare guns; the
 * boss's own list holds coins and materials, so the chance is what makes a tier 5 delve pay.
 *
 * @example rareChance(1, 0) // 0.3
 * @example rareChance(5, 4) // 0.9
 * @example rareChance(5, 12) // 1
 */
export const rareChance = (tier, delve = 0) => Math.min(1, RARE_BASE + RARE_PER_TIER * (tier - 1) + RARE_PER_DELVE * delve);

/** Item key of the Delve Key (dungeons/items.js). */
export const DELVE_KEY = "dg_delve_key";

/** Words of the tiers, for the entering message and the HUD. */
export const TIER_WORDS = ["", "Tier 1", "Tier 2", "Tier 3", "Tier 4", "Tier 5"];
