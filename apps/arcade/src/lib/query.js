// Filtering and sorting the catalogue. All pure.

export const SORTS = [
  {value: "title", label: "Title A-Z"},
  {value: "year-asc", label: "Oldest first"},
  {value: "year-desc", label: "Newest first"},
  {value: "author", label: "Author A-Z"},
  {value: "genre", label: "Genre"},
  {value: "played", label: "Recently played"},
];

/**
 * Pure function. The games that match a text query (every word must appear in title, author, portal, genre, tags or description),
 * a genre, a decade and an optional favourites-only switch.
 *
 * @param {object[]} games - catalogue games (with a lowercase `search` field)
 * @param {{q?: string, genre?: string, decade?: string, favourites?: string[]}} filter - empty or missing fields match everything; `favourites` limits to those ids
 * @returns {object[]}
 *
 * @example filterGames([{search: "gemcraft armor", genre: "Tower defense", decade: "2000s"}], {q: "gem armor"}).length // 1
 * @example filterGames([{search: "a", genre: "Puzzle", decade: "2000s"}], {genre: "Arcade"}).length // 0
 */
export function filterGames(games, {q = "", genre = "", decade = "", favourites = null}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return games.filter(game =>
    words.every(word => game.search.includes(word)) &&
    (!genre || game.genre === genre) &&
    (!decade || game.decade === decade) &&
    (!favourites || favourites.includes(game.id)));
}

/**
 * Pure function. A sorted copy. "played" puts the most recently opened first and never-opened games after, by title.
 *
 * @param {object[]} games
 * @param {string} key - one of SORTS
 * @param {Object<string, {last: number}>} history - play history by game id
 *
 * @example sortGames([{title: "B", year: 2005}, {title: "A", year: 2009}], "year-desc", {}).map(g => g.title) // ["A", "B"]
 * @example sortGames([{id: "a", title: "A"}, {id: "b", title: "B"}], "played", {b: {last: 5}}).map(g => g.id) // ["b", "a"]
 */
export function sortGames(games, key, history) {
  const byTitle = (a, b) => a.title.localeCompare(b.title);
  const compare = {
    title: byTitle,
    "year-asc": (a, b) => a.year - b.year || byTitle(a, b),
    "year-desc": (a, b) => b.year - a.year || byTitle(a, b),
    author: (a, b) => a.authors[0].localeCompare(b.authors[0]) || byTitle(a, b),
    genre: (a, b) => a.genre.localeCompare(b.genre) || byTitle(a, b),
    played: (a, b) => (history[b.id]?.last ?? 0) - (history[a.id]?.last ?? 0) || byTitle(a, b),
  }[key];
  return [...games].sort(compare);
}
