/**
 * Loot tables of the bookshelves (loot.js), one per place (shelves/place.js): a house, a school, a study and a library. Rows are [item key, min, max, weight];
 * a table is a list of rolls {rows, least, spread, chance} (loot.js). Every first roll always happens and gives at least one stack, so a shelf is never empty by default.
 * Book titles and text are original (tomes/catalog.js, entries.js); a blank book is shelves/items.js.
 */
import {TOMES, tomeById, itemKeyOf} from "../tomes/catalog.js";
import {shelfPlaceAt} from "./place.js";

/** Pure function. Rows for the tomes with these ids, weighted by the tome's own weight. @example tomeRows(["home_hearth"]) // [["tome_home_hearth", 1, 1, 3]] */
const tomeRows = ids => ids.map(id => [itemKeyOf(id), 1, 1, tomeById(id).weight]);

/** Empty books and sheets, to be written in (or sold). */
const BLANK = [["blank_book", 1, 2, 3], ["paper", 2, 6, 1]];
/** The books a shop sells: Almanac, Songbook, Field Guide. */
const SHOP_BOOKS = [["almanac", 1, 1, 3], ["songbook", 1, 1, 2], ["field_guide", 1, 1, 2]];

const HOUSE_READING = [...SHOP_BOOKS, ...tomeRows(["home_hearth", "recipes_hand", "recipes_fire", "tips_basics"])];
const SCHOOL_TEXT = tomeRows(["school_reader", "school_counting", "school_hills", "tips_basics", "lore_ages"]);
const STUDY_LORE = tomeRows(["study_margins", "study_glass", "lore_gnomes", "lore_ages", "lore_deep", "lore_sky", "lore_towns", "recipes_small"]);
const STUDY_PAGES = [["loose_page", 1, 3, 3]];
const LIBRARY_ALL = TOMES.map(t => [itemKeyOf(t.id), 1, 1, t.weight]);

/** Table name of each place of shelf/place.js. */
export const SHELF_TABLE = {house: "shelf_house", school: "shelf_school", study: "shelf_study", library: "shelf_library"};

export const SHELF_TABLES = {
  shelf_house: [{rows: HOUSE_READING, least: 1, spread: 3}, {rows: BLANK, least: 1, spread: 2, chance: 0.7}], // 1 to 5 stacks
  shelf_school: [{rows: SCHOOL_TEXT, least: 2, spread: 3}, {rows: BLANK, least: 2, spread: 2}], // 4 to 8 stacks
  shelf_study: [{rows: STUDY_LORE, least: 3, spread: 3}, {rows: STUDY_PAGES, least: 1, spread: 1, chance: 0.5}, {rows: BLANK, least: 1, spread: 1, chance: 0.5}], // 3 to 7 stacks
  shelf_library: [{rows: LIBRARY_ALL, least: 7, spread: 7}, {rows: SHOP_BOOKS, least: 1, spread: 2}, {rows: BLANK, least: 1, spread: 2, chance: 0.6}], // 8 to 17 stacks
};

/**
 * Query. The loot table of the shelf at a position: by the place it stands in (place.js). game.js `lootTable` asks this for every block whose `loot` is "shelf".
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z @param {string} key - the block key ("bookshelf" or "tome_shelf")
 * @returns {string} a key of SHELF_TABLES
 * @example shelfTableAt(world, 10, 40, 10, "bookshelf") // "shelf_library" in a hall of shelves, "shelf_house" for a lone one
 */
export const shelfTableAt = (world, x, y, z, key) => SHELF_TABLE[shelfPlaceAt(world, x, y, z, key)];
