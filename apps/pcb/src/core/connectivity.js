/**
 * Which copper is joined to which: tracks, vias, pads and zone fills of the same net that touch are one piece. From that, which nets
 * are fully routed and which pad pairs still need a connection (the ratsnest, a minimum spanning tree between the pieces of each net).
 */
import {copperByLayer, anchorPoints} from "./board.js";
import {pointInFill} from "./zones.js";
import {shapeBox, shapeGap, spatialIndex} from "./shapes.js";
import {dist} from "./geom.js";

const TOUCH = 1e-6;  // mm: shapes closer than this are touching

/** Pure function. A union-find. @example const u = disjointSet(); u.union(1, 2); u.find(1) === u.find(2) // true */
function disjointSet() {
  const parent = new Map();
  const find = a => { if (!parent.has(a)) parent.set(a, a); while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
  return {find, union: (a, b) => { parent.set(find(a), find(b)); }};
}

/**
 * Pure function. The node a copper item stands for: a pad or via is one node across all its layers; a track is its own node.
 * @example nodeOf({kind: 'track', id: 't1'}) // 't:t1'
 */
const nodeOf = item => `${item.kind[0]}:${item.id}`;

/**
 * Query. Connectivity of the whole board.
 * @param {object} board
 * @param {object[]} pads from placedPads
 * @param {{uid: string, layer: string, net: string, polys: object[]}[]} fills from fillZones
 * @returns {{ratsnest: {net: string, a: number[], b: number[], padA: object, padB: object}[], nets: Map<string, {pads: object[], pieces: number}>, find: Function}}
 *   ratsnest edges are between pad centres [x, y] of two separate pieces of the same net.
 * @example computeConnectivity({layers: 2, tracks: [], vias: [], footprints: [], zones: []}, [], []).ratsnest // []
 */
export function computeConnectivity(board, pads, fills) {
  const set = disjointSet();
  const byLayer = copperByLayer(board, pads);
  for (const [layer, items] of byLayer) {
    const index = spatialIndex(items.map(item => ({item, box: shapeBox(item.shape)})), 5);
    for (const item of items) {
      set.find(nodeOf(item));
      if (!item.net) continue;
      for (const other of index(shapeBox(item.shape))) {
        const o = other.item;
        if (o === item || o.net !== item.net || nodeOf(o) === nodeOf(item)) continue;
        if (shapeGap(item.shape, o.shape) <= TOUCH) set.union(nodeOf(item), nodeOf(o));
      }
    }
    fills.filter(f => f.layer === layer).forEach(fill => fill.polys.forEach((poly, k) => {
      const node = `z:${fill.uid}:${k}`;
      set.find(node);
      for (const item of items) {
        if (item.net !== fill.net || !item.net) continue;
        const anchors = anchorPoints(item);
        if (anchors.some(a => pointInFill(a, poly))) set.union(node, nodeOf(item));
      }
    }));
  }
  const nets = new Map();
  for (const pad of pads) {
    if (!pad.net || pad.npth) continue;
    if (!nets.has(pad.net)) nets.set(pad.net, {pads: [], pieces: 0});
    nets.get(pad.net).pads.push(pad);
  }
  const ratsnest = [];
  for (const [net, entry] of nets) {
    const pieces = new Map();
    for (const pad of entry.pads) {
      const root = set.find(`p:${pad.fpUid}:${pad.index}`);
      if (!pieces.has(root)) pieces.set(root, []);
      pieces.get(root).push(pad);
    }
    entry.pieces = pieces.size;
    if (pieces.size < 2) continue;
    ratsnest.push(...spanningEdges([...pieces.values()]).map(([padA, padB]) => ({net, a: [padA.x, padA.y], b: [padB.x, padB.y], padA, padB})));
  }
  return {ratsnest, nets, find: set.find};
}

/**
 * Pure function. Minimum spanning tree between groups of pads (Prim's algorithm on the nearest pad pair of two groups).
 * @param {object[][]} groups each a list of pads {x, y}
 * @returns {object[][]} edges [padA, padB]
 * @example spanningEdges([[{x: 0, y: 0}], [{x: 5, y: 0}], [{x: 6, y: 0}]]).map(([a, b]) => [a.x, b.x]) // [[0, 5], [5, 6]]
 */
export function spanningEdges(groups) {
  const inTree = [0], edges = [];
  const closest = (g, h) => { let best = [Infinity]; for (const a of g) for (const b of h) { const d = dist([a.x, a.y], [b.x, b.y]); if (d < best[0]) best = [d, a, b]; } return best; };
  while (inTree.length < groups.length) {
    let best = [Infinity];
    for (const i of inTree) for (let j = 0; j < groups.length; j++) {
      if (inTree.includes(j)) continue;
      const [d, a, b] = closest(groups[i], groups[j]);
      if (d < best[0]) best = [d, a, b, j];
    }
    edges.push([best[1], best[2]]);
    inTree.push(best[3]);
  }
  return edges;
}
