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
 * Pure function. Rank the palette's rows for a search. Disabled rows always go last. A blank search lists the most
 * recently run commands first, then the rest alphabetically (so groups stay together); a search keeps fzf's ranking.
 * @param {object[]} commands registry.palette(context): {id, label, group?, disabled?, ...}.
 * @param {string} query The search text (fzf syntax, see fuzzy-search.js).
 * @param {string[]} recent Ids, most recent first.
 * @returns {object[]} Copies whose `label` is paletteText, with `_searchRuns` for MatchedText.
 * @throws {SyntaxError} Bad ( ) groups in the search (check first with searchSyntaxError).
 * @example paletteSearch([{id: 'b', label: 'Beta'}, {id: 'a', label: 'Alpha'}], '', ['b']).map(row => row.id) // ['b', 'a']
 * @example paletteSearch([{id: 'cut', label: 'Split', disabled: true}, {id: 'play', label: 'Play', group: 'Video'}], 'p', []).map(row => row.label) // ['Video: Play', 'Split']
 */
export function paletteSearch(commands, query, recent) {
  const order = new Map(recent.map((id, index) => [id, index]));
  const blank = !query.trim();
  return searchItems(commands.map(command => ({...command, label: paletteText(command)})), query).sort((a, b) =>
    Number(Boolean(a.disabled)) - Number(Boolean(b.disabled))
    || (blank ? (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) || a.label.localeCompare(b.label) : 0));
}
