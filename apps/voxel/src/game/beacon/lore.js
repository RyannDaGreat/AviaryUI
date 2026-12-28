/**
 * What the Lightkeepers say (pure text, no game state). Each Light Garden has one story out of STORIES, chosen by its seed. The kneeling folk
 * round the altar each carry one part: the first three tell the story, the fourth says how this garden's light works (its source and its
 * colours), the fifth says what happens when it is solved. After the garden is solved they say something else, and it is glad.
 * All the myths are original. Plain words, short lines.
 */

/** @typedef {{name: string, lines: [string, string, string], glad: [string, string, string]}} Story */

/** @type {Story[]} Twelve stories: three lines before the garden is solved, three after. */
export const STORIES = [
  {name: "The First Mirror",
    lines: ["Before the sky had lamps, a girl held a bowl of water to the sun. It looked back.", "She turned the bowl, and the sun turned with it. That was the first mirror.", "Every mirror here is that bowl. Turn them one step, then look where the light goes."],
    glad: ["The sun looked back at us again. Did you see it?", "The girl would have laughed at how long it took us.", "Come back at any hour. The bowl is full."]},
  {name: "The Crow and the Spark",
    lines: ["A crow once stole a spark from the sun and dropped it on this hill.", "The first Keepers built a tower round it, so it would not be lonely, and then another, and another.", "The spark never went out. It only moves from tower to tower. Follow it."],
    glad: ["The spark is home. Listen: the towers are humming.", "The crow was watching all along, we think.", "Leave a seed on the altar, if you have one."]},
  {name: "The Long Night",
    lines: ["The night once lasted nine days. The Keepers passed one lantern up the towers, hand to hand.", "On the ninth day the dawn heard them and came early.", "We still pass the light along. Start at the lantern, and go one tower at a time."],
    glad: ["Nine days, and then you. We are grateful in the same way.", "The dawn is early today.", "Pass it on."]},
  {name: "The Tide of Glass",
    lines: ["They say the sea rose into the sky and set as glass. The mirrors are its pieces.", "A piece turns the light the way the sea turns a boat.", "If the light goes wide of the lamps, you are steering it the wrong way. Turn it back."],
    glad: ["The tide came in tonight, and went out again where it should.", "Stand on the top and look down at it.", "Salt keeps. So does this."]},
  {name: "The Quiet Bell",
    lines: ["There was a bell that rang with light instead of sound. Nobody could hear it, so nobody listened.", "The Keepers learned to hear it with their eyes.", "When the lamps answer the lantern, you will hear the bell. Make them answer."],
    glad: ["Did you hear it? Everyone hears it, once.", "The bell is not for us. It is for whoever is far away.", "Rest here as long as you like."]},
  {name: "The Lost Stars",
    lines: ["Stars fell in a field. The Keepers sent them back up as light, tower to tower.", "Not every garden can do it alone. Some wait for the others.", "Look for a second garden, and a third. When the last one burns, the sky answers."],
    glad: ["One star is on its way home. Tell the others.", "We saw the sky shiver.", "Go on to the next garden. They are waiting."]},
  {name: "The Two Sisters",
    lines: ["Two sisters spoke across the valley in light, one only in red, one only in blue.", "Their words never mixed. Each reached the right window.", "Some of our lamps want one colour and no other. Send each one through its own glass."],
    glad: ["Red said hello. Blue said it back.", "They are still talking, over our heads.", "Take your time getting down."]},
  {name: "The Weaver's Thread",
    lines: ["A beam is a thread, a mirror a needle's eye. The sky is torn cloth.", "Every garden is a stitch.", "Pull the thread through every eye in the right order, and the cloth holds a little longer."],
    glad: ["Another stitch. The cloth will hold.", "Watch the thread. It shines now.", "The weaver says thank you, in her way."]},
  {name: "The Quiet Fox",
    lines: ["A fox carried a lantern between the towers at dusk. He never looked back or dropped it.", "He knew which way each tower faced, and so can you.", "Ask each mirror where the light comes from before you ask where it should go."],
    glad: ["He is somewhere near, we think, and pleased.", "The lantern is steady. Look.", "Do not follow him. He does not like to be thanked."]},
  {name: "The Sleeper's Lamp",
    lines: ["The first lantern slept through every night. It woke when the sun touched it, and not before.", "Some lanterns in the world still do.", "If this one is dark, it is only asleep. Set the mirrors, then wait for the morning."],
    glad: ["It woke for you. It does not do that for everyone.", "Listen to the stone warming.", "Tomorrow it will wake again, by itself."]},
  {name: "The Heron's Clock",
    lines: ["A heron turned her head at the same moment each day, and people set their lives by it.", "Some lanterns turn their heads like that, slowly, and look at each tower in turn.", "Set the mirrors for the one look that matters. Then wait for the lantern to turn."],
    glad: ["She turned her head, and the whole garden looked back.", "We will keep time by it now.", "Come at dusk. It is lovely at dusk."]},
  {name: "The Salt Road",
    lines: ["Keepers once walked a salt road from tower to tower, carrying one polished stone each.", "The roads are gone. The stones became mirrors.", "Like a road, the light has a way in and a way out. Follow it to the lamp."],
    glad: ["The road is lit again, if only for an evening.", "Salt remembers. So do we.", "Mind the steps going down."]},
];

