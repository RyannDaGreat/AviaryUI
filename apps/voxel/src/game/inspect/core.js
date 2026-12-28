/**
 * The pure part of inspect: which narration lines hold right now, and which one to say. No game state here, so it is easy to test
 * (`node agents/.scratchpad/voxel2/vignettes/doctest.mjs inspect/core.js`).
 *
 * A narration is a list of lines. A line is a string, or `{text, when}` where `when` says when the line may be used:
 *   time: "dawn" | "day" | "dusk" | "night" (or a list of them)   weather: "clear" | "rain" | "snow" | ... (or a list)
 *   biome: biome key (or a list)   seen: id of a kind of place you have been near (e.g. "vignette:swing_cliff")
 *   needs: a flag you must have   not: a flag you must not have
 */

/** Time of day (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight) where dawn ends, dusk starts and ends, and night ends. */
const DAWN_END = 0.08, DUSK_START = 0.43, NIGHT_START = 0.58, NIGHT_END = 0.95;

/**
 * Pure function. The part of the day a time of day falls in.
 *
 * @param {number} t - time of day, 0..1
 * @returns {"dawn"|"day"|"dusk"|"night"}
 *
 * @example dayPart(0.25) // "day"
 * @example dayPart(0.5) // "dusk"
 * @example dayPart(0.75) // "night"
 * @example dayPart(0.02) // "dawn"
 */
export function dayPart(t) {
  const x = ((t % 1) + 1) % 1;
  if (x < DAWN_END || x >= NIGHT_END) return "dawn";
  if (x < DUSK_START) return "day";
  if (x < NIGHT_START) return "dusk";
  return "night";
}

/** The endings that only say which way a block faces, how high it sits or how full it is. */
const VARIANT_SUFFIX = /_slab_top$|_slab$|_stair_top$|_stair$|_vslab$|_stair_[nesw]$|_open_[nesw]$|_[nesw]$|_[1-8]$|_[xz]$/;

/**
 * Pure function. The block key without its variant suffix: slabs, stairs, facings, rotation numbers and water or snow levels all say the
 * same thing about the block, so they share one narration.
 *
 * @param {string} key
 * @returns {string}
 *
 * @example baseKey("oak_planks_stair_e") // "oak_planks"
 * @example baseKey("sofa_blue@2") // "sofa_blue"
 * @example baseKey("door_open_n") // "door"
 * @example baseKey("water_5") // "water"
 * @example baseKey("fern") // "fern"
 * @example baseKey("door_oak:0.1.0:3:1") // "door_oak"
 * @example baseKey("stone_brick_stair_n~wet") // "stone_brick"
 * @example baseKey("stone_vslab") // "stone"
 */
export function baseKey(key) {
  let base = key.replace(/[:~].*$/, "").replace(/@\d$/, "");
  for (;;) {  // suffixes can stack: "stair_top_n"
    const next = base.replace(VARIANT_SUFFIX, "");
    if (next === base) return base;
    base = next;
  }
}

/** Pure function. A value or a list of values, as a list. @example listOf("a") // ["a"] */
export const listOf = v => Array.isArray(v) ? v : [v];

/**
 * Pure function. Whether the `when` of a line holds in a context.
 *
 * @param {object|undefined} when - see the top of this file
 * @param {{time: string, weather: string, biome: string, seen: Set<string>, flags: Set<string>}} ctx
 * @returns {boolean}
 *
 * @example holds({time: "night"}, {time: "night"}) // true
 * @example holds({time: ["dusk", "night"]}, {time: "day"}) // false
 * @example holds({weather: "rain"}, {weather: "clear"}) // false
 * @example holds({seen: "vignette:swing_cliff"}, {seen: new Set(["vignette:swing_cliff"])}) // true
 * @example holds(undefined, {}) // true
 */
export function holds(when, ctx) {
  if (!when) return true;
  const {time, weather, biome, seen, needs, not} = when;
  if (time !== undefined && !listOf(time).includes(ctx.time)) return false;
  if (weather !== undefined && !listOf(weather).includes(ctx.weather)) return false;
  if (biome !== undefined && !listOf(biome).includes(ctx.biome)) return false;
  if (seen !== undefined && !listOf(seen).every(s => ctx.seen?.has(s))) return false;
  if (needs !== undefined && !listOf(needs).every(f => ctx.flags?.has(f))) return false;
  if (not !== undefined && listOf(not).some(f => ctx.flags?.has(f))) return false;
  return true;
}

/**
 * Pure function. A small whole-number hash of a place, the same every time, so a block says the same first line to everyone.
 *
 * @param {...number} parts
 * @returns {number} 0 or more
 *
 * @example hashOf(1, 2, 3) === hashOf(1, 2, 3) // true
 * @example hashOf(1, 2, 3) === hashOf(3, 2, 1) // false
 */
export function hashOf(...parts) {
  let h = 2166136261;
  for (const p of parts) h = Math.imul(h ^ (Math.round(p) | 0), 16777619) >>> 0;
  return h;
}

/**
 * Pure function. The line to say. Lines whose `when` does not hold are left out. A narration with `chain` is read in order, one line for
 * each look (and starts again after the last); the others start at a line picked by the place and move on by one for each look.
 *
 * @param {{lines: (string|{text: string, when?: object})[], chain?: boolean}} entry
 * @param {object} ctx - see `holds`
 * @param {number} count - how many times this thing has been looked at before
 * @param {number} seed - from `hashOf` of the place
 * @returns {string|null} null when no line holds
 *
 * @example pick({lines: ["one", "two", "three"], chain: true}, {}, 0, 7) // "one"
 * @example pick({lines: ["one", "two", "three"], chain: true}, {}, 4, 7) // "two"
 * @example pick({lines: ["a", {text: "b", when: {time: "night"}}]}, {time: "day"}, 0, 0) // "a"
 * @example pick({lines: [{text: "b", when: {time: "night"}}]}, {time: "day"}, 0, 0) // null
 */
export function pick(entry, ctx, count, seed) {
  const usable = entry.lines.map(l => typeof l === "string" ? {text: l} : l).filter(l => holds(l.when, ctx));
  if (!usable.length) return null;
  const index = entry.chain ? count % usable.length : (seed + count) % usable.length;
  return usable[index].text;
}

/**
 * Pure function. Whether a column is inside a placed structure: inside one of its parts when it has parts (their rectangles are tight), else inside its
 * rectangle. A plan's own rectangle can be much bigger than what is built (a path of shrines, a big landmark's square).
 *
 * @param {{rect: number[], parts?: {rect: number[]}[]}} plan - rectangles are [x0, z0, x1, z1]
 * @param {number} x @param {number} z
 * @returns {boolean}
 *
 * @example covers({rect: [0, 0, 100, 100], parts: [{rect: [0, 0, 10, 10]}]}, 50, 50) // false
 * @example covers({rect: [0, 0, 100, 100], parts: [{rect: [0, 0, 10, 10]}]}, 5, 5) // true
 * @example covers({rect: [0, 0, 100, 100]}, 50, 50) // true
 */
export function covers(plan, x, z) {
  const inside = r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
  return plan.parts?.length ? plan.parts.some(p => inside(p.rect)) : inside(plan.rect);
}
