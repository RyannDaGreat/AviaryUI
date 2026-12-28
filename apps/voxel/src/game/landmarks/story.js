/**
 * Using the story blocks of the family house (blockdefs.js). The words and effects are not in the blocks: the house plan keeps a table
 * `notes` (position -> entry), and a use asks the plan of the landmark the block stands in. So the text is a pure function of the seed.
 *
 * Entries: note {title, text}; relic {text, time} (touching it moves the clock of the world: the room remembers another hour);
 * shelf {text, open: [[x, y, z], ...]} (the listed cells become air: a hidden way).
 */
import {blocks} from "../blocks.js";
import {planAt} from "../structures.js";
import {siteAt} from "./sites.js";
import {noteKey} from "./common.js";
import {noteAt} from "../giantseats/trail.js";
import {stormNoteAt} from "../lightrods/stormnotes.js";
import {kyotoNoteAt} from "../kyoto/notes.js";
import {useSurveyDoor} from "../liminal/survey/door.js";

/** Seconds a toast stays up: a base time and a time per character, so a letter can be read. */
const TOAST_BASE = 2.5, TOAST_PER_CHAR = 0.06;

/** Pure function. How long a toast of this text should stay. @example toastSeconds("") // 2.5 */
export const toastSeconds = text => TOAST_BASE + TOAST_PER_CHAR * text.length;

/** Query. The note entry of a block position: a landmark plan's note, else the note on a giant's seat (giantseats/trail.js), else null. */
export function storyEntry(terrain, x, y, z) {
  const site = siteAt(terrain.seed, x, z);
  const plan = site && planAt(terrain, site.grid === "mountain" ? "landmark_mountain" : "landmark", site.ix, site.iz);
  return plan?.notes.get(noteKey(x, y, z)) ?? noteAt(terrain, x, z) ?? stormNoteAt(terrain, x, y, z) ?? kyotoNoteAt(terrain, x, y, z) ?? terrain.liminal?.finds?.noteAt(x, y, z) ?? null; // the Backrooms survey's notes (liminal/survey/)
}

/** Command. Says a long text as a toast that stays long enough to read. */
function sayLong(g, text) { g.say(text); g.toast.t = toastSeconds(text); }

/**
 * Command. Handles a right click on a story block.
 *
 * @param {object} g - the game
 * @param {{id: number, x: number, y: number, z: number}} t - the targeted block
 * @returns {boolean} true when the click was used
 */
export function useStory(g, t) {
  const kind = blocks[t.id].story;
  if (!kind) return false;
  if (kind === "door") return useSurveyDoor(g, t); // the Way Out door of the Yellow Rooms (liminal/survey/door.js)
  const entry = storyEntry(g.world.terrain, t.x, t.y, t.z);
  if (!entry) { g.say("The page is blank."); return true; }
  g.sound("ui_open", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.5});
  if (kind === "note") sayLong(g, `${entry.title}: ${entry.text}`);
  else if (kind === "relic") {
    if (entry.time !== undefined) g.timeOfDay = entry.time;
    sayLong(g, entry.text);
  } else if (kind === "shelf") {
    for (const [x, y, z] of entry.open) g.sim.set(x, y, z, 0);
    g.sound("door_open", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    sayLong(g, entry.text);
  }
  return true;
}
