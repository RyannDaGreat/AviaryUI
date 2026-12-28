/**
 * The pages of a book. A page is {title, lines}: a heading and a few short paragraphs. Recipe books are written from the real recipe table
 * every time (`recipePages`), so a recipe that changes changes the book. Tip and lore books are the entries of entries.js. All pure: the
 * recipe table and the item names are passed in, so a node test can run on a small table.
 */
import {BENCH_BANDS} from "./catalog.js";
import {ENTRIES} from "./entries.js";
import {spellById} from "../magic/spells.js";
import {MASTERY_CASTS} from "../magic/tuning.js";

/** Recipes on one page of a recipe book. A page is a sheet of about this many two-line paragraphs. */
export const RECIPES_PER_PAGE = 6;
/** What each station is called in a book. A station that is not here is written with its own key. */
const STATION_NAMES = {hand: "by hand", bench: "workbench", kiln: "kiln", forge: "forge", cauldron: "cauldron", grind: "grindstone", saw: "sawmill", loom: "loom", tinker: "tinker's table", fletch: "fletching bench", maps: "map table", compost: "compost heap", gunsmith: "gunsmith bench"};
/** What a recipe tag (`#plank`) is called. These are the tags items.js `matchesTag` knows. */
const TAG_NAMES = {plank: "any Planks", log: "any Log", fluff: "any Fluff", flower: "any Flower", stone: "any Stone"};

/**
 * Pure function. The workbench band of a result name: 0 for A to D (and anything that sorts before E), 1 for E to K, 2 for L to R, 3 for S on.
 *
 * @param {string} name
 * @returns {number} index into BENCH_BANDS
 *
 * @example bandOf("Torch") // 3
 * @example bandOf("Bookshelf") // 0
 * @example bandOf("Lantern") // 2
 * @example bandOf("2 Slab") // 0
 */
export function bandOf(name) {
  const c = name.trim().charAt(0).toUpperCase();
  let band = 0;
  BENCH_BANDS.forEach((from, i) => { if (c >= from) band = i; });
  return band;
}

/**
 * Pure function. One recipe as a line: what it makes and what it costs.
 *
 * @param {{out: string, n: number, in: Array<[string, number]>, station: string}} r
 * @param {(key: string) => string} nameOf - item key to its name
 * @returns {string}
 *
 * @example recipeLine({out: "torch", n: 4, in: [["stick", 1], ["coal", 1]], station: "hand"}, k => k) // "torch x4: stick, coal"
 * @example recipeLine({out: "stick", n: 4, in: [["#plank", 2]], station: "hand"}, k => k) // "stick x4: any Planks x2"
 */
export function recipeLine(r, nameOf) {
  const part = ([key, n]) => `${key.startsWith("#") ? TAG_NAMES[key.slice(1)] ?? key.slice(1) : nameOf(key)}${n > 1 ? ` x${n}` : ""}`;
  return `${nameOf(r.out)}${r.n > 1 ? ` x${r.n}` : ""}: ${r.in.map(part).join(", ")}`;
}

/**
 * Pure function. The pages of a recipe book: the recipes of its stations (and its workbench band), sorted by what they make, six to a
 * page. A book of several stations says where each recipe is made.
 *
 * @param {{title: string, stations: string[], band?: number}} tome
 * @param {object[]} recipes - the recipe table of items.js
 * @param {(key: string) => string} nameOf
 * @returns {{title: string, lines: string[]}[]}
 *
 * @example recipePages({title: "T", stations: ["hand"]}, [{out: "stick", n: 4, in: [["#plank", 2]], station: "hand"}], k => k)[0].lines // ["stick x4: any Planks x2"]
 * @example recipePages({title: "T", stations: ["kiln", "forge"]}, [{out: "glass", n: 1, in: [["sand", 2]], station: "kiln"}], k => k)[0].lines // ["glass: sand x2 (kiln)"]
 */
export function recipePages(tome, recipes, nameOf) {
  const mine = recipes.filter(r => tome.stations.includes(r.station) && (tome.band === undefined || bandOf(nameOf(r.out)) === tome.band));
  const rows = mine.map(r => ({sort: nameOf(r.out).toLowerCase(), line: recipeLine(r, nameOf) + (tome.stations.length > 1 ? ` (${STATION_NAMES[r.station] ?? r.station})` : "")}));
  rows.sort((a, b) => a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0);
  const pages = [];
  for (let i = 0; i < rows.length; i += RECIPES_PER_PAGE) pages.push({title: tome.title, lines: rows.slice(i, i + RECIPES_PER_PAGE).map(r => r.line)});
  return pages;
}

/**
 * Pure function. The pages of a tip or lore book: one page for each entry of its topic.
 *
 * @param {{topic: string}} tome
 * @param {{topic: string, title: string, text: string}[]} [entries]
 * @returns {{title: string, lines: string[]}[]}
 *
 * @example entryPages({topic: "a"}, [{topic: "a", title: "Dig", text: "Hold it."}, {topic: "b", title: "x", text: "y"}]) // [{title: "Dig", lines: ["Hold it."]}]
 */
export const entryPages = (tome, entries = ENTRIES) => entries.filter(e => e.topic === tome.topic).map(e => ({title: e.title, lines: [e.text]}));

/**
 * Pure function. The pages of a spellbook: a first page on casting, then one page for each spell it teaches (what it does, the Mana, the wait, the reach, and how
 * practice improves it). The last page is where the reader's Learn button stands.
 *
 * @param {{title: string, spells: string[]}} tome
 * @returns {{title: string, lines: string[]}[]}
 *
 * @example spellPages({title: "T", spells: ["firebolt"]}).map(p => p.title) // ["Casting", "Firebolt"]
 * @example spellPages({title: "T", spells: ["firebolt"]})[1].lines[1] // "Mana 5. Wait 0.6 s. Reach 16 blocks."
 */
export const spellPages = tome => [
  {title: "Casting", lines: ["Hold a wand or a staff and press the right button to cast the spell in its slot.", "R picks the next spell. Casting costs Mana, which comes back when you rest. Read to the last page and press Learn."]},
  ...tome.spells.map(id => {
    const s = spellById(id);
    return {title: s.name, lines: [s.desc, `Mana ${s.cost}. Wait ${s.cd} s. ${s.reach ? `Reach ${s.reach} blocks.` : "Works on you."}`, `Cast it ${MASTERY_CASTS[0]} times and it reaches further, ${MASTERY_CASTS[1]} times and it costs less, ${MASTERY_CASTS[2]} times and it costs less still and does more.`]};
  }),
];

/**
 * Pure function. The pages of any book.
 *
 * @param {object} tome - a catalog entry
 * @param {object[]} recipes
 * @param {(key: string) => string} nameOf
 * @returns {{title: string, lines: string[]}[]}
 */
export const pagesOf = (tome, recipes, nameOf) => tome.stations ? recipePages(tome, recipes, nameOf) : tome.spells ? spellPages(tome) : entryPages(tome);
