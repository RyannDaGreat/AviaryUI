/**
 * Brushing: what a buried fossil of the Fossil Gallery gives up (blocks `fo_buried` and `fo_buried_shell`). Only the Dig Brush lifts one whole (interact.js breakTime: `toolOnly`);
 * a pick or a hand breaks the fossil and gets nothing. The block's `dropTable` is read by game.js dropBlock through `pickDrop`.
 * Rows are [item key, least, most, weight], like loot.js.
 */

/** The tables, by block key. A bone dig is mostly bone and coin; a shell dig is shells, with the odd bone and a piece of amber. */
export const DIG_TABLES = {
  fo_buried: [["fossil_bone", 1, 2, 55], ["gnome_coin", 2, 5, 4], ["snail_shell", 1, 1, 8], ["giant_tooth", 1, 1, 8], ["fossil_skull", 1, 1, 5], ["ammonite_shell", 1, 1, 5], ["fo_amber_beetle", 1, 1, 2]],
  fo_buried_shell: [["ammonite_shell", 1, 2, 45], ["snail_shell", 1, 2, 20], ["fossil_bone", 1, 1, 10], ["gnome_coin", 2, 4, 10], ["fo_amber_fern", 1, 1, 5], ["giant_tooth", 1, 1, 4]],
};

/**
 * Pure function. One row of a table and a count, from two rolls in [0, 1).
 *
 * @param {[string, number, number, number][]} table - rows [key, least, most, weight] @param {number} roll - picks the row @param {number} countRoll - picks the count between least and most
 * @returns {{key: string, n: number}}
 * @example pickDrop([["fossil_bone", 1, 2, 3], ["gnome_coin", 2, 5, 1]], 0.1, 0.9) // {key: "fossil_bone", n: 2}
 * @example pickDrop([["fossil_bone", 1, 2, 3], ["gnome_coin", 2, 5, 1]], 0.9, 0) // {key: "gnome_coin", n: 2}
 * @example pickDrop([["ammonite_shell", 1, 1, 1]], 0.5, 0.5) // {key: "ammonite_shell", n: 1}
 */
export function pickDrop(table, roll, countRoll) {
  let t = roll * table.reduce((s, row) => s + row[3], 0);
  for (const [key, least, most, weight] of table) {
    t -= weight;
    if (t < 0) return {key, n: least + Math.floor(countRoll * (most - least + 1))};
  }
  const [key, least, most] = table[table.length - 1];
  return {key, n: least + Math.floor(countRoll * (most - least + 1))};
}
