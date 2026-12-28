/**
 * The connection graph of the Backrooms levels, as pure functions over the level list (registry.js). A level is an Age; a connection is a
 * portal (a `lvl_portal` block the generator places, liminal/levels/runtime.js follows). Each level module lists its portals as plain
 * data, `portals(seed)`: [{id, at: [x, y, z], to: levelId, arrive: [x, y, z, yaw]}], and `home` marks the level the home world's seams lead to.
 * Nothing here touches blocks or the browser, so tests/backrooms_graph.mjs runs it in node.
 */

/**
 * Pure function. The edges of the graph from a list of levels.
 *
 * @param {object[]} levels - level modules: {id, portals(seed)}
 * @param {number} seed - integer seed
 * @returns {{from: string, to: string, portal: object}[]}
 * @example edgesOf([{id: "a", portals: () => [{id: "x", at: [0, 0, 0], to: "b", arrive: [0, 0, 0, 0]}]}], 1) // [{from: "a", to: "b", portal: {...}}]
 */
export const edgesOf = (levels, seed) => levels.flatMap(l => l.portals(seed).map(portal => ({from: l.id, to: portal.to, portal})));

/**
 * Pure function. Ids reachable from a start by following portals (breadth first).
 *
 * @param {{from: string, to: string}[]} edges
 * @param {string} start
 * @returns {string[]} ids in the order they were first reached, start first
 * @example reachable([{from: "a", to: "b"}, {from: "b", to: "c"}], "a") // ["a", "b", "c"]
 * @example reachable([{from: "a", to: "b"}], "b") // ["b"]
 */
export function reachable(edges, start) {
  const seen = [start];
  for (let i = 0; i < seen.length; i++) for (const e of edges) if (e.from === seen[i] && !seen.includes(e.to)) seen.push(e.to);
  return seen;
}

/**
 * Pure function. Levels with no way to come back to a start: the player can walk in but never walk out.
 *
 * @example trapped([{from: "a", to: "b"}], "a", ["a", "b"]) // ["b"]
 * @example trapped([{from: "a", to: "b"}, {from: "b", to: "a"}], "a", ["a", "b"]) // []
 */
export const trapped = (edges, start, ids) => ids.filter(id => !reachable(edges, id).includes(start));
