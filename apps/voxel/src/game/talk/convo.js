/**
 * The shape of one talk, as pure functions: how it opens, what an answer is made of, and which replies are offered. The runtime (talk/runtime.js) owns the state
 * (who, what was said, the Find lookups); this file only decides words and menus from facts, a list of lines said before and a random source.
 *
 * A talk is short on purpose (owner: "Keep conversations with NPC's short and meaningful and not meandering", numbers in talk/style.js): it opens with ONE line, the most relevant
 * thing the person has to say right now; each reply gets ONE line back; Goodbye closes with nothing said. No greeting, no aside, no goodbye line.
 */
import {TEMPLATES, REMARK_TIERS, ASKS, TRADE_ASKS, BYE_ASKS, TOPICS, LANDMARKS} from "./lines.js";
import {pickLine, pickOne, pickByTier, compile, eligible} from "./picker.js";

/** How much likelier a line about the landmark the Find system just found is than a generic line of the topic (a share of the generic ones' weight each). */
export const LANDMARK_WEIGHT = 3;
/** Topics offered next to Trade and Goodbye: two, so a talk has at most four replies (the owner asked for 2 to 4). */
export const TOPICS_SHOWN = 2;
/** The topic that always gets a place in the menu until it was asked: directions are the most useful thing a villager has. */
export const DIRECTIONS = "where";

/**
 * Pure function. The two topics to offer: directions first (until asked), then a random one not yet asked in this talk (when fewer than two are left, all come back), in the table's order.
 *
 * @param {string[]} asked - topics asked in this talk @param {() => number} rand
 * @returns {string[]} TOPICS_SHOWN topic keys
 * @example menuFor([], () => 0) // ["work", "where"]
 * @example menuFor(["where", "work"], () => 0) // ["town", "weather"]
 * @example menuFor(["work", "town", "weather", "rumour"], () => 0) // ["work", "where"] (only directions were left, so every topic comes back)
 */
export function menuFor(asked, rand) {
  let left = TOPICS.filter(t => !asked.includes(t));
  if (left.length < TOPICS_SHOWN) left = [...TOPICS];
  const out = left.includes(DIRECTIONS) ? [DIRECTIONS] : [], rest = left.filter(t => !out.includes(t));
  while (out.length < TOPICS_SHOWN) out.push(...rest.splice(Math.min(rest.length - 1, Math.floor(rand() * rest.length)), 1));
  return TOPICS.filter(t => out.includes(t));
}

/**
 * Pure function. The replies of a talk: the topics, then Trade (only for a person who trades), then Goodbye, each worded one of several ways. `act` says what picking it does.
 *
 * @param {string[]} topics @param {() => number} rand @param {boolean} trader - whether the person has anything to trade
 * @returns {Array<{text: string, act: string}>} `act` is a topic key, "trade" or "bye"
 * @example menuChoices(["work", "where"], () => 0, true).map(c => c.act) // ["work", "where", "trade", "bye"]
 * @example menuChoices(["work", "where"], () => 0, false).map(c => c.act) // ["work", "where", "bye"]
 * @example menuChoices(["work", "where"], () => 0, false)[0].text // "What do you do here?"
 */
export const menuChoices = (topics, rand, trader) => [...topics.map(t => ({text: pickOne(ASKS[t], rand), act: t})), ...(trader ? [{text: pickOne(TRADE_ASKS, rand), act: "trade"}] : []), {text: pickOne(BYE_ASKS, rand), act: "bye"}];

/**
 * Pure function. The one line of a topic for the facts. A landmark the Find system found adds its own lines (heavier than the generic ones).
 *
 * @param {string} topic - a key of TEMPLATES @param {object} facts @param {string[]} said - template ids said before, oldest first @param {() => number} rand
 * @param {object} [find] - the landmark the Find system found for this talk: {kind, where, place}, or nothing
 * @returns {{lines: string[], ids: string[]}} the line to show (always one) and the id to remember as said
 *
 * @example answer("weather", {weather: "rain", weatherWord: "rainy", wet: true}, [], () => 0).lines.length // 1
 * @example answer("where", {}, [], () => 0.99).lines[0] // "Nothing nearby. You would have to go further than I have."
 * @example answer("where", {}, [], () => 0.99, {kind: "vignette:wishing_well", where: "north, about 40 steps", place: "a wishing well"}).lines[0] // "Wishing well, north, about 40 steps. My coin is still waiting."
 */
export function answer(topic, facts, said, rand, find) {
  const f = find ? {...facts, where: find.where, place: find.place} : {...facts, where: undefined, place: undefined};
  const own = find ? compile(topic, (LANDMARKS.find(l => l.kind === find.kind)?.says ?? []).map(t => [t, {where: true}])).map(t => ({...t, weight: t.weight * LANDMARK_WEIGHT})) : [];
  const line = pickLine([...TEMPLATES[topic], ...own], {...f, where: f.where ?? false}, said, rand);
  if (!line) throw new Error(`talk: topic "${topic}" has no line for these facts`);
  return {lines: [line.text], ids: [line.id]};
}

/**
 * Pure function. How a talk opens: one remark, the most relevant one for the facts (a meteor storm, what you did to the town, what the town lacks, bad weather, the hour,
 * what the person is doing, then who the person is). Never a greeting.
 *
 * @param {object} facts @param {string[]} said @param {() => number} rand
 * @returns {{lines: string[], ids: string[]}}
 * @example opening({name: "Pip", meteor: "falling"}, [], () => 0).lines[0] // "Rocks are falling from the sky. Stay clear of the hills."
 * @example opening({name: "Pip", phase: "night"}, [], () => 0).lines[0] // "Dark out. Keep to the lamps."
 * @example opening({name: "Pip"}, [], () => 0).lines[0] // "Ask me about the town, or what is nearby."
 */
export function opening(facts, said, rand) {
  const first = pickByTier(REMARK_TIERS, facts, said, rand);
  if (!first) throw new Error("talk: no opening remark fits (the last tier keeps an unconditional row)");
  return {lines: [first.text], ids: [first.id]};
}

/**
 * Pure function. The landmark kinds to ask the Find system about for this person, best first: the crater when a meteor storm is on or has just been, then the
 * places a villager of this job cares about, then the rest, each group in random order.
 *
 * @param {object} facts @param {() => number} rand
 * @returns {string[]} Places kind ids
 * @example landmarkOrder({meteor: "over"}, () => 0)[0] // "wild:meteor_fall"
 * @example landmarkOrder({job: "fisher"}, () => 0)[0] // "works:harbour"
 */
export function landmarkOrder(facts, rand) {
  const shuffle = list => list.map(x => [rand(), x]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
  const crater = facts.meteor ? LANDMARKS.filter(l => l.kind === "wild:meteor_fall") : [];
  const liked = LANDMARKS.filter(l => l.jobs.includes(facts.job) && !crater.includes(l)), rest = LANDMARKS.filter(l => !crater.includes(l) && !liked.includes(l));
  return [...crater, ...shuffle(liked), ...shuffle(rest)].map(l => l.kind);
}

/** Pure function. Whether a topic has any line for the facts (every topic keeps unconditional rows, so this is true; the tests check it). @example topicHasLine("work", {}) // true */
export const topicHasLine = (topic, facts) => eligible(TEMPLATES[topic], facts).length > 0;
