// Frontier v3 (copied from v2, then changed; report section 20) names (copied from v1 so v1 can be deleted alone): town names from a prefix and a terrain suffix, people from given-name and family-name lists. All invented, not approved by owner.
import {mix} from "./rng.js";

const TOWN_PREFIX = ["Ash", "Brack", "Cold", "Dun", "Elder", "Fen", "Glen", "Hart", "Iron", "Kings", "Lark", "Mill", "North", "Oak", "Pike",
  "Red", "Salt", "Thorn", "Wil", "Ember", "Stone", "Wolf", "Black", "Swan", "Copper", "Hollow", "Bright", "Moss"];
const TOWN_SUFFIX = {plains: ["field", "ford", "wick", "ton"], forest: ["wood", "holt", "hurst", "glade"], hills: ["hold", "crag", "deep", "fell"],
  coast: ["haven", "port", "mouth", "strand"], desert: ["ash", "well", "dune", "rock"], snow: ["march", "frost", "peak", "rime"]};
const GIVEN = {f: ["Mara", "Lina", "Ada", "Edda", "Ivy", "Rosa", "Nell", "Tilde", "Greta", "Hana", "Wren", "Elsa", "Mira", "Ottilie", "Bea", "Clara",
  "Ida", "Lotte", "Runa", "Sanne", "Vera", "Yara", "Agnes", "Della"],
  m: ["Tomas", "Oren", "Harl", "Bram", "Emil", "Finn", "Gus", "Ivo", "Jory", "Kasper", "Lukas", "Milo", "Nils", "Otto", "Piet", "Rolf",
  "Sven", "Teo", "Ulf", "Viggo", "Wim", "Anton", "Bastian", "Cyril"]};
const FAMILY = ["Fennel", "Brannock", "Ashby", "Carter", "Dale", "Thatcher", "Miller", "Smith", "Cooper", "Fletcher", "Holt", "Marsh", "Reed",
  "Stone", "Tanner", "Weaver", "Wright", "Barrow", "Coll", "Drummond", "Esker", "Fairweather", "Gale", "Hearth", "Kettle", "Lowe", "Moor",
  "Penn", "Quill", "Rook", "Sorrel", "Tull", "Underhill", "Vane", "Wick", "Yarrow"];

/**
 * Pure function. A town name for a biome, unique among `taken` (re-rolls on clash; the key `n` makes each re-roll differ).
 *
 * @param {number} seed - world seed hash
 * @param {number} key - town id
 * @param {string} biome
 * @param {Set<string>} taken - names already used in this world
 * @returns {string}
 *
 * @example townName(1, 0, "hills", new Set())  // e.g. "Ironhold"
 */
export function townName(seed, key, biome, taken) {
  const suffixes = TOWN_SUFFIX[biome];
  for (let n = 0; ; n++) {
    const h = mix(seed, 101, key, n, 0);
    const name = TOWN_PREFIX[h % TOWN_PREFIX.length] + suffixes[(h >>> 8) % suffixes.length];
    if (!taken.has(name)) return name;
  }
}

/**
 * Pure function. A given name for a person of sex "f" or "m".
 *
 * @example givenName(1, 42, "f")  // e.g. "Lina"
 */
export function givenName(seed, id, sex) {
  const list = GIVEN[sex];
  return list[mix(seed, 102, id, 0, 0) % list.length];
}

/**
 * Pure function. A family name for a founding household (children take the father's family name).
 *
 * @example familyName(1, 7)  // e.g. "Fennel"
 */
export function familyName(seed, key) {
  return FAMILY[mix(seed, 103, key, 0, 0) % FAMILY.length];
}
