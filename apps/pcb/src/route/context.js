/**
 * The router's picture of the board: a grid, per-track-width "blocked" masks for fixed copper and for copper routed so far, a via
 * mask, and an exact clearance index. The masks steer the search; the exact index double-checks every emitted piece of copper with
 * the same distance maths the DRC uses, so grid rounding can never slip a violation through.
 */
import {padShape, trackShape, viaShape} from "../core/board.js";
import {copperLayers, netWidth} from "../core/model.js";
import {drillList} from "../core/primitives.js";
import {outlineEdges} from "../core/drc.js";
import {shapeBox, shapeGap} from "../core/shapes.js";
import {bbox, growBox, round} from "../core/geom.js";
import {ALL, edgeDistances, eachNodeNear, makeGrid, markShape} from "./grid.js";
import {createSearcher} from "./search.js";

const DEFAULT_WEIGHT = 1.5;  // A* heuristic weight: above 1 trades a slightly longer path for about 3x fewer expansions (measured on a dense board)
const NPTH_KEEPOUT = 0.25;  // mm of free space around an unplated hole; the same number core/zones.js uses
const GAP_SLACK = 1e-5;  // mm: a gap this close under the rule still passes (float noise only; the DRC allows 1e-4)
const INDEX_CELL = 2;  // mm, size of a bucket of the exact clearance index
const ROUNDING_ALLOWANCE = 0.001;  // mm: output is rounded to 0.001, so each coordinate may move by half of that
const DIAGONAL_STEP_FACTOR = 2;  // (sqrt 2 * step)^2: squared length of the longest move

