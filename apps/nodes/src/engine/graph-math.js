import {resolveType} from "./compile.js";

/*
  Pure graph helpers shared by the engine and the editor: ordering, cycles, hashing.
  A graph document is {nodes: [{id, type, x, y, params}], links: [{id, from, fromPort, to, toPort}], ...}.
*/

/**
 * Pure function. 53-bit string hash (cyrb53), as a base-36 string.
 *
 * @param {string} text
 * @returns {string}
 *
 * @example hashString("abc") === hashString("abc") // true
 * @example hashString("abc") === hashString("abd") // false
 */
export function hashString(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Pure function. For each node id, its incoming links keyed by input port.
 *
 * @param {object[]} links
 * @returns {Map<string, Object<string, object>>}
 *
 * @example incomingLinks([{from: "a", fromPort: "out", to: "b", toPort: "in"}]).get("b").in.from // "a"
 */
export function incomingLinks(links) {
  const map = new Map();
  for (const link of links) {
    if (!map.has(link.to)) map.set(link.to, {});
    map.get(link.to)[link.toPort] = link;
  }
  return map;
}

/**
 * Pure function. Node ids in dependency order (every node after all its inputs). Throws on a cycle.
 *
 * @param {object[]} nodes
 * @param {object[]} links
 * @returns {string[]}
 *
 * @example topoOrder([{id: "b"}, {id: "a"}], [{from: "a", fromPort: "out", to: "b", toPort: "in"}]) // ["a", "b"]
 */
export function topoOrder(nodes, links) {
  const incoming = incomingLinks(links);
  const order = [], state = new Map();  // 1 visiting, 2 done
  const visit = id => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) throw new Error(`The graph has a cycle through node ${id}`);
    state.set(id, 1);
    for (const link of Object.values(incoming.get(id) ?? {})) visit(link.from);
    state.set(id, 2);
    order.push(id);
  };
  const ids = new Set(nodes.map(node => node.id));
  for (const node of nodes) visit(node.id);
  return order.filter(id => ids.has(id));
}

/**
 * Pure function. Whether a link from `from` to `to` would close a cycle (to already feeds from).
 *
 * @param {object[]} links
 * @param {string} from - Source node id
 * @param {string} to - Target node id
 * @returns {boolean}
 *
 * @example wouldCycle([{from: "a", to: "b"}], "b", "a") // true
 * @example wouldCycle([{from: "a", to: "b"}], "a", "b") // false
 */
export function wouldCycle(links, from, to) {
  if (from === to) return true;
  const stack = [to], seen = new Set();
  while (stack.length) {
    const id = stack.pop();
    if (id === from) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const link of links) if (link.from === id) stack.push(link.to);
  }
  return false;
}

/**
 * Pure function. The ids of a set of nodes plus every node upstream of them.
 *
 * @param {object[]} links
 * @param {string[]} ids
 * @returns {Set<string>}
 *
 * @example [...upstreamOf([{from: "a", to: "b"}, {from: "b", to: "c"}], ["b"])].sort() // ["a", "b"]
 */
export function upstreamOf(links, ids) {
  const result = new Set(), stack = [...ids];
  while (stack.length) {
    const id = stack.pop();
    if (result.has(id)) continue;
    result.add(id);
    for (const link of links) if (link.to === id) stack.push(link.from);
  }
  return result;
}

/**
 * Pure function. The resolved type of every node output ("any" outputs follow their inputs; see compile.js resolveType).
 *
 * @param {object} doc - {nodes, links}
 * @param {(type: string) => object} defOf - Def lookup
 * @returns {Map<string, Object<string, "gray"|"color">>} node id -> output id -> type
 *
 * @example // a Blur fed by a colour ramp: resolveDocTypes(doc, defOf).get("blur1").out === "color"
 */
export function resolveDocTypes(doc, defOf) {
  const incoming = incomingLinks(doc.links);
  const byId = new Map(doc.nodes.map(node => [node.id, node]));
  const types = new Map();
  for (const id of topoOrder(doc.nodes, doc.links)) {
    const def = defOf(byId.get(id).type);
    const sources = {};
    for (const [port, link] of Object.entries(incoming.get(id) ?? {})) sources[port] = types.get(link.from)?.[link.fromPort] ?? null;
    types.set(id, Object.fromEntries(def.outputs.map(out => [out.id, resolveType(def, out.type, sources)])));
  }
  return types;
}
