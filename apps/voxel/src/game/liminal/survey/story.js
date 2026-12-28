/**
 * The story of the Survey: four people with one clockwork projector and five reels of blank film went through the Backrooms levels to film each one, meaning to
 * run the five reels together at a white door in the Yellow Rooms, the one door that "believes a whole picture". What the player finds is their notes (one beside
 * each reel, in the order they were written) and the reels. Plain data: the finds, the door and the tests read it. All words are original.
 */
import {LEVEL_IDS} from "../guide/levels.js";
import {exitsOf} from "../guide/levels.js";

/** The reels the door asks for: one per level. */
export const REELS_NEEDED = LEVEL_IDS.length;

/** The order the Survey went through the levels, and so the order of their notes. */
export const ARC_ORDER = ["yellowrooms", "chasm", "utility", "stacks", "hotel"];

/** The note beside each level's reel, by level id. Each says which reel it is, and the last way on. */
export const REEL_NOTES = {
  yellowrooms: {title: "Survey log, day 1", text: "Four of us, one projector, five reels of blank film. The rule is one reel in each place. Then all five go to the white door in these rooms and run together: Mirelle says the door only believes a whole picture. Reel one is in the box by this note. The fire door goes down to a wall of doors. Take the stair."},
  chasm: {title: "Survey log, day 6", text: "The wall of doors is a lie. Only one of them was ever a door. Teodor crossed the steel walk first and did not look down, so I did not either. Reel two is in the box. The slab door beyond the gallery sticks. Shove it, it opens onto the car halls."},
  utility: {title: "Survey log, day 9", text: "Oskar counted the cars in the car hall. Forty cars, and the same car forty times. Reel three is in the box. The freight lift goes up to the shelves, and it does not ask which way you want to go."},
  stacks: {title: "Survey log, day 14", text: "Thirty storeys of one shelf. Bao climbed to the roof and came down in somebody else's shoes. Reel four is in the box. The closets on the tenth and the thirtieth storeys are not closets."},
  hotel: {title: "Survey log, day 19", text: "The last reel. Someone has been laying the tables for us. We took the service door down. Reel five is in the box. Take all five back to the white door in the yellow rooms, and do not count the floors on the way."},
};

/** Query. The note of a level's reel: {title, text}. @example reelNote("chasm").title // "Survey log, day 6" */
export const reelNote = levelId => REEL_NOTES[levelId];

/** Pure function. A stray scrap of a level: someone else's words about the first way out of it, from the exit catalogue. @example scrapNote("chasm").title // "A scrap in pencil" */
export function scrapNote(levelId) {
  const exit = exitsOf(levelId)[0];
  return {title: "A scrap in pencil", text: `${exit.hint} (written small, under a tally)`};
}

/** What the door says while it is shut, and when it opens. */
export const DOOR_SHUT = "A white door with five slots in a brass plate. Five reels, none missing, says the plate.";
export const DOOR_COUNT = n => `${DOOR_SHUT} You hold ${n} of ${REELS_NEEDED}.`;
export const DOOR_OPEN = "You feed the five reels into the slots. The projector somewhere behind the door runs. The door becomes light.";

/** The Field Guide entry for a Way Out found (shown in the notebook's page). */
export const WAY_OUT_ENTRY = {
  title: "The Survey",
  text: "Four surveyors filmed five levels and brought the reels to one door. The door believed the picture. I ran the reels myself, and the door became light. The way out is not a place. It is a picture of the places, whole.",
};
