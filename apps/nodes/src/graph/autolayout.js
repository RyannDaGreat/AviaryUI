/*
  Automatic node placement: layers by dependency depth, left to right (sources left, outputs right), each layer stacked
  top to bottom in the order that keeps cables short. Used by demo graphs and by the Tidy command.
*/

/**
 * Pure function. The depth of every node: 0 for nodes with no inputs, else one more than the deepest input.
 *
 * @param {Array<{id: string}>} nodes
 * @param {Array<{from: string, to: string}>} links
 * @returns {Map<string, number>}
 *
 * @example [...nodeDepths([{id: "a"}, {id: "b"}, {id: "c"}], [{from: "a", to: "b"}, {from: "b", to: "c"}, {from: "a", to: "c"}])] // [["a", 0], ["b", 1], ["c", 2]]
 */
export function nodeDepths(nodes, links) {
  const inputs = new Map(nodes.map(node => [node.id, []]));
  for (const link of links) inputs.get(link.to)?.push(link.from);
  const depth = new Map();
  const visit = id => {
    if (depth.has(id)) return depth.get(id);
    depth.set(id, 0);  // a cycle would recurse forever; the graph never has one (connect() refuses them)
    const value = Math.max(-1, ...inputs.get(id).map(visit)) + 1;
    depth.set(id, value);
    return value;
  };
  for (const node of nodes) visit(node.id);
  return depth;
}

/**
 * Pure function. Positions for a layered left-to-right layout.
 *
 * @param {Array<{id: string}>} nodes
 * @param {Array<{from: string, to: string}>} links
 * @param {Map<string, {width: number, height: number}>} boxes - Size of each node in world units
 * @param {{gapX: number, gapY: number, snap: number}} spacing - Gaps between layers and between nodes, grid snap
 * @returns {Map<string, {x: number, y: number}>} top-left position of each node, the whole layout's top-left at (0, 0)
 *
 * @example [...layerLayout([{id: "a"}, {id: "b"}], [{from: "a", to: "b"}], new Map([["a", {width: 100, height: 100}], ["b", {width: 100, height: 60}]]), {gapX: 50, gapY: 20, snap: 10})] // [["a", {x: 0, y: 0}], ["b", {x: 150, y: 20}]]
 */
export function layerLayout(nodes, links, boxes, {gapX, gapY, snap}) {
  const depth = nodeDepths(nodes, links);
  const layers = [];
  for (const node of nodes) (layers[depth.get(node.id)] ??= []).push(node.id);
  const centre = new Map();  // node id -> vertical centre, for ordering the next layer by its inputs
  const heights = layers.map(ids => ids.reduce((sum, id) => sum + boxes.get(id).height, 0) + gapY * (ids.length - 1));
  const tallest = Math.max(...heights);
  const positions = new Map();
  let x = 0;
  layers.forEach((ids, layer) => {
    const average = id => {
      const feeding = links.filter(link => link.to === id && centre.has(link.from)).map(link => centre.get(link.from));
      return feeding.length ? feeding.reduce((a, b) => a + b, 0) / feeding.length : Infinity;
    };
    const ordered = layer === 0 ? ids : [...ids].sort((a, b) => average(a) - average(b));
    let y = (tallest - heights[layer]) / 2;
    for (const id of ordered) {
      const box = boxes.get(id);
      positions.set(id, {x, y: Math.round(y / snap) * snap});
      centre.set(id, y + box.height / 2);
      y += box.height + gapY;
    }
    x += Math.max(...ids.map(id => boxes.get(id).width)) + gapX;
  });
  return positions;
}