/** What each kind of source says about itself (the fourth part). */
export const SOURCE_LINES = {
  fixed: "The lantern burns day and night. It never goes out.",
  sun: "This lantern drinks the sun. At night it sleeps. Work by day.",
  sweep: "This lantern turns its head. Set the mirrors, then wait for it.",
};
/** Extra line when targets want colours or when the beam splits. */
export const COLOUR_LINE = "Some lamps want one colour only. The glass on top shows which.";
export const SPLIT_LINE = "One beam can split in two. Each half needs its own lamp.";

/** What the Keepers say will happen when the garden is solved (the fifth part), by reward kind. */
export const REWARD_LINES = {
  vault: "When every lamp burns, the hill door opens on the Keepers' stores.",
  stair: "When every lamp burns, a stair rises to the tall stone.",
  tree: "When every lamp burns, the dead tree grows again. It only waited.",
  fountain: "When every lamp burns, the water returns. It lies under the stone.",
  statue: "When every lamp burns, the stone figure turns gold and lets go.",
  garden: "When every lamp burns, this dry bed blooms quickly.",
  star: "Lamps all lit, a beam rises. Every garden lit, the sky answers.",
};

/** What a Keeper says once the garden is solved, by reward kind (the fifth part). */
export const REWARD_DONE_LINES = {
  vault: "The door stands open. Take what is meant to be taken.",
  stair: "Go up. The top step is wide enough for two.",
  tree: "Look at it. Nothing we did made it grow, only your mirrors.",
  fountain: "Drink if you want. It is cold and very old.",
  statue: "She is free. Do not be afraid of her.",
  garden: "Walk through it. It is yours as much as ours.",
  star: "Look up. The beam goes on past sight.",
};

/** Part of the cultist's talk at each place in the ring (the first three tell the story; 3 is the garden's light; 4 is the reward). */
export const ROLES = 5;

/**
 * Pure function. The lines one kneeling Keeper says, in the order a player hears them as they keep talking to the same Keeper.
 *
 * @param {{story: number, source: string, colours: boolean, splits: boolean, reward: string}} site
 * @param {number} role - which Keeper of the ring (0 .. ROLES - 1; a larger number wraps)
 * @param {boolean} solved - whether the garden has been solved
 * @returns {string[]} one to three lines
 *
 * @example linesFor({story: 0, source: "fixed", colours: false, splits: false, reward: "vault"}, 0, false)[0].startsWith("Before the sky") // true
 * @example linesFor({story: 0, source: "sun", colours: false, splits: false, reward: "vault"}, 3, false)[0].includes("drinks the sun") // true
 * @example linesFor({story: 5, source: "fixed", colours: false, splits: false, reward: "star"}, 4, true)[0].startsWith("Look up") // true
 */
export function linesFor(site, role, solved) {
  const story = STORIES[((site.story % STORIES.length) + STORIES.length) % STORIES.length], r = ((role % ROLES) + ROLES) % ROLES;
  if (r < 3) return solved ? [story.glad[r]] : [story.lines[r]];
  if (r === 4) return [solved ? REWARD_DONE_LINES[site.reward] : REWARD_LINES[site.reward]];
  const how = [SOURCE_LINES[site.source], ...(site.colours ? [COLOUR_LINE] : []), ...(site.splits ? [SPLIT_LINE] : [])];
  return solved ? [`The light runs where you sent it. ${story.name} is a true story, after all.`] : how;
}
