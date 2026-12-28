/**
 * Buddyball rules as pure functions: ball tiers, the catch chance, the three shakes, Buddy health, damage and levels.
 * See agents/plans/buddyballs.md (Capture rules) for the reasoning behind each number.
 */
import {BOSS_CATCH_BELOW} from "../bestiary/schema.js";

/** Ball tiers: item key, name, catch bonus, colours of the shell and of the cap (a Buddyball is a ribbed seed pod with a cap and a stem). */
export const BALLS = [
  {key: "twig_ball", name: "Twig Buddyball", bonus: 1, shell: "#b98a4e", cap: "#5f8a32"},
  {key: "copper_ball", name: "Copper Buddyball", bonus: 1.5, shell: "#d07a3e", cap: "#3f8f7a"},
  {key: "iron_ball", name: "Iron Buddyball", bonus: 2.2, shell: "#9aa8b8", cap: "#3a4250"},
  {key: "crystal_ball", name: "Crystal Buddyball", bonus: 3.5, shell: "#6fd8f0", cap: "#7a4ab0"},
];
/** The item key of a full ball (any tier: once a Buddy is inside, the tier no longer matters). */
export const FULL_BALL = "buddy_ball";
/** Colours of a full ball (any tier): a honey shell, a dark cap, and its stem lit. */
export const FULL_LOOK = {shell: "#e2b04a", cap: "#5a3a22"};


/** A boss weakened below BOSS_CATCH_BELOW of its health (bestiary/schema.js) is caught at least at this kind rate, even when its record says 0. */
const BOSS_RATE = 0.08;
/** Share of the chance that health removes: at full health a creature is this much harder than at no health. */
const HEALTH_WEIGHT = 2 / 3;
/** Bonus for a stunned creature, and for a throw from behind a creature that is not fighting anyone. */
export const STUN_BONUS = 1.5, BACK_BONUS = 1.5;
/** Shakes a ball makes before it clicks shut. */
export const SHAKES = 3;

/**
 * Pure function. The chance (0..1) that a ball catches a creature: kind rate x health factor x bonus, at most 1. The kind rate is the
 * creature's own catch rate (`base`: bestiary/schema.js `buddyOf`, lower for rarer kinds). A boss cannot be caught until it is below
 * BOSS_CATCH_BELOW of its health.
 *
 * @param {{health: number, maxHealth: number, base: number, boss?: boolean, bonus: number}} o - bonus: ball tier x stun x back bonuses
 * @returns {number}
 *
 * @example catchChance({health: 6, maxHealth: 6, base: 0.6, bonus: 1}).toFixed(2) // "0.20" (a common frog at full health, plain ball)
 * @example catchChance({health: 1, maxHealth: 9, base: 0.48, bonus: 1}).toFixed(2) // "0.44" (a nearly beaten zombie)
 * @example catchChance({health: 1, maxHealth: 9, base: 0.48, bonus: 2.25}).toFixed(2) // "1.00" (the same, copper ball, stunned: capped)
 * @example catchChance({health: 50, maxHealth: 100, base: 0, boss: true, bonus: 3.5}) // 0 (a boss above a fifth of its health)
 * @example catchChance({health: 10, maxHealth: 100, base: 0, boss: true, bonus: 3.5}).toFixed(3) // "0.261"
 */
export function catchChance({health, maxHealth, base, boss = false, bonus}) {
  const share = Math.max(0, Math.min(1, health / maxHealth));
  if (boss && share > BOSS_CATCH_BELOW) return 0;
  const kindRate = boss ? Math.max(base, BOSS_RATE) : base;
  return Math.min(1, kindRate * (1 - HEALTH_WEIGHT * share) * bonus);
}

/**
 * Pure function. How many of the three shakes pass, given one random number per shake: each passes with chance^(1/3), so all three pass with
 * `chance`. A failed shake ends the roll (the creature breaks free on that shake).
 *
 * @param {number} chance - 0..1
 * @param {number[]} rolls - SHAKES random numbers in 0..1
 * @returns {number} 0..SHAKES; SHAKES means caught
 *
 * @example shakesPassed(1, [0.99, 0.99, 0.99]) // 3
 * @example shakesPassed(0.125, [0.1, 0.4, 0.6]) // 2 (each shake passes under 0.5)
 * @example shakesPassed(0, [0, 0, 0]) // 0
 */
export function shakesPassed(chance, rolls) {
  const each = Math.cbrt(chance);
  let n = 0;
  while (n < SHAKES && rolls[n] < each) n++;
  return n;
}

/** Health of a Buddy as a share of its kind's wild health: a caught creature is sturdier than a wild one. */
const BUDDY_HEALTH = 2;
/** Each level adds this share of the level 1 health and damage. */
const LEVEL_GAIN = 0.12;
/** Experience for the first level up; level n needs LEVEL_XP * (n - 1)^2 in total. */
const LEVEL_XP = 12;
/** Kind health per starting level: a tough creature is caught at a higher level. */
const HEALTH_PER_LEVEL = 12;

/** Pure function. Health and damage multiplier of a level. @example levelFactor(1) // 1 @example levelFactor(6) // 1.6 */
export const levelFactor = level => 1 + LEVEL_GAIN * (level - 1);

/** Pure function. The level of a total experience. @example levelOf(0) // 1 @example levelOf(12) // 2 @example levelOf(48) // 3 @example levelOf(47) // 2 */
export const levelOf = xp => 1 + Math.floor(Math.sqrt(xp / LEVEL_XP) + 1e-9);

/** Pure function. Experience at which a level starts. @example xpFor(3) // 48 */
export const xpFor = level => LEVEL_XP * (level - 1) ** 2;

/** Pure function. The level a creature is caught at, from its kind's health. @example startLevel(9) // 1 @example startLevel(44) // 4 */
export const startLevel = kindHealth => 1 + Math.floor(kindHealth / HEALTH_PER_LEVEL);

/** Pure function. Max health of a Buddy. @example buddyMaxHealth(9, 1) // 18 @example buddyMaxHealth(9, 6) // 28.8 */
export const buddyMaxHealth = (kindHealth, level) => kindHealth * BUDDY_HEALTH * levelFactor(level);

/** A gentle kind's tackle: damage at level 1 is TACKLE_BASE plus its health over TACKLE_PER_HEALTH, one tackle every TACKLE_PERIOD seconds. */
export const TACKLE_BASE = 1.5, TACKLE_PER_HEALTH = 8, TACKLE_PERIOD = 1;

/** Pure function. Tackle damage of a gentle kind at a level. @example tackleDamage(8, 1) // 2.5 @example tackleDamage(16, 6).toFixed(1) // "5.6" */
export const tackleDamage = (kindHealth, level) => (TACKLE_BASE + kindHealth / TACKLE_PER_HEALTH) * levelFactor(level);

/**
 * Pure function. The colour of a catch chance for the crosshair label: green from 60 %, red under 25 %, yellow between.
 * @example chanceColour(0.7) // "good" @example chanceColour(0.1) // "poor" @example chanceColour(0.4) // "fair"
 */
export const chanceColour = chance => chance >= 0.6 ? "good" : chance < 0.25 ? "poor" : "fair";
