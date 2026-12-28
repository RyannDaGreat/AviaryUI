/**
 * Searching and filtering the card pool in the deck builder.
 */
import {cardText} from '../engine/text.js';

/** The cost filter's last value groups every cost from here up. */
export const COST_TOP = 7;

/**
 * Pure function. The text a search looks in for one card: name, type, subtypes, keywords, rules text.
 *
 * @param {object} def - card definition
 * @returns {string} lower case
 */
export function searchText(def) {
  return [def.name, def.type, def.subtypes.join(' '), def.kw.join(' '), cardText(def).join(' ')].join(' ').toLowerCase();
}

/**
 * Pure function. Whether a card passes the filters. Every given filter must match; an empty one passes.
 *
 * @param {object} def - card definition
 * @param {string} haystack - `searchText(def)`
 * @param {{words: string[], factions: string[], type: string, cost: string, rarity: string}} f - `words`: every word must appear
 * @returns {boolean}
 *
 * @example passes({name: 'Ember Cub', faction: 'E', type: 'creature', cmc: 1, rarity: 'common'}, 'ember cub creature', {words: ['cub'], factions: ['E'], type: '', cost: '', rarity: ''}) // true
 */
export function passes(def, haystack, f) {
  if (f.words.some((w) => !haystack.includes(w))) return false;
  if (f.factions.length && !f.factions.includes(def.faction)) return false;
  if (f.type && def.type !== f.type) return false;
  if (f.rarity && def.rarity !== f.rarity) return false;
  if (f.cost !== '') {
    const want = +f.cost;
    if (want >= COST_TOP ? def.cmc < COST_TOP : def.cmc !== want) return false;
  }
  return true;
}

/**
 * Pure function. Cards sorted for browsing: by cost, then name; springs last.
 *
 * @example [{name: 'B', cmc: 2, type: 'creature'}, {name: 'A', cmc: 2, type: 'creature'}, {name: 'S', cmc: 0, type: 'spring'}].sort(browseOrder).map(c => c.name) // ['A', 'B', 'S']
 */
export function browseOrder(a, b) {
  return (a.type === 'spring') - (b.type === 'spring') || a.cmc - b.cmc || a.name.localeCompare(b.name);
}

/**
 * Pure function. Parses the search box into lower-case words.
 *
 * @example searchWords('  Ember  Cub ') // ['ember', 'cub']
 */
export function searchWords(query) {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}
