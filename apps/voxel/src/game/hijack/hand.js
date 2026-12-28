/**
 * The player's hand weapons against crafts (planes, helicopters, ships): a bullet that lands on a hostile craft harms its hull, and one that lands at the pilot's seat drives the
 * crew off (hijack/index.js). Split from index.js because the fleet's combat code imports index.js, and this file imports the fleet's combat code.
 */
import {hurtCraft, isCraft} from "../fleet/combat.js";
import {crewTakesHit, HAND_SHARE} from "./index.js";

/**
 * Command. A bullet of the player hit a block of an assembly. A hostile craft (enemy team) loses hull by the bullet's damage; a friendly one takes none. Then the crew gets its chance to bail.
 *
 * @param {object} g - the game @param {object} asm - the assembly hit @param {number} damage - bullet damage after falloff @param {number[]} point - world [x, y, z] of the hit
 * @returns {boolean} whether the assembly was a hostile craft that took the hit
 */
export function handHitCraft(g, asm, damage, point) {
  if (!isCraft(asm) || asm.controller.team !== "enemy" || asm.controller.dying) return false;
  if (!crewTakesHit(asm, point)) hurtCraft(asm, damage * HAND_SHARE); // hurtCraft also lets a crew of a low hull bail
  return true;
}
