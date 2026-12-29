/**
 * The sounds of a kitchen at work: a hearth crackles while the baker's oven is being fed, a pot bubbles while a cook stirs. They play only while the sim's cook is at the
 * act (the act only exists while the sim says the worker is working), so a cold hearth is silent. The sfx2 beds (sfx/town.js) are short loops: play one again every
 * TOWN_BED_REPEAT seconds and they cross-fade into an unbroken sound.
 */
import {TOWN_BED_REPEAT} from "../../sfx/town.js";

/** The bed sound of each cooking act (activities.js acts): baking = the oven fire, stirring = the pot. */
export const BED_OF_ACT = {bake: "town_hearth", stir: "town_stew"};

/**
 * Pure function. The bed sound a cooking act needs again at a moment, or null when it needs none (not a kitchen act, or the last play is still sounding).
 *
 * @param {string} act @param {number} now - seconds @param {number|undefined} last - when this cook's bed last played
 * @returns {string|null}
 * @example bedDue("bake", 10, undefined) // "town_hearth"
 * @example bedDue("bake", 11, 10) // null (the last take plays for about 3 s)
 * @example bedDue("stir", 13.3, 10) // "town_stew"
 * @example bedDue("chop", 10, undefined) // null
 */
export function bedDue(act, now, last) {
  const name = BED_OF_ACT[act];
  return name && (last === undefined || now - last >= TOWN_BED_REPEAT) ? name : null;
}

/** Plays the kitchen beds of the cooks near the player. */
export class KitchenBeds {
  /** Command. @param {object} g - the game (g.sound) */
  constructor(g) { this.g = g; this.last = new Map(); }

  /** Command. A cook at `act` at a point this frame: plays their bed when it is due. @param {string|number} key - the cook @param {string} act @param {number} now - seconds @param {{x: number, y: number, z: number}} at */
  cue(key, act, now, at) {
    const name = bedDue(act, now, this.last.get(key));
    if (!name) return;
    this.last.set(key, now);
    this.g.sound(name, at.x, at.y + 1, at.z, {volume: 1});
  }
}
