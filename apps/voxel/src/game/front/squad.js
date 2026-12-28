/**
 * The Vanguard riflemen who come with you on the Front: the carrier's marines (fleet/marines.js), recruited into your squad, with the game's own squad orders (`/squad hold|follow|attack|cover`).
 * Each mission start tops the squad up to the difficulty's number (difficulty.js `squad`); a squad you already have is kept, never trimmed (the level never takes a friend away).
 */
import {MARINE_KIND, randomLookKey, squadSize} from "../fleet/marines.js";

/** Blocks beside the player where a new rifleman is put (tried in order until a loaded standing cell is found). */
const BESIDE = [2, 3, 4, 5];

/**
 * Pure function. How many riflemen to add.
 * @param {number} want - the level's squad size @param {number} have - the squad now
 * @example missing(3, 1) // 2
 * @example missing(1, 4) // 0
 */
export const missing = (want, have) => Math.max(0, want - have);

/**
 * Command. Adds riflemen to the squad beside the player until it holds `want`. Mutates the creature list (marines, recruited at once). @returns {number} how many were added
 * @param {object} g - the game @param {number} want
 */
export function topUpSquad(g, want) {
  const mobs = g.mobs, p = g.player.body, add = missing(want, squadSize(mobs));
  let made = 0;
  for (let i = 0; i < add; i++) {
    const side = i % 2 ? 1 : -1, dist = BESIDE[Math.min(BESIDE.length - 1, Math.floor(i / 2))], x = Math.floor(p.x + side * dist), z = Math.floor(p.z + 1), y = g.world.terrain.surfaceY(x, z) + 1;
    const m = mobs.spawn(MARINE_KIND, x + 0.5, y, z + 0.5, {variant: {hue: randomLookKey("marine")}});
    (m.bst ??= {}).squad = true;
    made++;
  }
  return made;
}
