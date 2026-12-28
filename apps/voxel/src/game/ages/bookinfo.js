/**
 * Which colours and emblem a linking book wears. Data only (no three.js), so block definitions, the item registry and the rigs share it.
 */
import {ageById} from "./catalog.js";

/** A book of a place the catalog does not list (Undermere's book to the city): brown leather, gold trim. */
const FALLBACK = {cover: "#5a4630", trim: "#e8c870"};

/**
 * Query. The art spec of a book id.
 *
 * @param {string} id - Age id, "home", or a cube world id
 * @param {{cover?: string, trim?: string}} [fallback] - colours for an id that is not in the catalog
 * @returns {{id: string, cover: string, trim: string, look?: object}}
 *
 * @example bookArt("kettle") // {id: "kettle", cover: "#2f8a86", trim: "#d29a46", look: {...}}
 * @example bookArt("nowhere").cover // "#5a4630"
 */
export function bookArt(id, fallback = FALLBACK) {
  const age = ageById(id);
  return {id, cover: age?.cover ?? fallback.cover ?? FALLBACK.cover, trim: age?.trim ?? fallback.trim ?? FALLBACK.trim, look: age?.look};
}
