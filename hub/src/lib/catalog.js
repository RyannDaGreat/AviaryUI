import {matchRuns, searchItems} from '../aviary/javascript/fuzzy-search.js';

const SUITE_PREFIX = 'Penguin ';  // every app's name starts with the suite's; cards show it muted, the rest is the app's own name

/**
 * Pure function. Split an app name into the suite's prefix and the app's own name.
 *
 * @param {string} name - Registry name
 * @returns {{suite: string, own: string}}
 *
 * @example splitName('Penguin Beats')  // {suite: 'Penguin', own: 'Beats'}
 * @example splitName('Penguin Graph 3D')  // {suite: 'Penguin', own: 'Graph 3D'}
 * @example splitName('Solo')  // {suite: '', own: 'Solo'}
 */
export function splitName(name) {
  return name.startsWith(SUITE_PREFIX) ? {suite: SUITE_PREFIX.trim(), own: name.slice(SUITE_PREFIX.length)} : {suite: '', own: name};
}

/**
 * Pure function. The categories in the order they first appear in the registry, each with its app count.
 *
 * @param {{category: string}[]} apps - Registry entries
 * @returns {{name: string, count: number}[]}
 *
 * @example categoriesOf([{category: 'Music'}, {category: 'Office'}, {category: 'Music'}])
 *   // [{name: 'Music', count: 2}, {name: 'Office', count: 1}]
 */
export function categoriesOf(apps) {
  const counts = new Map();
  for (const {category} of apps) counts.set(category, (counts.get(category) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({name, count}));
}

/**
 * Pure function. Cut highlighted text runs (fuzzy-search.js matchRuns) to the characters [start, end) of their text.
 *
 * @param {{text: string, matched: boolean}[]} runs - Runs covering one string
 * @param {number} start - First character
 * @param {number} end - One past the last character
 * @returns {{text: string, matched: boolean}[]}
 *
 * @example sliceRuns([{text: 'Beats ', matched: false}, {text: 'mus', matched: true}, {text: 'ic', matched: false}], 6, 11)
 *   // [{text: 'mus', matched: true}, {text: 'ic', matched: false}]
 */
export function sliceRuns(runs, start, end) {
  const sliced = [];
  let offset = 0;
  for (const run of runs) {
    const from = Math.max(start, offset), to = Math.min(end, offset + run.text.length);
    if (from < to) sliced.push({text: run.text.slice(from - offset, to - offset), matched: run.matched});
    offset += run.text.length;
  }
  return sliced;
}

/**
 * Pure function. The apps in a category that match a search, with highlight runs for each shown field. A blank search
 * keeps registry order; otherwise the best match comes first. Terms are exact (contiguous) and match in any order and
 * in any field: the app's own name, its tagline, its category or its id.
 *
 * @param {{id: string, name: string, tagline: string, category: string}[]} apps - Registry entries
 * @param {string} query - Search text (FZF extended syntax: 'a b' = both, 'a | b' = either, '!a' = not)
 * @param {string|null} category - Only this category, or null for all
 * @returns {{app: object, runs: {name: object[], tagline: object[]}}[]}
 *
 * @example filterApps([{id: 'beats', name: 'Penguin Beats', tagline: 'Music studio', category: 'Music'},
 *                      {id: 'pdf', name: 'Penguin PDF', tagline: 'Read PDFs', category: 'Office'}], 'stud', null)
 *   // [{app: {id: 'beats', …}, runs: {name: [{text: 'Beats', matched: false}],
 *   //   tagline: [{text: 'Music ', matched: false}, {text: 'stud', matched: true}, {text: 'io', matched: false}]}}]
 * @example filterApps(apps, '', 'Office').map(result => result.app.id)  // ['pdf']
 */
export function filterApps(apps, query, category) {
  const items = apps.filter(app => category === null || app.category === category).map(app => {
    const own = splitName(app.name).own;
    return {app, own, label: [own, app.tagline, app.category, app.id].join(' · ')};
  });
  return searchItems(items, query, {exact: true}).map(item => {
    const nameEnd = item.own.length, taglineStart = nameEnd + 3;
    return {app: item.app, runs: {name: sliceRuns(item._searchRuns, 0, nameEnd), tagline: sliceRuns(item._searchRuns, taglineStart, taglineStart + item.app.tagline.length)}};
  });
}

export {matchRuns};
