/**
 * Fuzzy search over summon entries, for `/summon` (a typo still finds the thing) and the search box of the Spawn tab.
 */

/** Rank of a match, best first (lower is better). */
const RANK = {exact: 0, prefix: 1, word: 2, substring: 3, letters: 4, typo: 5};
/** A typo match allows one wrong, missing or extra letter per this many letters of the word (a 3-letter word allows none, an 8-letter word two). */
const LETTERS_PER_TYPO = 4;

/** Pure function. Lower case with spaces and dashes as underscores. @example norm("Iron Pickaxe") // "iron_pickaxe" */
export const norm = text => text.trim().toLowerCase().replace(/[\s-]+/g, "_");

/**
 * Pure function. Whether the letters of `needle` appear in `hay` in order (not next to each other).
 *
 * @example isSubsequence("zmb", "zombie") // true
 * @example isSubsequence("bmz", "zombie") // false
 */
export function isSubsequence(needle, hay) {
  let at = 0;
  for (const ch of hay) if (ch === needle[at] && ++at === needle.length) return true;
  return needle.length === 0;
}

/**
 * Pure function. Edit distance (insert, delete or change one letter, or swap two neighbours) between two words, at most `limit` (gives limit + 1 for anything farther).
 *
 * @example editDistance("zombi", "zombie", 2) // 1
 * @example editDistance("tnak", "tank", 2) // 1  (two letters swapped)
 * @example editDistance("cow", "elephant", 2) // 3
 */
export function editDistance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let older = null, prev = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (older && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    older = prev; prev = row;
  }
  return Math.min(prev[b.length], limit + 1);
}

/**
 * Pure function. How well a query matches one entry: a rank from RANK, or null when it does not match at all. The query is compared with the id and with the display name.
 *
 * @param {string} query - already `norm`ed
 * @param {{id: string, name: string}} entry
 * @returns {number|null}
 *
 * @example rankOf("tank", {id: "tank", name: "Tank"}) // 0
 * @example rankOf("zom", {id: "zombie", name: "Zombie"}) // 1
 * @example rankOf("tnak", {id: "tank", name: "Tank"}) // 5
 */
export function rankOf(query, entry) {
  const names = [entry.id, norm(entry.name)];
  if (names.some(n => n === query)) return RANK.exact;
  if (names.some(n => n.startsWith(query))) return RANK.prefix;
  if (names.some(n => n.split("_").some(w => w.startsWith(query)))) return RANK.word;
  if (names.some(n => n.includes(query))) return RANK.substring;
  if (query.length >= 3 && names.some(n => isSubsequence(query, n))) return RANK.letters;
  const allowed = Math.floor(query.length / LETTERS_PER_TYPO);
  if (allowed > 0 && names.some(n => editDistance(query, n, allowed) <= allowed)) return RANK.typo;
  return null;
}

/**
 * Pure function. The entries that match a query, best match first (ties keep list order).
 *
 * @param {{id: string, name: string}[]} entries
 * @param {string} query - what the player typed; empty matches everything
 * @returns {object[]}
 *
 * @example findEntries([{id: "zombie", name: "Zombie"}, {id: "tank", name: "Tank"}], "zom").map(e => e.id) // ["zombie"]
 * @example findEntries([{id: "tank", name: "Tank"}, {id: "tank_beast", name: "Tank Beast"}], "tank").map(e => e.id) // ["tank", "tank_beast"]
 */
export function findEntries(entries, query) {
  const q = norm(query);
  if (!q) return [...entries];
  return entries.map((e, i) => ({e, i, r: rankOf(q, e)})).filter(x => x.r !== null).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.e);
}
