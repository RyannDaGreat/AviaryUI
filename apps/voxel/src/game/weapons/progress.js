/**
 * Weapon levels: a gun gains experience from the damage it deals and levels up. Each level makes it hit a little harder, hold more rounds and
 * reload faster, and at set levels it can use the attachments of data.js (scope, suppressor, extended magazine) when the pack holds them.
 * There is no top level: the bonuses grow ever more slowly (they approach a ceiling, nothing cuts them off).
 *
 * Pure functions, no game state, so the tests run in node. The firing code (military/guns.js) keeps the experience per gun kind and asks
 * `tuned` for the gun it fires.
 */
import {ATTACHMENTS} from "./data.js";

/** Experience for level 2; level n needs XP_BASE * (n - 1)^2 in all. */
const XP_BASE = 60;
/** Extra experience for the hit that kills (a share of the gun's damage per shot, so a heavy gun gets more). */
const KILL_BONUS = 2;
/** Headshot experience factor. */
const HEAD_XP = 1.5;
/** Ceilings the bonuses approach: damage, magazine size and reload time saved (shares). Reached never, approached always. */
const DAMAGE_CEILING = 0.6, MAG_CEILING = 0.4, RELOAD_CEILING = 0.3;
/** A bonus at level L is CEILING * (L - 1) / (L - 1 + HALF): it reaches half the ceiling HALF levels above level 1. */
const HALF_LEVELS = 8;
/** Flash size of a suppressed shot (blocks), and the sound a suppressed gun uses. */
export const HUSH_FLASH = 0.03, HUSH_SOUND = "mil_hush";

/**
 * Pure function. The level of a gun with `xp` experience points.
 *
 * @example levelOf(0) // 1
 * @example levelOf(60) // 2
 * @example levelOf(959) // 4
 * @example levelOf(960) // 5
 */
export const levelOf = xp => 1 + Math.floor(Math.sqrt(Math.max(0, xp) / XP_BASE));

/**
 * Pure function. Experience needed in all to reach a level.
 *
 * @example xpForLevel(1) // 0
 * @example xpForLevel(5) // 960
 */
export const xpForLevel = level => XP_BASE * (level - 1) ** 2;

/**
 * Pure function. Experience a hit earns: the damage dealt, more for a headshot, and a bonus for the kill.
 *
 * @param {number} damage - damage of the hit
 * @param {number} gunDamage - the gun's damage per shot
 * @param {{head?: boolean, killed?: boolean}} hit
 *
 * @example hitXp(5, 5, {}) // 5
 * @example hitXp(10, 5, {head: true}) // 15
 * @example hitXp(5, 5, {killed: true}) // 15
 */
export const hitXp = (damage, gunDamage, {head = false, killed = false} = {}) => damage * (head ? HEAD_XP : 1) + (killed ? gunDamage * KILL_BONUS : 0);

/**
 * Pure function. How far a gun is through its current level: {level, into, need} experience points into the level and the span of the level.
 *
 * @example levelProgress(100) // {level: 2, into: 40, need: 180}
 */
export function levelProgress(xp) {
  const level = levelOf(xp), from = xpForLevel(level);
  return {level, into: Math.round(xp - from), need: xpForLevel(level + 1) - from};
}

/** Pure function. The bonus share at a level, approaching `ceiling`. @example ramp(1, 0.6) // 0 @example ramp(9, 0.6) // 0.3 */
const ramp = (level, ceiling) => ceiling * (level - 1) / (level - 1 + HALF_LEVELS);

/**
 * Pure function. The attachments a gun can use: the ones in `held` (attachment item keys the pack holds) whose level the gun has reached; of each slot only the one of the highest level counts.
 *
 * @param {number} level
 * @param {string[]} held - item keys
 * @returns {string[]} attachment keys, in data.js order
 *
 * @example activeAttachments(2, ["scope_x4", "suppressor"]) // []
 * @example activeAttachments(5, ["suppressor", "scope_x4"]) // ["scope_x4", "suppressor"]
 * @example activeAttachments(6, ["scope_x4", "long_scope", "short_scope"]) // ["long_scope"]  (one scope counts: the highest level the gun has reached)
 */
export function activeAttachments(level, held) {
  const usable = Object.keys(ATTACHMENTS).filter(k => held.includes(k) && level >= ATTACHMENTS[k].level);
  return usable.filter(k => !usable.some(o => ATTACHMENTS[o].slot === ATTACHMENTS[k].slot && ATTACHMENTS[o].level > ATTACHMENTS[k].level));
}

/**
 * Pure function. The gun as it fires at a level with attachments: a copy of the design with damage, magazine and reload adjusted and the
 * attachments' effects. Carries `key`, `level` and `quiet` (shot is silenced).
 *
 * @param {object} gun - a military/data.js design
 * @param {string} key - the gun's item key
 * @param {number} level
 * @param {string[]} attachments - active attachment keys
 * @returns {object}
 *
 * @example tuned({dmg: 10, mag: 30, reload: 2, spread: 1, flash: 0.14}, "x", 1, []).dmg // 10
 * @example tuned({dmg: 10, mag: 30, reload: 2, spread: 1, flash: 0.14}, "x", 9, []).dmg // 13
 * @example tuned({dmg: 10, mag: 30, reload: 2, spread: 1, flash: 0.14}, "x", 9, ["extended_mag"]).mag // 54
 * @example tuned({dmg: 10, mag: 30, reload: 2, spread: 1, flash: 0.14}, "x", 5, ["suppressor"]).quiet // true
 * @example tuned({dmg: 10, mag: 30, reload: 2, spread: 1}, "x", 3, ["scope_x4"]).zoom // 0.4
 * @example tuned({dmg: 10, mag: 30, reload: 2, spread: 1, range: 100}, "x", 5, ["long_barrel"]).range // 130
 */
export function tuned(gun, key, level, attachments) {
  const has = slot => attachments.map(k => ATTACHMENTS[k]).find(a => a.slot === slot);
  const scope = has("scope"), mag = has("mag"), quiet = !!has("muzzle");
  const share = key => attachments.reduce((sum, k) => sum + (ATTACHMENTS[k][key] ?? 0), 0); // the upgrades of weapons/bench.js add shares
  return {
    ...gun, key, level, quiet,
    dmg: gun.dmg * (1 + ramp(level, DAMAGE_CEILING)) * (1 + share("dmgShare")),
    spread: gun.spread * (1 - share("spreadShare")),
    kick: gun.kick * (1 - share("kickShare")),
    mag: Math.round(gun.mag * (1 + ramp(level, MAG_CEILING)) * (1 + (mag?.magShare ?? 0))),
    reload: gun.reload * (1 - ramp(level, RELOAD_CEILING)) * (1 - share("reloadShare")),
    range: gun.range * (1 + share("rangeShare")), falloff: gun.falloff && gun.falloff.map((v, i) => i < 2 ? v * (1 + share("rangeShare")) : v),
    zoom: scope ? Math.min(gun.zoom ?? 1, scope.zoom) : gun.zoom, scoped: scope ? scope.overlay !== false : gun.scoped,
    flash: quiet ? Math.min(gun.flash, HUSH_FLASH) : gun.flash,
  };
}

/**
 * Pure function. The lines a gun's level readout shows: what it unlocks at each attachment level, marked when reached.
 *
 * @example unlockLines(3).length // 3
 * @example unlockLines(3)[0] // "Level 3: Scope (unlocked)"
 */
export const unlockLines = level => Object.values(ATTACHMENTS).map(a => `Level ${a.level}: ${a.name}${level >= a.level ? " (unlocked)" : ""}`);
