/**
 * The tales told at a campfire (review289 idea 24). A fire ring in open country sometimes has a storyteller on one of its stumps. Sit on a log and the teller
 * goes on with the tale, a line every few seconds (a seat tick, acts.js SEAT_TICKS.story); right click the teller and each click is the next line. A tale is a
 * handful of short lines about things that are in this world (the Lantern Shrines, the Great Mountain, the Tide Hearts, the Skybeams, the Beanstalk, the Frostbite
 * Shelf, Undermere). Plain data and pure functions; nothing is saved: the tale a fire tells comes from its place.
 */

/** Seconds before the first line when you sit down, and between lines. */
export const STORY_FIRST = 4, STORY_GAP = 7;

/** A tale is a title and its lines, each a line the HUD can show at once (about 120 letters at most). */
export const TALES = [
  {title: "The first lantern", lines: [
    "My gran said the first Lantern Shrine was lit by one penguin with one match.",
    "The night was so cold the match shook. She cupped it in both flippers and walked a whole day.",
    "When she reached the stone the match had burned down to her flipper. She lit the shrine anyway.",
    "That is why the shrines are warm even in the snow. They are still paying her back.",
  ]},
  {title: "The mountain that grew", lines: [
    "They say the Great Mountain was a hill once, no taller than this stump.",
    "Every traveller who climbed it left one stone on top, to be polite.",
    "Nobody stopped to count. Now the top is in the clouds and the stones are still coming.",
    "So bring a stone. It is only manners.",
  ]},
  {title: "The heart in the water", lines: [
    "Down in the deep water there is a heart that does not beat. It breathes.",
    "A diver lost her air once, far below. She sank to the heart and sat on it like a stool.",
    "She stayed an hour and came up with her lungs full and her hands empty.",
    "Ask her what it was like and she only says: calm.",
  ]},
  {title: "The beam on the copper", lines: [
    "A farmer left her copper roof in the rain until it went green, then laid it flat.",
    "That night a line of light stood straight up from it, into the sky.",
    "Her sick goat lay in the light and woke in the morning asking for breakfast.",
    "She never sold the field. She put a fence round it, and left the gate open.",
  ]},
  {title: "The bean that was too big", lines: [
    "A boy planted one bean and went to bed. The stalk was through the roof by breakfast.",
    "His mother said, climb it and see what is up there. He said, what if it is nothing.",
    "She said, then you will have climbed a beanstalk for nothing. Not many can say that.",
    "He came back down a week later and would not say what he saw. He only smiled.",
  ]},
  {title: "The ice that sings", lines: [
    "On the Frostbite Shelf the ice talks at night. It is only cracking, the old folk say.",
    "A fisher sat out there once and answered it, crack for crack, in his own knock on the ice.",
    "By morning there was a boot-sized hole in the ice, with a fish waiting in it.",
    "He took the fish. He never answered the ice again, out of respect.",
  ]},
  {title: "Under the lake", lines: [
    "There is a whole town under Undermere, and every window in it has a lamp.",
    "Nobody knows who lights them. Nobody has ever seen a lamp go out.",
    "A diver knocked on one door. The lamp inside turned up a little, the way you do for a guest.",
    "She did not go in. She said it felt rude to arrive without bread.",
  ]},
  {title: "The night the fire went out", lines: [
    "One winter this very fire went out, and the whole camp sat in the dark and said nothing.",
    "Then somebody said, I know a story. Somebody else said, tell it quietly.",
    "They told stories till dawn, and by the last one the logs were warm again, though nobody had lit them.",
    "That is the secret of a campfire. It runs on stories. Keep talking.",
  ]},
];

/**
 * Pure function. The tale a fire tells, from its place.
 *
 * @param {number} unit - a number in [0, 1) from a hash of the fire's place
 * @returns {{title: string, lines: string[]}}
 * @example tellOf(0).title // "The first lantern"
 * @example tellOf(0.999).title // "The night the fire went out"
 */
export const tellOf = unit => TALES[Math.min(TALES.length - 1, Math.floor(unit * TALES.length))];

/**
 * Pure function. The next line of a tale when somebody asks again and again (right click on the teller): it goes round.
 *
 * @param {string[]} lines @param {number} heard - how many lines have been told already
 * @returns {string}
 * @example nextLine(["a", "b"], 0) // "a"
 * @example nextLine(["a", "b"], 3) // "b"
 */
export const nextLine = (lines, heard) => lines[heard % lines.length];

/**
 * Pure function. The line a seated listener is due to hear, or null: one line at STORY_FIRST seconds and one more every STORY_GAP seconds after it, then none.
 *
 * @param {string[]} lines @param {number} told - lines already told @param {number} seconds - since sitting down
 * @returns {string|null}
 * @example dueLine(["a", "b"], 0, 3) // null
 * @example dueLine(["a", "b"], 0, 4) // "a"
 * @example dueLine(["a", "b"], 1, 10) // null (the second is at 11 seconds)
 * @example dueLine(["a", "b"], 1, 11) // "b"
 * @example dueLine(["a", "b"], 2, 99) // null (the tale is over)
 */
export const dueLine = (lines, told, seconds) => (told < lines.length && seconds >= STORY_FIRST + told * STORY_GAP ? lines[told] : null);
