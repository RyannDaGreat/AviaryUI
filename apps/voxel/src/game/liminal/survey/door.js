/**
 * The Way Out door of the Yellow Rooms. A right click with all five reels in the pack feeds them to the door: the door becomes the white light that leaves the level
 * (the same block as the white light of the way_out piece), the reels are taken, a Surveyor's Medal and three Amber Water are given, and the notebook records the day.
 */
import {ID} from "../../blocks.js";
import {ITEM} from "../../items.js";
import {REELS_NEEDED, DOOR_COUNT, DOOR_OPEN} from "./story.js";

/** The reward: [item key, count]. */
export const REWARD = [["survey_medal", 1], ["amber_water", 3]];

/**
 * Command. Handles a right click on the White Door: says how many reels are held, or opens the door when all are. Takes the reels, gives the reward, logs the notebook.
 *
 * @param {object} g - the game
 * @param {{x: number, y: number, z: number}} t - the targeted block
 * @returns {boolean} true (the click is always used)
 */
export function useSurveyDoor(g, t) {
  const have = g.inventory.count("reel_fragment");
  if (have < REELS_NEEDED) { g.say(DOOR_COUNT(have)); return true; }
  const door = g.world.terrain.liminal?.finds?.doorAt();
  if (!door) throw new Error("survey: a White Door block in a world whose level has no door site");
  g.inventory.remove("reel_fragment", REELS_NEEDED);
  for (const dy of [0, 1]) g.sim.set(door.x, door.y + dy, door.z, ID.lim_way_out);
  for (const [key, n] of REWARD) { const left = g.inventory.add(ITEM[key], n); if (left) g.drops.spawn({id: ITEM[key], n: left}, [t.x + 0.5, t.y + 0.5, t.z + 0.5]); }
  g.ages.notebook.openWayOut(g.sundries.days);
  g.sound("door_open", t.x + 0.5, t.y + 0.5, t.z + 0.5);
  g.say(DOOR_OPEN);
  return true;
}
