/**
 * Dialogue engine: pure functions over a tree of nodes. A tree is
 *   {name, entry: [{needs?, not?, node}], nodes: {id: {say: [string...], choices: [choice...]}}}
 * where a choice is {text, next?, set?, needs?, not?, give?: [itemKey, count], note?: {title, text}, spell?: string, end?}.
 *   entry   the first entry whose conditions hold picks the node a talk starts at (list a fallback with no conditions last);
 *   needs   a flag (or list of flags) that must be set; not: flags that must not be set;
 *   set     a flag (or list) set when the choice is taken; give: an item handed over (once per flag in `once`);
 *   next    the node to go to; a choice without `next` (or with `end`) closes the talk.
 * Flags are plain strings in a Set. The time of day adds the flags "day", "dusk" or "night" for the length of a talk (see `timeFlags`).
 */

/** Pure function. The flags that hold for a time of day 0..1 (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight). @example timeFlags(0.25) // ["day"] */
export function timeFlags(t) {
  if (t < 0.38) return ["day"];
  if (t < 0.58) return ["dusk"];
  if (t < 0.92) return ["night"];
  return ["day"];
}

/** Pure function. A flag name, a list of names or nothing, as a list. @example asList("a") // ["a"] */
export const asList = x => x === undefined ? [] : Array.isArray(x) ? x : [x];

/**
 * Pure function. Whether the `needs` and `not` conditions of an entry or choice hold.
 *
 * @param {{needs?: string|string[], not?: string|string[]}} c
 * @param {Set<string>} flags
 *
 * @example allows({needs: "met"}, new Set(["met"])) // true
 * @example allows({needs: "met", not: "done"}, new Set(["met", "done"])) // false
 * @example allows({}, new Set()) // true
 */
export const allows = (c, flags) => asList(c.needs).every(f => flags.has(f)) && !asList(c.not).some(f => flags.has(f));

/**
 * Pure function. The node a talk starts at.
 *
 * @param {object} tree
 * @param {Set<string>} flags
 * @returns {string}
 * @throws {Error} when no entry holds
 *
 * @example enter({entry: [{needs: "met", node: "again"}, {node: "first"}]}, new Set(["met"])) // "again"
 * @example enter({entry: [{needs: "met", node: "again"}, {node: "first"}]}, new Set()) // "first"
 */
export function enter(tree, flags) {
  const hit = tree.entry.find(e => allows(e, flags));
  if (!hit) throw new Error(`dialogue "${tree.name}": no entry holds`);
  return hit.node;
}

/**
 * Pure function. What the player sees at a node: the lines, and the choices that are allowed (each with its index in the node's list).
 *
 * @param {object} tree @param {string} id @param {Set<string>} flags
 * @returns {{name: string, lines: string[], choices: Array<{text: string, index: number}>}}
 *
 * @example view({name: "Mo", nodes: {a: {say: ["Hi."], choices: [{text: "Hello"}, {text: "Secret", needs: "x"}]}}}, "a", new Set()).choices.length // 1
 */
export function view(tree, id, flags) {
  const node = tree.nodes[id];
  if (!node) throw new Error(`dialogue "${tree.name}": no node "${id}"`);
  const choices = node.choices.map((c, index) => ({text: c.text, index, c})).filter(({c}) => allows(c, flags)).map(({text, index}) => ({text, index}));
  return {name: tree.name, lines: node.say, choices};
}

/**
 * Pure function. The result of taking choice `index` at a node: the next node (null ends the talk), flags to set, and an item to give.
 *
 * @param {object} tree @param {string} id @param {number} index
 * @returns {{next: string|null, set: string[], give: [string, number]|null, note: object|null, spell: string|null}}
 *
 * @example choose({name: "Mo", nodes: {a: {say: [], choices: [{text: "Bye", set: "met"}]}}}, "a", 0) // {next: null, set: ["met"], give: null, note: null, spell: null}
 */
export function choose(tree, id, index) {
  const c = tree.nodes[id].choices[index];
  if (!c) throw new Error(`dialogue "${tree.name}": node "${id}" has no choice ${index}`);
  return {next: c.end ? null : c.next ?? null, set: asList(c.set), give: c.give ?? null, note: c.note ?? null, spell: c.spell ?? null};
}
