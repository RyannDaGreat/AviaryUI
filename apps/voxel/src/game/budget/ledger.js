/**
 * The memory ledger: what the page holds, in bytes, by category. Each owner of a large allocation declares a reader for its bytes once (`declare`); `snapshot` calls them all. Nothing is
 * stored here: the ledger cannot drift from the owners, and an owner that is gone (a stopped world) simply reads zero.
 *
 * Categories (CATEGORIES) are the places memory goes, in the order the readout lists them. A reader that throws is an error in the game, not something to hide: it propagates.
 */
import {formatBytes} from "../memory.js";

/** The categories, with the words the Memory readout uses. */
export const CATEGORIES = {
  workers: "workers",
  heap: "page heap",
  arrays: "world arrays",
  gpu: "gpu",
  audio: "audio",
};

export class Ledger {
  constructor() {
    /** @type {{category: string, name: string, read: () => number}[]} */
    this.items = [];
  }

  /**
   * Command. Declares one large allocation: a plain name, the category, and a function that returns its bytes now.
   *
   * @param {keyof typeof CATEGORIES} category
   * @param {string} name - for example "world workers"
   * @param {() => number} read - bytes held at this moment (0 when it does not exist)
   * @throws {Error} on an unknown category or a name declared twice
   */
  declare(category, name, read) {
    if (!(category in CATEGORIES)) throw new Error(`Ledger: unknown category "${category}" for "${name}"`);
    if (this.items.some(i => i.name === name)) throw new Error(`Ledger: "${name}" is declared twice`);
    this.items.push({category, name, read});
  }

  /**
   * Query (calls every reader). The bytes now.
   *
   * @returns {{total: number, byCategory: Record<string, number>, items: {category: string, name: string, bytes: number}[]}}
   */
  snapshot() {
    const items = this.items.map(({category, name, read}) => ({category, name, bytes: read()}));
    return {total: sumOf(items), byCategory: byCategory(items), items};
  }
}

/**
 * Pure function. The sum of the bytes of ledger items.
 *
 * @param {{bytes: number}[]} items
 * @returns {number}
 *
 * @example sumOf([{bytes: 10}, {bytes: 5}]) // 15
 */
export const sumOf = items => items.reduce((n, i) => n + i.bytes, 0);

/**
 * Pure function. Bytes by category, every category present (0 when empty).
 *
 * @param {{category: string, bytes: number}[]} items
 * @returns {Record<string, number>}
 *
 * @example byCategory([{category: "gpu", bytes: 7}, {category: "gpu", bytes: 3}]) // {workers: 0, heap: 0, arrays: 0, gpu: 10, audio: 0}
 */
export function byCategory(items) {
  const out = Object.fromEntries(Object.keys(CATEGORIES).map(c => [c, 0]));
  for (const i of items) out[i.category] += i.bytes;
  return out;
}

/**
 * Pure function. The Memory line of the settings and debug readout: the total against the budget, then each category.
 *
 * @param {{total: number, byCategory: Record<string, number>}} snap
 * @param {number} budget - bytes, Infinity for none
 * @param {string} tierName - what the governor has degraded to ("full" when nothing)
 * @returns {string}
 *
 * @example ledgerLine({total: 900 * 2 ** 20, byCategory: {workers: 520 * 2 ** 20, heap: 110 * 2 ** 20, arrays: 85 * 2 ** 20, gpu: 150 * 2 ** 20, audio: 35 * 2 ** 20}}, 1400 * 2 ** 20, "light")
 * // "Memory 900.0 MiB of 1.37 GiB (light): workers 520.0 MiB, page heap 110.0 MiB, world arrays 85.0 MiB, gpu 150.0 MiB, audio 35.0 MiB"
 * @example ledgerLine({total: 2 ** 30, byCategory: {workers: 2 ** 30, heap: 0, arrays: 0, gpu: 0, audio: 0}}, Infinity, "full")
 * // "Memory 1.00 GiB, no budget (full): workers 1.00 GiB, page heap 0 B, world arrays 0 B, gpu 0 B, audio 0 B"
 */
export function ledgerLine(snap, budget, tierName) {
  const of = Number.isFinite(budget) ? ` of ${formatBytes(budget)}` : ", no budget";
  const parts = Object.entries(CATEGORIES).map(([key, words]) => `${words} ${formatBytes(snap.byCategory[key])}`).join(", ");
  return `Memory ${formatBytes(snap.total)}${of} (${tierName}): ${parts}`;
}
