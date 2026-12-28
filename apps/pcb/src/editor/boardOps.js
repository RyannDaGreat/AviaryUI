/**
 * Board editing maths: what lies under a point, moving, turning and flipping parts, and building tracks. Pure functions over plain board JSON,
 * so they run in node. The board view calls them and wraps the results in undoable commits.
 */
import {rotate, toBoard, pointSegment, pointInPolygon, snap, newId, round, route45, simplifyPath, dist} from "../core/geom.js";
import {footprintById} from "../core/footprints.js";
import {copperLayers, netWidth} from "../core/model.js";
import {shapeGap} from "../core/shapes.js";
import {padShape} from "../core/board.js";

const VIA_HIT_MIN = 0.3;  // mm: smallest radius that still counts as a hit on a via, so a tiny via can be grabbed
const TEXT_CHAR_WIDTH = 0.7;  // fraction of the text height one character takes, to size a text's hit box

/**
 * Pure function. The courtyard of a placed footprint as four board points.
 * @param {{x: number, y: number, rot: number, side: string, fp: string}} fpi footprint instance
 * @param {Record<string, object>} custom
 * @returns {number[][]} [[x, y] x4], mm
 * @example courtyardPolygon({fp: 'R_0603', x: 10, y: 10, rot: 0, side: 'top'}, {}).length // 4
 */
export function courtyardPolygon(fpi, custom = {}) {
  const c = footprintById(fpi.fp, custom).courtyard;
  return [[c.x1, c.y1], [c.x2, c.y1], [c.x2, c.y2], [c.x1, c.y2]].map(p => toBoard(p, fpi));
}

/**
 * Pure function. Distance from a point to a track's centre line, less half its width (negative: inside the track).
 * @example trackDistance({pts: [[0, 0], [10, 0]], w: 0.5}, [5, 1]) // 0.75
 */
export function trackDistance(track, p) {
  let best = Infinity;
  for (let i = 1; i < track.pts.length; i++) best = Math.min(best, pointSegment(p, track.pts[i - 1], track.pts[i]));
  return best - track.w / 2;
}

/**
 * Pure function. What lies under a board point, topmost first: via, pad, track, text, footprint, zone.
 * @param {object} board
 * @param {Record<string, object>} custom
 * @param {object[]} pads from placedPads
 * @param {number[]} p [x, y] mm
 * @param {number} tol mm: how far from an item still counts (about 4 screen pixels)
 * @param {{layers: string[], silk?: boolean}} [visible] copper layers shown (items on hidden layers are skipped)
 * @returns {{kind: 'via'|'pad'|'track'|'text'|'footprint'|'zone', uid: string, net?: string, pad?: object, layer?: string}|null}
 * @example hitBoard({layers: 2, vias: [{uid: 'v', x: 1, y: 1, dia: 0.6, net: 'A'}], tracks: [], footprints: [], zones: [], texts: []}, {}, [], [1, 1], 0.1, {layers: ['F.Cu']}).kind // 'via'
 */
export function hitBoard(board, custom, pads, p, tol, visible = {layers: copperLayers(board)}) {
  const shown = new Set(visible.layers);
  const via = board.vias.find(v => dist(p, [v.x, v.y]) <= Math.max(v.dia / 2, VIA_HIT_MIN) + tol);
  if (via) return {kind: "via", uid: via.uid, net: via.net};
  const pad = pads.find(q => q.layers.some(l => shown.has(l)) && shapeGap({pts: [p], r: 0, closed: false}, padShape(q)) <= tol);
  if (pad) return {kind: "pad", uid: pad.fpUid, net: pad.net, pad};
  const track = [...board.tracks].reverse().find(t => shown.has(t.layer) && trackDistance(t, p) <= tol);
  if (track) return {kind: "track", uid: track.uid, net: track.net, layer: track.layer};
  const text = (board.texts ?? []).find(t => {
    const w = String(t.text).length * t.size * TEXT_CHAR_WIDTH;
    const q = rotate([p[0] - t.x, p[1] - t.y], -(t.rot ?? 0));
    return Math.abs(q[0]) <= w / 2 + tol && Math.abs(q[1]) <= t.size / 2 + tol;
  });
  if (text) return {kind: "text", uid: text.uid};
  const fpi = [...board.footprints].reverse().find(f => pointInPolygon(p, courtyardPolygon(f, custom)));
  if (fpi) return {kind: "footprint", uid: fpi.uid};
  const zone = board.zones.find(z => shown.has(z.layer) && pointInPolygon(p, z.poly));
  return zone ? {kind: "zone", uid: zone.uid, net: zone.net, layer: zone.layer} : null;
}

