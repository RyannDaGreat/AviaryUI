/**
 * The Field Guide page of the lights (ui/Journal.svelte section "lights", sundries/fieldguide.js): one entry for each light of table.js with what it is good and bad at,
 * the technique, and where to get it. The page is open from the start (the owner asked "where would I get such a thing?": the answer is in the game, not behind a "?");
 * `guide.lights` only records the day the first one of a kind was in the pack.
 */
import {LIGHTS, LIGHT_KEYS} from "./table.js";

/**
 * Pure function. The entries of the lights page.
 *
 * @returns {{key: string, name: string, icon: string, blurb: string, facts: string[]}[]} `icon` is the item key of the picture
 *
 * @example lightEntries()[0].key // "miner_flashlight"
 * @example lightEntries().find(e => e.key === "mushroom_lamp").facts[0] // "Good: Lights all around you, stays lit anywhere in the hotbar, no switch to remember."
 */
export const lightEntries = () => LIGHT_KEYS.map(key => {
  const d = LIGHTS[key];
  return {key, name: d.name, icon: key, blurb: d.technique, facts: [`Good: ${d.pro}`, `Bad: ${d.con}`, `Where: ${d.obtain}`, d.carry === "hotbar" ? "Lit while in the hotbar" : "Lit in hand, switched with right click or the Hand light key"]};
});
