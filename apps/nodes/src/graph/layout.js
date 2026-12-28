/*
  Node geometry in world units. World units are CSS pixels at zoom 1, and every size is a fraction of the Aviary square
  unit (`--toolbar-height`, passed in as `unit`), so nodes sit on the same grid as the bars: a node is four squares wide,
  its header and port rows are half a square, and positions snap to half squares.
*/

/** Node width in squares. Four squares hold a full node name and a thumbnail big enough to judge a texture. */
export const NODE_SQUARES = 4;
/** Squares a frame's or comment's minimum side keeps: the half-square title and the half-square resize handle fit one above the other at 1, and overlap below it. */
export const BOX_MIN_SQUARES = 1;

/**
 * Pure function. The ports a node shows: inputs on the left, outputs (not hidden) on the right.
 *
 * @param {object} def
 * @returns {{inputs: object[], outputs: object[]}}
 *
 * @example visiblePorts({inputs: [{id: "a"}], outputs: [{id: "x", hidden: true}, {id: "y"}]}).outputs.map(p => p.id) // ["y"]
 */
export function visiblePorts(def) {
  return {inputs: def.inputs, outputs: def.outputs.filter(port => !port.hidden)};
}

/**
 * Pure function. A node's box parts in world units.
 *
 * @param {object} def
 * @param {number} unit - The square unit in world units (the --toolbar-height value)
 * @returns {{width: number, header: number, thumb: number, row: number, rows: number, height: number}}
 *
 * @example nodeBox({inputs: [{id: "a"}], outputs: [{id: "out"}]}, 40) // {width: 160, header: 20, thumb: 160, row: 20, rows: 1, height: 200}
 */
export function nodeBox(def, unit) {
  const {inputs, outputs} = visiblePorts(def);
  const width = NODE_SQUARES * unit, header = unit / 2, row = unit / 2;
  const rows = Math.max(inputs.length, outputs.length, 1);
  return {width, header, thumb: width, row, rows, height: header + width + rows * row};
}

/**
 * Pure function. World position of a port's centre (on the node's left edge for inputs, right edge for outputs).
 *
 * @param {{x: number, y: number}} node
 * @param {object} def
 * @param {"in"|"out"} side
 * @param {string} portId
 * @param {number} unit
 * @returns {{x: number, y: number}}
 *
 * @example portPosition({x: 0, y: 0}, {inputs: [{id: "a"}], outputs: [{id: "out"}]}, "out", "out", 40) // {x: 160, y: 190}
 */
export function portPosition(node, def, side, portId, unit) {
  const box = nodeBox(def, unit);
  const list = side === "in" ? visiblePorts(def).inputs : visiblePorts(def).outputs;
  const index = Math.max(0, list.findIndex(port => port.id === portId));
  return {x: node.x + (side === "in" ? 0 : box.width), y: node.y + box.header + box.thumb + (index + 0.5) * box.row};
}

/**
 * Pure function. SVG path of a cable from an output to an input: a horizontal S-curve whose handles grow with distance,
 * so short cables stay tight and backward cables loop round instead of cutting through nodes.
 *
 * @param {{x: number, y: number}} a - Output position
 * @param {{x: number, y: number}} b - Input position
 * @param {number} unit - Minimum handle length
 * @returns {string}
 *
 * @example cablePath({x: 0, y: 0}, {x: 200, y: 0}, 40) // "M 0 0 C 100 0 100 0 200 0"
 */
export function cablePath(a, b, unit) {
  const handle = Math.max(unit, Math.abs(b.x - a.x) / 2, b.x < a.x ? Math.abs(b.y - a.y) / 2 : 0);
  return `M ${a.x} ${a.y} C ${a.x + handle} ${a.y} ${b.x - handle} ${b.y} ${b.x} ${b.y}`;
}

/**
 * Pure function. A value snapped to the nearest multiple of step.
 *
 * @example snap(27, 20) // 20
 * @example snap(31, 20) // 40
 */
export function snap(value, step) {
  return Math.round(value / step) * step;
}

/**
 * Pure function. Bounding box {x, y, w, h} of nodes, frames and comments, or null when there are none.
 *
 * @param {object} source - {nodes, frames, comments}
 * @param {(type: string) => object} defOf
 * @param {number} unit
 * @param {Set<string>|null} [only] - Limit to these ids
 * @returns {{x: number, y: number, w: number, h: number}|null}
 *
 * @example contentBounds({nodes: [], frames: [{id: "f", x: 0, y: 0, w: 100, h: 50}], comments: []}, null, 40) // {x: 0, y: 0, w: 100, h: 50}
 */
export function contentBounds(source, defOf, unit, only = null) {
  const boxes = [
    ...source.nodes.map(node => { const box = nodeBox(defOf(node.type), unit); return {id: node.id, x: node.x, y: node.y, w: box.width, h: box.height}; }),
    ...source.frames, ...source.comments,
  ].filter(box => !only || only.has(box.id));
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
  return {x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y};
}

/**
 * Pure function. Whether two rectangles overlap.
 *
 * @example rectsOverlap({x: 0, y: 0, w: 10, h: 10}, {x: 5, y: 5, w: 10, h: 10}) // true
 * @example rectsOverlap({x: 0, y: 0, w: 10, h: 10}, {x: 20, y: 0, w: 5, h: 5}) // false
 */
export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