/**
 * Pure function. The net of the copper under a point on a layer: a pad, a via or a track (null when nothing is there).
 * @example netAt({layers: 2, vias: [], tracks: [{uid: 't', layer: 'F.Cu', net: 'A', w: 0.25, pts: [[0, 0], [5, 0]]}]}, [], [2, 0], 0.1, 'F.Cu') // 'A'
 */
export function netAt(board, pads, p, tol, layer) {
  const probe = {pts: [p], r: 0, closed: false};
  const via = board.vias.find(v => dist(p, [v.x, v.y]) <= v.dia / 2 + tol);
  if (via) return via.net;
  const pad = pads.find(q => q.layers.includes(layer) && !q.npth && shapeGap(probe, padShape(q)) <= tol);
  if (pad) return pad.net;
  const track = board.tracks.find(t => t.layer === layer && trackDistance(t, p) <= tol);
  return track ? track.net : null;
}

/**
 * Pure function. The pad under a point on a layer (nearest centre wins), or null.
 * @example padAt([{x: 1, y: 1, w: 1, h: 1, shape: 'rect', layers: ['F.Cu']}], [1.1, 1], 0.1, 'F.Cu').x // 1
 */
export function padAt(pads, p, tol, layer) {
  const probe = {pts: [p], r: 0, closed: false};
  return pads.filter(q => q.layers.includes(layer) && !q.npth && shapeGap(probe, padShape(q)) <= tol).sort((a, b) => dist(p, [a.x, a.y]) - dist(p, [b.x, b.y]))[0] ?? null;
}

/**
 * Pure function. Move footprints by a distance from their start positions.
 * @param {object[]} footprints original instances
 * @param {Set<string>} uids which ones move
 * @param {number} dx mm
 * @param {number} dy mm
 * @param {number} grid mm: positions snap to this (0: free)
 * @returns {object[]} new footprint list
 * @example moveFootprints([{uid: 'a', x: 1, y: 1}], new Set(['a']), 2.2, 0, 0.5)[0].x // 3
 */
export function moveFootprints(footprints, uids, dx, dy, grid) {
  return footprints.map(f => (uids.has(f.uid) ? {...f, x: round(snap(f.x + dx, grid)), y: round(snap(f.y + dy, grid))} : f));
}

/**
 * Pure function. Turn footprints a quarter turn (counter-clockwise on screen for +90) each about its own origin.
 * @example turnFootprints([{uid: 'a', rot: 270}], new Set(['a']), 90)[0].rot // 0
 */
export function turnFootprints(footprints, uids, degrees) {
  return footprints.map(f => (uids.has(f.uid) ? {...f, rot: ((((f.rot ?? 0) + degrees) % 360) + 360) % 360} : f));
}

/**
 * Pure function. Move footprints to the other board side (top <-> bottom). A part on the bottom is the mirror image of the same part on the top.
 * @example flipFootprints([{uid: 'a', side: 'top'}], new Set(['a']))[0].side // 'bottom'
 */
export function flipFootprints(footprints, uids) {
  return footprints.map(f => (uids.has(f.uid) ? {...f, side: f.side === "bottom" ? "top" : "bottom"} : f));
}

/**
 * Pure function. The points of a track run from a start to the pointer: one straight leg and one 45 degree leg.
 * @param {number[]} from last fixed point
 * @param {number[]} to pointer (already snapped)
 * @param {boolean} diagonalFirst which leg comes first
 * @returns {number[][]} [from, (bend,) to]
 * @example trackRun([0, 0], [4, 1], false) // [[0, 0], [3, 0], [4, 1]]
 */
