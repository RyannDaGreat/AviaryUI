/**
 * The books the scribes write. Each is short, plain and the same every time for the same scribe and number: a title and three paragraphs
 * made from small word lists (a gnome, a trouble, a place, an ending). They open in the note reader (ui/Note.svelte).
 */
import {hash3, seedToInt} from "../noise.js";

/** Salt of the book hash (unused elsewhere). */
const BOOK_SALT = 6161;

const HEROES = ["a gnome called Tuck", "a goat with opinions", "a baker who lost her hat", "two cousins and one boat", "a very small lamplighter", "a hen that would not stay home", "a miller who counted stars", "an old penguin with a new bridge"];
const TROUBLES = ["lost the way home", "could not find the right key", "forgot what the bell was for", "got stuck in the reeds", "was told the river ran uphill", "found a door that was not there yesterday", "lent the only ladder to the wrong neighbour", "heard a song and could not find who sang it"];
const PLACES = ["the green by the well", "the long road to the next town", "the mill pond", "the hill with the one crooked tree", "the market on a wet morning", "the loft above the bakery", "the lamp path at dusk", "the cave behind the waterfall"];
const HELPERS = ["a sleepy heron", "the lamplighter", "a neighbour with a cart", "the miller", "a stranger with a map", "three geese", "the baker", "a child with a lantern"];
const ENDINGS = ["Nobody remembers who was right. Everybody remembers the soup.", "They got home late and told it differently every time.", "The key was in the other coat. It usually is.", "The ladder came back on Thursday, with a pie.", "It rained, and nobody minded.", "They wrote it down, so the next gnome would know."];
const TITLES = ["The Hat That Rolled Downhill", "A Short Book About Bridges", "What the Heron Said", "Soup for the Long Road", "The Crooked Tree", "Notes on Rain", "Nine Lamps, One Night", "The Ladder Went Missing"];

/**
 * Pure function. A book: {title, text} (paragraphs split by a blank line). Same scribe and number, same book.
 *
 * @param {string} scribe - the scribe's name ("Pell Thimblewick")
 * @param {number} n - which book this scribe has written (0, 1, 2 ...)
 * @returns {{title: string, text: string, author: string}}
 *
 * @example bookOf("Pell Thimblewick", 0).title === bookOf("Pell Thimblewick", 0).title // true
 * @example bookOf("Pell Thimblewick", 0).text.split("\n\n").length // 3
 * @example bookOf("Pell Thimblewick", 0).author // "Pell Thimblewick"
 */
export function bookOf(scribe, n) {
  const h = hash3(seedToInt(scribe), n, BOOK_SALT, 0), pick = (list, shift) => list[(h >>> shift) % list.length];
  const hero = pick(HEROES, 0), trouble = pick(TROUBLES, 3), place = pick(PLACES, 6), helper = pick(HELPERS, 9), end = pick(ENDINGS, 12);
  const text = [
    `This is the story of ${hero}, who one morning ${trouble}.`,
    `It happened at ${place}. There was no one to ask except ${helper}, and ${helper} had a long answer that began with the weather.`,
    end,
  ].join("\n\n");
  return {title: pick(TITLES, 15), text, author: scribe};
}