/** A spatial hash of copper shapes per layer: add, clear, and ask which are near a box. */
export class ItemIndex {
  constructor(layerCount) { this.layers = Array.from({length: layerCount}, () => new Map()); }
  /** Command. Add an item {shape, net, need?} on a layer. */
  add(layer, item) {
    const box = shapeBox(item.shape), map = this.layers[layer];
    for (let x = Math.floor(box.x1 / INDEX_CELL); x <= Math.floor(box.x2 / INDEX_CELL); x++) for (let y = Math.floor(box.y1 / INDEX_CELL); y <= Math.floor(box.y2 / INDEX_CELL); y++) {
      const key = `${x},${y}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
  }
  /** Command. Forget everything. */
  clear() { for (const map of this.layers) map.clear(); }
  /** Query. Items whose buckets meet the box. */
  near(layer, box) {
    const found = new Set(), map = this.layers[layer];
    for (let x = Math.floor(box.x1 / INDEX_CELL); x <= Math.floor(box.x2 / INDEX_CELL); x++) for (let y = Math.floor(box.y1 / INDEX_CELL); y <= Math.floor(box.y2 / INDEX_CELL); y++) for (const item of map.get(`${x},${y}`) ?? []) found.add(item);
    return found;
  }
}

/**
 * Pure function. Extra clearance the grid needs so that a straight or diagonal step between two free nodes stays legal.
 * Distance to a convex obstacle is convex along a step of length L, so between two nodes both at distance t it falls at most
 * L^2 / (8 t) below t (worst case: a corner beside the step's middle). Plus the 0.001 mm output rounding.
 * @example gridMargin(0.1, {clearance: 0.2, minTrackWidth: 0.15}) // 0.0101
 */
export function gridMargin(step, rules) {
  const t = rules.clearance + rules.minTrackWidth / 2;
  return round((DIAGONAL_STEP_FACTOR * step * step) / (8 * t) + ROUNDING_ALLOWANCE, 4);
}

/** Pure function. Copper layers a track may use by default: both outer layers, and inner layers that carry no pour. */
function defaultLayers(board) {
  const names = copperLayers(board);
  return names.filter((name, k) => k === 0 || k === names.length - 1 || !board.zones.some(z => z.layer === name));
}

/**
 * Query. Build the router context for a board.
 * @param {object} board
 * @param {object[]} pads from placedPads
 * @param {object} options {grid, layers, margin, viaCost, bendCost, directionPenalty}
 * @param {number[]} widths track widths (mm) the router will use; each gets its own mask set
 * @param {string[]} extraNets nets to number even if no copper has them yet
 * @returns {object} context R (see the fields set below)
 */
export function createContext(board, pads, options, widths, extraNets = []) {
  const rules = board.rules, layerNames = copperLayers(board), layerCount = layerNames.length;
  const step = options.grid, margin = options.margin ?? gridMargin(step, rules);
  const outlineBox = bbox(board.outline), grid = makeGrid(outlineBox, step);
  const routeLayers = options.layers ?? defaultLayers(board);
  const allowed = layerNames.map(name => routeLayers.includes(name));
  const nets = new Map();
  const ownerOf = net => { if (!net) return ALL; if (!nets.has(net)) nets.set(net, nets.size + 1); return nets.get(net); };
  [...pads.map(p => p.net), ...board.tracks.map(t => t.net), ...board.vias.map(v => v.net), ...extraNets].forEach(ownerOf);
  const classes = [...new Set(widths.map(w => round(w, 4)))];
  const viaClass = classes.length;  // the last mask set is for vias
  const halfOf = c => (c === viaClass ? rules.viaDia / 2 : classes[c] / 2);
  const newMasks = () => Array.from({length: classes.length + 1}, () => Array.from({length: layerCount}, () => new Uint16Array(grid.N)));
  const R = {
    board, rules, step, margin, grid, layerNames, layerCount, allowed, nets, ownerOf, classes, viaClass, halfOf, outlineBox,
    fix: newMasks(), dyn: newMasks(), noVia: new Uint8Array(grid.N),
    fixedIndex: new ItemIndex(layerCount), dynIndex: new ItemIndex(layerCount), holes: [], dynHoles: [],
    horizontal: layerNames.map((_, k) => k % 2 === 0),
    costs: {via: (options.viaCost ?? 5) / step, bend: (options.bendCost ?? 0.2) / step, against: options.directionPenalty ?? 0.25, weight: options.heuristicWeight ?? DEFAULT_WEIGHT},
    searcher: createSearcher(grid, layerCount), expansions: 0,
  };
  markFixed(R, pads);
  return R;
}

/** Pure function. The layer number for a layer name. */
export const layerOf = (R, name) => R.layerNames.indexOf(name);

/** Command. Block nodes near a shape in every class mask of one layer, and record it in an index. */
function markEverywhere(R, masks, layer, shape, owner, extra, ...skipClasses) {
  for (let c = 0; c <= R.viaClass; c++) {
    if (skipClasses.includes(c)) continue;
    markShape(masks[c][layer], R.grid, shape, shape.r + extra + R.halfOf(c) + R.margin, owner);
  }
}

/** Command. Fill the static masks and the exact index from the board's pads, tracks, vias, holes and outline. */
function markFixed(R, pads) {
  const {board, rules, grid} = R;
  const clearance = rules.clearance;
  const record = (layer, shape, net, owner, need = clearance) => { R.fixedIndex.add(layer, {shape, net, need}); markEverywhere(R, R.fix, layer, shape, owner, need); };
  for (const pad of pads) {
    if (pad.npth) continue;
    for (const name of pad.layers) record(layerOf(R, name), padShape(pad), pad.net, R.ownerOf(pad.net));
  }
  for (const t of board.tracks) record(layerOf(R, t.layer), trackShape(t), t.net, R.ownerOf(t.net));
  for (const v of board.vias) for (let l = 0; l < R.layerCount; l++) record(l, viaShape(v), v.net, R.ownerOf(v.net));
  for (const pad of pads.filter(p => p.npth && p.drill)) for (let l = 0; l < R.layerCount; l++) record(l, {pts: [[pad.x, pad.y]], r: pad.drill / 2, closed: false}, "", ALL, NPTH_KEEPOUT);
  for (const edge of outlineEdges(board.outline)) for (let l = 0; l < R.layerCount; l++) R.fixedIndex.add(l, {shape: edge, net: "", need: rules.copperEdge});
  const inside = edgeDistances(grid, board.outline);
  for (let c = 0; c <= R.viaClass; c++) {
    const reach = rules.copperEdge + R.halfOf(c) + R.margin;
    for (let cell = 0; cell < grid.N; cell++) if (inside[cell] < reach) for (let l = 0; l < R.layerCount; l++) R.fix[c][l][cell] = ALL;
  }
  const holeReach = hole => hole.r + rules.viaDrill / 2 + rules.holeToHole + R.margin;
  for (const h of drillList(board, pads)) {
    const shape = h.slot ? {pts: [[h.x, h.y], [h.slot.x2, h.slot.y2]], r: h.d / 2, closed: false} : {pts: [[h.x, h.y]], r: h.d / 2, closed: false};
    R.holes.push({shape});
    for (let l = 0; l < R.layerCount; l++) markShape(R.fix[R.viaClass][l], grid, {...shape, r: 0}, holeReach({r: h.d / 2}), ALL);
  }
  for (const pad of pads) {
    const shape = padShape(pad);
    eachNodeNear(grid, shape, shape.r + rules.viaDia / 2 + R.margin, cell => { R.noVia[cell] = 1; });
  }
}

/** Command. Forget all routed copper (the masks, the index and the holes of routed vias). */
export function clearRouted(R) {
  for (const masks of R.dyn) for (const mask of masks) mask.fill(0);
  R.dynIndex.clear();
  R.dynHoles.length = 0;
}

/** Command. Add routed tracks and vias of one net to the masks, the index and the hole list. */
export function addRouted(R, net, tracks, vias) {
  const owner = R.ownerOf(net), clearance = R.rules.clearance;
  for (const t of tracks) {
    const layer = layerOf(R, t.layer), shape = trackShape(t);
    R.dynIndex.add(layer, {shape, net, need: clearance});
    markEverywhere(R, R.dyn, layer, shape, owner, clearance);
  }
  for (const v of vias) {
    const shape = viaShape(v), hole = {pts: [[v.x, v.y]], r: v.drill / 2, closed: false};
    R.dynHoles.push({shape: hole});
    for (let l = 0; l < R.layerCount; l++) {
      R.dynIndex.add(l, {shape, net, need: clearance});
      markEverywhere(R, R.dyn, l, shape, owner, clearance);
      markShape(R.dyn[R.viaClass][l], R.grid, {...hole, r: 0}, hole.r + R.rules.viaDrill / 2 + R.rules.holeToHole + R.margin, ALL);
    }
  }
}

/**
 * Query. Exact check of a piece of copper against everything else (fixed and routed): clearance to other nets, to the board edge and to
 * unplated holes, with the DRC's own distance maths.
 * @param {object} R
 * @param {string} net the copper's net (items of the same net are ignored)
 * @param {number} layer
 * @param {{pts: number[][], r: number, closed: boolean}} shape
 * @param {object} [indexes] which indexes to read (default both)
 * @returns {object|null} the first item that is too close, or null
 */
export function tooClose(R, net, layer, shape, indexes = [R.fixedIndex, R.dynIndex]) {
  const reach = growBox(shapeBox(shape), Math.max(R.rules.clearance, R.rules.copperEdge, NPTH_KEEPOUT));
  for (const index of indexes) for (const item of index.near(layer, reach)) {
    if (net && item.net === net) continue;
    if (shapeGap(shape, item.shape) < item.need - GAP_SLACK) return item;
  }
  return null;
}

/** Query. Whether a via at (x, y) keeps the hole-to-hole spacing to every other drill. */
export function holesClear(R, x, y, drill) {
  const mine = {pts: [[x, y]], r: drill / 2, closed: false};
  return [...R.holes, ...R.dynHoles].every(h => shapeGap(mine, h.shape) >= R.rules.holeToHole - GAP_SLACK);
}

/** Pure function. The track width class number for a width. */
export const classOf = (R, width) => R.classes.indexOf(round(width, 4));

/** Query. Net width and class for a net. */
export const netClass = (R, net) => { const w = netWidth(R.rules, net); return {width: w, cls: classOf(R, w)}; };
