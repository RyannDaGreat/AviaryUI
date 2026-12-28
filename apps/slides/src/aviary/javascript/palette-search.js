import {searchItems} from './fuzzy-search.js';

/**
 * Pure function. The text a palette row shows and searches: "Group: Label", or the label alone.
 * @param {{label: string, group?: string}} command
 * @returns {string}
 * @example paletteText({group: 'Video', label: 'Play'}) // 'Video: Play'
 * @example paletteText({label: 'Undo'}) // 'Undo'
 */
export function paletteText(command) {
  return command.group ? `${command.group}: ${command.label}` : command.label;
}

/**
 * Pure function. Whether every word of a search is a plain substring of the row's text (case-insensitive). A blank search
 * matches all rows; a word that is fzf syntax (' ^ $ ! | or a group) never counts as plain.
 * @param {string} text The row's label as shown.
 * @param {string} query The search text.
 * @returns {boolean}
 * @example directMatch('Edit: Delete', 'delete') // true
 * @example directMatch('Add title: Letter rise', 'delete') // false (d, e, l, e, t, e are there, but scattered)
 * @example directMatch('Add effect: Blur', 'effect blur') // true
 */
export function directMatch(text, query) {
  const lower = text.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(word => lower.includes(word));
}

/**
 * Pure function. Rank the palette's rows for a search. Rows that contain every word of the search as written come first
 * ((Penguin Motion) so a disabled "Edit: Delete" is not buried under scattered fuzzy hits); within that, disabled rows go
 * last. A blank search lists the most recently run commands first, then the rest in the order they were registered
 * ((Penguin Motion) the app lists them by importance; the kit sorted them alphabetically); a search keeps fzf's ranking.
 * @param {object[]} commands registry.palette(context): {id, label, group?, disabled?, ...}.
 * @param {string} query The search text (fzf syntax, see fuzzy-search.js).
 * @param {string[]} recent Ids, most recent first.
 * @returns {object[]} Copies whose `label` is paletteText, with `_searchRuns` for MatchedText.
 * @throws {SyntaxError} Bad ( ) groups in the search (check first with searchSyntaxError).
 * @example paletteSearch([{id: 'b', label: 'Beta'}, {id: 'a', label: 'Alpha'}], '', ['b']).map(row => row.id) // ['b', 'a']
 * @example paletteSearch([{id: 'b', label: 'Beta'}, {id: 'a', label: 'Alpha'}], '', []).map(row => row.id) // ['b', 'a'] (registered order)
 * @example paletteSearch([{id: 'cut', label: 'Split', disabled: true}, {id: 'play', label: 'Play', group: 'Video'}], 'p', []).map(row => row.label) // ['Video: Play', 'Split']
 * @example paletteSearch([{id: 'x', label: 'Add title: Letter rise'}, {id: 'del', label: 'Delete', disabled: true}], 'delete', []).map(row => row.id) // ['del', 'x']
 */
export function paletteSearch(commands, query, recent) {
  const order = new Map(recent.map((id, index) => [id, index]));
  const blank = !query.trim();
  return searchItems(commands.map(command => ({...command, label: paletteText(command)})), query).sort((a, b) =>
    Number(!directMatch(a.label, query)) - Number(!directMatch(b.label, query))
    || Number(Boolean(a.disabled)) - Number(Boolean(b.disabled))
    || (blank ? (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) : 0));
}