export const trackRun = (from, to, diagonalFirst) => simplifyPath(route45(from, to, diagonalFirst));

/**
 * Pure function. A new track object.
 * @param {{net: string, layer: string, pts: number[][], rules: object}} spec
 * @returns {object} {uid, net, layer, w, pts}
 * @example newTrack({net: 'A', layer: 'F.Cu', pts: [[0, 0], [1, 0]], rules: {trackWidth: 0.25, netWidths: {}}}).w // 0.25
 */
export function newTrack({net, layer, pts, rules}) {
  return {uid: newId("t"), net, layer, w: netWidth(rules, net), pts: pts.map(q => [round(q[0]), round(q[1])])};
}

/**
 * Pure function. A new via object using the board rules.
 * @example newVia({net: 'A', x: 1, y: 2, rules: {viaDia: 0.6, viaDrill: 0.3}}).dia // 0.6
 */
export const newVia = ({net, x, y, rules}) => ({uid: newId("v"), net, x: round(x), y: round(y), dia: rules.viaDia, drill: rules.viaDrill});

/**
 * Pure function. Remove all tracks and vias of one net (rip up).
 * @example ripUp({tracks: [{net: 'A'}, {net: 'B'}], vias: [{net: 'A'}]}, 'A').tracks.length // 1
 */
export const ripUp = (board, net) => ({...board, tracks: board.tracks.filter(t => t.net !== net), vias: board.vias.filter(v => v.net !== net)});

/**
 * Pure function. Remove the listed objects (footprints, tracks, vias, zones, texts) by uid.
 * @example deleteBoardItems({footprints: [{uid: 'a'}], tracks: [], vias: [], zones: [], texts: []}, new Set(['a'])).footprints // []
 */
export function deleteBoardItems(board, uids) {
  const keep = item => !uids.has(item.uid);
  return {...board, footprints: board.footprints.filter(keep), tracks: board.tracks.filter(keep), vias: board.vias.filter(keep), zones: board.zones.filter(keep), texts: (board.texts ?? []).filter(keep)};
}

/**
 * Pure function. Every uid whose item lies inside a rectangle (footprints by their origin, tracks and vias wholly inside).
 * @example boxSelectBoard({footprints: [{uid: 'a', x: 1, y: 1}], tracks: [], vias: [], zones: [], texts: []}, {x1: 0, y1: 0, x2: 2, y2: 2}) // Set {'a'}
 */
export function boxSelectBoard(board, {x1, y1, x2, y2}) {
  const inside = ([x, y]) => x >= x1 && x <= x2 && y >= y1 && y <= y2;
  const out = new Set();
  board.footprints.filter(f => inside([f.x, f.y])).forEach(f => out.add(f.uid));
  board.tracks.filter(t => t.pts.every(inside)).forEach(t => out.add(t.uid));
  board.vias.filter(v => inside([v.x, v.y])).forEach(v => out.add(v.uid));
  (board.texts ?? []).filter(t => inside([t.x, t.y])).forEach(t => out.add(t.uid));
  return out;
}

/**
 * Pure function. The ratsnest line of a net (or all) nearest to a point, within a tolerance: used to pick one connection to route.
 * @example nearestRat([{net: 'A', a: [0, 0], b: [10, 0]}], [5, 0.2], 0.5).net // 'A'
 */
export function nearestRat(ratsnest, p, tol) {
  let best = null, bestDistance = tol;
  for (const r of ratsnest) { const d = pointSegment(p, r.a, r.b); if (d <= bestDistance) { best = r; bestDistance = d; } }
  return best;
}

/**
 * Pure function. Switch a copper layer to the next one in the stack.
 * @example nextLayer(['F.Cu', 'B.Cu'], 'F.Cu', 1) // 'B.Cu'
 * @example nextLayer(['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu'], 'F.Cu', -1) // 'B.Cu'
 */
export const nextLayer = (layers, current, step) => layers[(layers.indexOf(current) + step + layers.length) % layers.length];
