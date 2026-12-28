/**
 * The inspect registry: narrations for things in the world. Right click an empty hand on a block, a creature or a spot and the game says a
 * short line about it in its own voice. Anyone can add narrations with one call, from any module that `inspect/index.js` imports:
 *
 *   block("fern", ["A fern, still curled like a question."])                      a kind of block (slabs, stairs and facings count as one)
 *   block(/^sofa_/, ["It is firm in a way you did not ask for."])                 every block whose name matches
 *   plan("landmark:canyon", ["The walls are older than the river that cut them."])  anything inside a placed structure ("kind" or "kind:type")
 *   mob("sheep", ["It looks back at you, chewing."])                              a kind of creature
 *   where("sky_island", (target, game) => target.y > 90, ["The ground is a long way down."])   any test you like
 *   prop("ember_tower", ["A tower of warm stone."])                               a spot of a scene (an entity with `inspect: "ember_tower"`)
 *
 * Each call takes a list of lines. A line is a string or `{text, when}` (time of day, weather, biome, what you have seen; see core.js).
 * Options: `{chain: true}` reads the lines in order, one for each look, for special things; `{area: false}` keeps a block from
 * taking turns with the structure it stands in. The game picks lines in `runtime.js`.
 *
 * RULE: every landmark, vignette, Age, vault, wizard tower and notable prop gets narration. Plain words, short, specific, warm.
 */
import {listOf} from "./core.js";

/** @type {Map<string, object>} block key (or base key) to entry */
export const blockByKey = new Map();
/** @type {{test: RegExp, entry: object}[]} */
export const blockByPattern = [];
/** @type {{kind: string, type: string|null, entry: object}[]} */
export const planRules = [];
/** @type {Map<string, object>} creature kind to entry */
export const mobByKind = new Map();
/** @type {{id: string, test: Function, entry: object}[]} */
export const whereRules = [];
/** @type {Map<string, object>} prop name to entry */
export const propByName = new Map();

/**
 * Pure function. Checks a list of lines and makes the entry the registry keeps.
 *
 * @param {string} what - for the error message
 * @param {(string|{text: string, when?: object})[]} lines
 * @param {{chain?: boolean, area?: boolean}} [options]
 * @returns {{id: string, lines: object[], chain: boolean, area: boolean}}
 * @throws {Error} for an empty list or a line that is not a string or `{text}`
 *
 * @example makeEntry("fern", ["A fern."]).lines.length // 1
 * @example makeEntry("fern", ["A fern."], {chain: true}).chain // true
 */
export function makeEntry(what, lines, options = {}) {
  if (!Array.isArray(lines) || !lines.length) throw new Error(`inspect: "${what}" needs a list of lines`);
  for (const line of lines) if (typeof line !== "string" && typeof line?.text !== "string") throw new Error(`inspect: a line of "${what}" is not a string or {text}`);
  return {id: what, lines, chain: !!options.chain, area: options.area !== false};
}

/** Command. Narrates a kind of block: a key, a RegExp on the base key, or a list of them. */
export function block(keys, lines, options) {
  for (const k of listOf(keys)) {
    const entry = makeEntry(`block:${k}`, lines, options);
    if (k instanceof RegExp) blockByPattern.push({test: k, entry});
    else if (blockByKey.has(k)) throw new Error(`inspect: block "${k}" already has narration`);
    else blockByKey.set(k, entry);
  }
}

/** Command. Narrates what lies inside a placed structure: "kind" (any of the kind) or "kind:type". */
export function plan(selector, lines, options) {
  for (const s of listOf(selector)) {
    const [kind, type = null] = s.split(":");
    planRules.push({kind, type, entry: makeEntry(`plan:${s}`, lines, options)});
  }
}

/** Command. Narrates a kind of creature. */
export function mob(kinds, lines, options) {
  for (const k of listOf(kinds)) {
    if (mobByKind.has(k)) throw new Error(`inspect: creature "${k}" already has narration`);
    mobByKind.set(k, makeEntry(`mob:${k}`, lines, options));
  }
}

/** Command. Narrates anything a test accepts: `test(target, game)` gets the block aimed at `{x, y, z, id}`. The first test that holds wins. */
export function where(id, test, lines, options) {
  whereRules.push({id, test, entry: makeEntry(`where:${id}`, lines, options)});
}

/** Command. Narrates a spot of a scene: an entity with `inspect: name`. */
export function prop(name, lines, options) {
  if (propByName.has(name)) throw new Error(`inspect: prop "${name}" already has narration`);
  propByName.set(name, makeEntry(`prop:${name}`, lines, options));
}

/**
 * Query. The narration of a block key: its own key first, then the base key, then the patterns.
 *
 * @param {string} key @param {string} base - `baseKey(key)`
 * @returns {object|undefined}
 */
export function blockEntry(key, base) {
  return blockByKey.get(key) ?? blockByKey.get(base) ?? blockByPattern.find(p => p.test.test(base))?.entry;
}

/** Query. The kinds of structure that have narration, once each (the runtime asks the world for plans of just these). */
export const planKinds = () => [...new Set(planRules.map(r => r.kind))];
