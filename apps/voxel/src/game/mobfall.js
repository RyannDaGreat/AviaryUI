/**
 * Falls of creatures. A creature falls by the same rule as the player (player.js): the blocks it drops through the air add up, and the landing hurts when the fall was
 * longer than a safe one (`PLAYER.safeFall`, scaled by the world's gravity). Swimming, flying, a cushion block or a bounce block under the feet takes the fall away.
 */
import {PLAYER} from "./player.js";

/**
 * Pure function. The damage of a landing after `fall` blocks: nothing up to the safe fall, then one point and one more for each block of gravity-scaled drop
 * (the player's own formula, so a creature and the player hurt by the same fall).
 *
 * @param {number} fall - blocks fallen
 * @param {number} [gravity] - the world's gravity as a share of the usual (the Moon: 0.3)
 * @returns {number} whole health points
 *
 * @example fallDamage(3) // 0: a hop off a ledge
 * @example fallDamage(10) // 7: the player loses the same from ten blocks
 * @example fallDamage(10, 0.3) // 0: on the Moon ten blocks are a stumble
 */
export function fallDamage(fall, gravity = 1) {
  const safe = PLAYER.safeFall / gravity;
  return fall > safe ? Math.floor((fall - safe) * gravity) + 1 : 0;
}

/**
 * Pure function. One step of a creature's fall ledger: the blocks fallen so far, and the damage when it lands.
 *
 * @param {number} fall - blocks fallen since it last stood on something or swam
 * @param {{onGround: boolean, vy: number, dt: number, free: boolean, soft: boolean, gravity?: number}} s - `free`: swimming, flying or carried (no fall); `soft`: a cushion or a bounce under it
 * @returns {{fall: number, damage: number}}
 *
 * @example fallStep(0, {onGround: false, vy: -10, dt: 0.5, free: false, soft: false}) // {fall: 5, damage: 0}
 * @example fallStep(5, {onGround: true, vy: 0, dt: 0.02, free: false, soft: false}) // {fall: 0, damage: 2}
 * @example fallStep(5, {onGround: true, vy: 0, dt: 0.02, free: false, soft: true}) // {fall: 0, damage: 0}
 * @example fallStep(8, {onGround: false, vy: -5, dt: 0.1, free: true, soft: false}) // {fall: 0, damage: 0}: it reached water
 */
export function fallStep(fall, {onGround, vy, dt, free, soft, gravity = 1}) {
  if (free) return {fall: 0, damage: 0};
  if (onGround) return {fall: 0, damage: soft ? 0 : fallDamage(fall, gravity)};
  return {fall: vy < 0 ? fall - vy * dt : fall, damage: 0};
}
