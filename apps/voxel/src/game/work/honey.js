/**
 * Honey from a Beehive: right click a hive with an empty hand (or anything but a block or food) and take a Honey Jar. A hive makes one jar per game day;
 * the first jar of a hive is ready at once. When each hive was last emptied lives only in this session (a world reload fills every hive again).
 */
import {ITEM} from "../items.js";
import {newStack} from "../inventory.js";
import {blocks} from "../blocks.js";

/** Seconds a hive needs to fill one jar: one game day (DAY_SECONDS of game.js, 720). Game design, not a technical limit. */
export const HONEY_EVERY = 720;

/** @type {Map<string, number>} "x,y,z" of a hive to the play time at which it was last emptied */
const EMPTIED = new Map();

/** Command. Forgets when hives were emptied (leaving a world). */
export const clearHoney = () => EMPTIED.clear();

/**
 * Pure function. Seconds until a hive is full again (0 when full).
 *
 * @param {number|undefined} last - play time it was last emptied, undefined when never
 * @param {number} now - play time
 * @returns {number}
 *
 * @example honeyWait(undefined, 5) // 0
 * @example honeyWait(100, 400) // 420
 * @example honeyWait(100, 900) // 0
 */
export const honeyWait = (last, now) => last === undefined ? 0 : Math.max(0, HONEY_EVERY - (now - last));

/**
 * Pure function. A line that says how long a hive still needs, in plain words.
 *
 * @param {number} wait - seconds from honeyWait
 * @returns {string}
 *
 * @example waitText(720) // "The hive is empty. Come back in a day."
 * @example waitText(200) // "The hive is not full yet. Come back in a few minutes."
 */
export const waitText = wait => wait >= HONEY_EVERY / 2 ? "The hive is empty. Come back in a day." : "The hive is not full yet. Come back in a few minutes.";

/**
 * Command. A right click on a block: when it is a Beehive and the hand holds no block (that places it) and no food (that eats), takes the honey if the hive is full
 * (into the pack, or onto the ground when the pack is full) or says when it will be. True when the click was a hive's.
 *
 * @param {object} g - game (playTime, inventory, drops, player, say, sound)
 * @param {{x: number, y: number, z: number, id: number}|null} t - block aimed at
 * @param {object|null} held - item definition in hand
 */
export function useHive(g, t, held) {
  if (!t || !blocks[t.id]?.hive || held?.kind === "block" || held?.kind === "food") return false;
  const key = `${t.x},${t.y},${t.z}`, wait = honeyWait(EMPTIED.get(key), g.playTime);
  if (wait > 0) { g.say(waitText(wait)); return true; }
  EMPTIED.set(key, g.playTime);
  const left = g.inventory.add(ITEM.honey, 1);
  if (left > 0) g.drops.spawn(newStack(ITEM.honey, left), g.player.eye);
  g.sound("pickup");
  g.say("You take a jar of honey from the hive.");
  return true;
}
