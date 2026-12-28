/** Small pure helpers shared by the engine and the AI. */

/**
 * Pure function. One step of the mulberry32 generator.
 * @param {number} seed Any 32-bit integer.
 * @returns {{value: number, seed: number}} value in [0, 1); the next seed.
 * @example nextRandom(1).value // 0.627...
 */
export function nextRandom(seed) {
  const next = (seed + 0x6D2B79F5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return {value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, seed: next};
}

/**
 * Pure function. Whether some subset of `levels` has a size in [min, max] and a sum equal to `target`
 * (or at least `target` when `atLeast`).
 * @param {number[]} levels
 * @param {number} target
 * @param {{min?: number, max?: number, atLeast?: boolean}} [options]
 * @returns {boolean}
 * @example canSum([4, 3, 1], 7) // true  (4 + 3)
 * @example canSum([4, 3, 1], 6) // false
 * @example canSum([4, 3, 1], 6, {atLeast: true}) // true (4 + 3 = 7)
 * @example canSum([4, 4], 8, {max: 1}) // false
 */
export function canSum(levels, target, {min = 1, max = Infinity, atLeast = false} = {}) {
  const go = (index, count, sum) => {
    if (count >= min && (atLeast ? sum >= target : sum === target) && count <= max) return true;
    if (index >= levels.length || count >= max) return false;
    if (!atLeast && sum > target) return false;
    return go(index + 1, count + 1, sum + levels[index]) || go(index + 1, count, sum);
  };
  return go(0, 0, 0);
}

/**
 * Pure function. All subsets of `items` with size in [min, max], capped at `cap` results (so a huge pool cannot explode).
 * @param {any[]} items
 * @param {number} min
 * @param {number} max
 * @param {number} [cap]
 * @returns {any[][]}
 * @example subsets([1, 2, 3], 2, 2) // [[1,2],[1,3],[2,3]]
 * @example subsets([1, 2], 0, 1) // [[],[1],[2]]
 */
export function subsets(items, min, max, cap = 200) {
  const out = [];
  const go = (start, chosen) => {
    if (out.length >= cap) return;
    if (chosen.length >= min) out.push([...chosen]);
    if (chosen.length >= max) return;
    for (let i = start; i < items.length; i++) { chosen.push(items[i]); go(i + 1, chosen); chosen.pop(); }
  };
  go(0, []);
  return out;
}

/**
 * Pure function. Finds an assignment of distinct pool items to slot predicates (backtracking).
 * @param {Array<(item: any) => boolean>} slots
 * @param {any[]} pool
 * @returns {any[]|null} one item per slot, or null.
 * @example assign([n => n > 5, n => n % 2 === 0], [6, 7, 2]) // [6, 2]
 * @example assign([n => n > 5, n => n > 5], [6]) // null
 */
export function assign(slots, pool, used = []) {
  if (!slots.length) return [];
  const [first, ...rest] = slots;
  for (const item of pool) {
    if (used.includes(item) || !first(item)) continue;
    const tail = assign(rest, pool, [...used, item]);
    if (tail) return [item, ...tail];
  }
  return null;
}

/** Pure function. The other player. @example other(0) // 1 */
export const other = p => 1 - p;

/**
 * Pure function. Fixes the verb after "You" in a log line ("You moves" becomes "You move"): the first word after the name
 * that ends in a single "s" loses it. Lines that do not start with the name stay as they are.
 * @param {string} text
 * @param {string} name the seat name the lines start with
 * @returns {string}
 * @example agree('You moves to the end phase.', 'You') // 'You move to the end phase.'
 * @example agree('You Normal Summons Flarepup.', 'You') // 'You Normal Summon Flarepup.'
 * @example agree('Cinderkin AI draws 1.', 'You') // 'Cinderkin AI draws 1.'
 */
export function agree(text, name) {
  if (!text.startsWith(`${name} `)) return text;
  const words = text.slice(name.length + 1).split(' ');
  const verb = words.findIndex(w => /[^s]s$/.test(w));
  if (verb < 0 || verb > 1) return text;
  words[verb] = words[verb].slice(0, -1);
  return `${name} ${words.join(' ')}`;
}
