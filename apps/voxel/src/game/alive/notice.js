/**
 * How a skittish herd notices a person who walks up to it (animals.js herd): by SIGHT (the Frontier's sight rule, frontier/world/sight.js canSee: near enough, light where the person stands, nothing opaque in the line),
 * and a person who CREEPS (body.creep < 1: a hunter stalking, huntrun.js) is noticed only by chance, more likely the nearer they come and the faster they go. A person who strides (creep 1 or none) is noticed at once
 * inside the herd's scare radius, as before. Every figure here is invented and not approved by owner.
 *
 * Glossary: scare = the radius (blocks) inside which the herd takes fright of a strider; creep = the share (0..1) of walking speed a person keeps while stalking.
 */
import {canSee} from "../frontier/world/sight.js";
import {OPAQUE} from "../blocks.js";

/** A creeping person is noticed by chance out to this many times the scare radius. Not approved by owner. */
export const CREEP_REACH = 2;
/** Chance per second of noticing a creeper at the creeper's full speed right beside the herd; it falls to 0 at the reach and is scaled by the creep. Not approved by owner. */
export const NOTICE_RATE = 0.2;

/**
 * Pure function. The chance, in a step of dt seconds, that a herd notices a person who is `dist` blocks off, given the scare radius and the person's creep. Strider (creep 1): certain inside the scare radius, else 0.
 * Creeper: NOTICE_RATE * creep * (1 - dist / reach) per second out to CREEP_REACH scare radii.
 *
 * @param {number} dist - blocks @param {number} scare - blocks @param {number} creep - 0..1 @param {number} dt - seconds
 * @returns {number} 0..1
 *
 * @example noticeChance(8, 14, 1, 0.1) // 1 (a strider inside the scare radius)
 * @example noticeChance(20, 14, 1, 0.1) // 0
 * @example noticeChance(14, 14, 0.5, 1) // 0.05 (a creeper at half speed, half way out to the reach: 0.2 * 0.5 * 0.5)
 * @example noticeChance(30, 14, 0.5, 1) // 0 (beyond the reach)
 */
export function noticeChance(dist, scare, creep, dt) {
  if (creep >= 1) return dist < scare ? 1 : 0;
  const reach = scare * CREEP_REACH;
  return dist < reach ? NOTICE_RATE * creep * (1 - dist / reach) * dt : 0;
}

/**
 * Query. Whether a creature's eyes reach a walker now (sight.js canSee on the cell of the walker's middle: light there, nothing opaque in the line).
 *
 * @param {{getBlock: Function, getLight: Function}} world @param {number} skyScale - the sky's light share now (mobs.skyScale)
 * @param {{x: number, y: number, z: number}} from - the creature's body @param {{x: number, y: number, z: number, h?: number}} to - the walker's body
 * @returns {boolean}
 */
export function walkerSeen(world, skyScale, from, to) {
  const light = (x, y, z) => { const l = world.getLight(Math.floor(x), Math.floor(y), Math.floor(z)); return Math.max(l.sky * skyScale, l.block) / 15; };
  return canSee({x: from.x, y: from.y, z: from.z}, [Math.floor(to.x), Math.floor(to.y + (to.h ?? 1) / 2), Math.floor(to.z)], light, (x, y, z) => OPAQUE[world.getBlock(x, y, z)] === 1);
}
