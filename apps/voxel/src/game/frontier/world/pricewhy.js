/**
 * Why a good costs what it costs in a town, from the numbers the sim's snapshot holds. The sim sets a price as
 * `usual price x shelf factor x town level`, where the shelf factor is 0.25 + 0.75 * 1.25 / (stock / wanted + 0.25) (v7 sim.js priceFactor: an empty shelf is 4 times the usual price, a shelf at what the town wants is 1, a full one is cheaper).
 * The snapshot carries the price, the stock, what the town wants in store (`want`) and the town level, so the usual price is what is left. When the snapshot has no `want` or `level` (older sims) there is no reason to give.
 * Wording is invented, not approved by owner.
 */

/**
 * Pure function. The shelf factor of the sim's price rule.
 * @param {number} fill - stock divided by what the town wants (0 empty, 1 as wanted)
 * @returns {number}
 * @example shelfFactor(1) // 1
 * @example shelfFactor(0) // 4
 */
export const shelfFactor = fill => 0.25 + 0.75 * 1.25 / (fill + 0.25);

/**
 * Pure function. The parts of a price: usual price, shelf factor, town level.
 *
 * @param {{price: number, stock: number, want: number|undefined, level: number|undefined}} row - one good of a town (snapshot numbers)
 * @returns {{usual: number, shelf: number, level: number, fill: number}|null} null when the snapshot has no want or level
 * @example priceParts({price: 6.52, stock: 4, want: 4, level: 1.087}) // {usual: 6, shelf: 1, level: 1.087, fill: 1}  (usual rounded to 2 places)
 * @example priceParts({price: 3, stock: 1}) // null
 */
export function priceParts({price, stock, want, level}) {
  if (!(want > 0) || !(level > 0)) return null;
  const fill = stock / want, shelf = shelfFactor(fill);
  return {usual: +(price / (shelf * level)).toFixed(2), shelf: +shelf.toFixed(2), level: +level.toFixed(2), fill: +fill.toFixed(2)};
}

/**
 * Pure function. One plain sentence of why a price is what it is.
 *
 * @param {string} good @param {{price: number, stock: number, want: number|undefined, level: number|undefined}} row
 * @returns {string|null}
 * @example priceWhy("bread", {price: 6.52, stock: 4, want: 4, level: 1.087}) // "Usual price 6. The shelf holds 4 of the 4 the town wants (x1). A rich town charges more (x1.09)."
 * @example priceWhy("fish", {price: 12, stock: 0, want: 10, level: 1}) // "Usual price 3. The shelf holds 0 of the 10 the town wants (x4). A town of middling wealth (x1)."
 */
export function priceWhy(good, row) {
  const p = priceParts(row);
  if (!p) return null;
  const wealth = p.level > 1.05 ? `A rich town charges more (x${p.level})` : p.level < 0.95 ? `A poor town charges less (x${p.level})` : `A town of middling wealth (x${p.level})`;
  return `Usual price ${+p.usual.toFixed(1)}. The shelf holds ${Math.round(row.stock)} of the ${Math.round(row.want)} the town wants (x${p.shelf}). ${wealth}.`;
}
