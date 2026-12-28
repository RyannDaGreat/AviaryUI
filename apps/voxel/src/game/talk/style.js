/**
 * The style target of everything an NPC says (owner: "Keep conversations with NPC's short and meaningful and not meandering"). These numbers are a target for the
 * WRITTEN content, checked by tests/talkshort.mjs. They are not limits of the engine: nothing here cuts a line at run time; a long line is rewritten in the table.
 *
 * The rule for every line: it says ONE thing that matters (a fact about the place or the person, a hint, a reaction to what the player did or to the world right now,
 * a trade offer), in plain words, with a concrete detail rather than a general statement. No greeting that carries nothing, no chain of lines, no line twice in a row.
 */

/** Words in one line of ordinary speech. About what fits a speech bubble read in one glance (a short sentence, or two very short ones). */
export const LINE_WORDS = 12;
/** Words in one line of a story note or a quest (a myth, a tale, a gift scene). A story line has to earn the extra length; the test lists who may use it and why. */
export const STORY_WORDS = 20;
/** Lines a person says before the player can do the useful thing (trade, take a hint, get directions). One for a villager; two for a story person's first meeting. */
export const LINES_BEFORE_ACTION = 2;
/** Slots of the villager templates stand for this many words when a template is measured (`{where}` is "north-east, about 120 steps"; `{place}` is a landmark name of at most 4 words). Other slots are one word. */
export const SLOT_WORDS = {where: 5, place: 4, doing: 4, Doing: 4, neighbourWork: 3, sells: 3, stock: 2, shop: 2, shopName: 2, lastAbout: 3, region: 2, workplace: 2, lowGood: 2, plentyGood: 2};

/** A dialogue place pointer `{loc:stone_circle}` (vignettes/runtime.js) is filled with a direction such as "to the north-east, about 120 steps from here": this many words. */
export const LOC_WORDS = 8;

/**
 * Pure function. How many words a line has when spoken: slots count as their usual length, and of `{a|b}` alternates the longest counts.
 *
 * @param {string} text
 * @returns {number}
 * @example wordCount("Rain again. Mind the mud.") // 5
 * @example wordCount("The quarry is {where}.") // 8 (a slot "where" is 5 words)
 * @example wordCount("{Good|Fine and dry} day.") // 5 (the longest alternate)
 * @example wordCount("Swing {loc:swing_cliff}.") // 9 (a place pointer is 8 words)
 */
export function wordCount(text) {
  const plain = text
    .replace(/\{([^{}|]*\|[^{}]*)\}/g, (_, g) => g.split("|").sort((a, b) => b.length - a.length)[0])
    .replace(/\{loc:[a-z_]+\}/g, ` ${Array(LOC_WORDS).fill("w").join(" ")} `)
    .replace(/\{(\w+)\}/g, (_, key) => ` ${Array(SLOT_WORDS[key] ?? 1).fill("w").join(" ")} `);
  return plain.split(/\s+/).filter(t => /[\p{L}\p{N}]/u.test(t)).length; // a lone dash or full stop is not a word
}
