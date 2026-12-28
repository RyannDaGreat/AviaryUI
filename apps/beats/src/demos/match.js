/**
 * Search in the demo area: one query filters every demo section. Node-safe.
 */

/**
 * Pure function. Whether every word of the query appears somewhere in the fields (case does not matter). An empty query matches everything.
 *
 * @param {string} query
 * @param {(string|null|undefined)[]} fields
 * @returns {boolean}
 * @example matchesQuery("snow  cold", ["Frost Clock", "Snow", "cold, still"]) // true
 * @example matchesQuery("piano", ["Hearthlight", "Title"]) // false
 * @example matchesQuery("  ", ["anything"]) // true
 */
export function matchesQuery(query, fields) {
  const text = fields.filter(Boolean).join(" ").toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(word => text.includes(word));
}
