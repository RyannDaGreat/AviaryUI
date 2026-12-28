/**
 * Filtering, searching and sorting of the catalogue. All functions are pure.
 */
import {Fzf} from "fzf";
import {styleCount} from "./catalogue.js";

export const SORTS = [
  {value: "pop", label: "Most used"}, {value: "name", label: "Name A-Z"}, {value: "new", label: "Newest"},
  {value: "styles", label: "Most styles"}, {value: "light", label: "Smallest file"},
];
export const MIN_STYLES = [{value: 0, label: "Any"}, {value: 2, label: "2+"}, {value: 4, label: "4+"}, {value: 8, label: "8+"}, {value: 14, label: "14+"}];
export const EMPTY_FILTERS = {categories: [], script: "", designer: "", minStyles: 0, variableOnly: false, favouritesOnly: false};

/**
 * Pure function. Does a family pass the filters?
 * @param {object} entry - Catalogue entry
 * @param {{categories: string[], script: string, designer: string, minStyles: number, variableOnly: boolean, favouritesOnly: boolean}} filters
 * @param {Set<string>} favourites - Favourite ids
 * @returns {boolean}
 * @example passes({cat: "serif", subsets: ["latin"], designers: ["A"], styles: ["400"], files: {}, id: "x"}, {...EMPTY_FILTERS, categories: ["sans"]}, new Set()) // false
 */
export function passes(entry, filters, favourites) {
  if (filters.categories.length && !filters.categories.includes(entry.cat)) return false;
  if (filters.script && !entry.subsets.includes(filters.script)) return false;
  if (filters.designer && !entry.designers.includes(filters.designer)) return false;
  if (styleCount(entry) < filters.minStyles) return false;
  if (filters.variableOnly && !entry.files.var) return false;
  if (filters.favouritesOnly && !favourites.has(entry.id)) return false;
  return true;
}

/** Pure function. Sorted copy of a list of families.
 * @example sorted([{name: "B", pop: 1}, {name: "A", pop: 2}], "name").map(f => f.name) // ["A", "B"] */
export function sorted(list, mode) {
  const by = {
    pop: (a, b) => a.pop - b.pop,
    name: (a, b) => a.name.localeCompare(b.name),
    new: (a, b) => b.added.localeCompare(a.added),
    styles: (a, b) => styleCount(b) - styleCount(a) || a.pop - b.pop,
    light: (a, b) => a.bytes - b.bytes,
  }[mode];
  return [...list].sort(by);
}

/** Pure function. A fuzzy searcher over family names and designers. Returns `search(query) -> entries best first`. */
export function makeSearch(families) {
  const fzf = new Fzf(families, {selector: entry => `${entry.name} ${entry.designers.join(" ")}`, tiebreakers: [(a, b) => a.item.pop - b.item.pop]});
  return query => fzf.find(query).map(result => result.item);
}

/** Pure function. Counts of each value of a key over a list: Map value -> count. */
export function countBy(list, keys) {
  const counts = new Map();
  for (const item of list) for (const key of keys(item)) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}
