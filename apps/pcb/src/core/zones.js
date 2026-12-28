/**
 * Copper pours. A zone is an outline on one layer tied to one net. The fill is the outline minus the board edge margin, minus every
 * foreign copper object grown by the clearance, minus a thermal-relief ring around each same-net pad (four spokes stay), with thin
 * slivers removed and islands that touch no same-net copper dropped. Uses Clipper (integer polygon maths) at micrometre scale.
 */
import ClipperLib from "clipper-lib";
import {copperByLayer, padPolygon, anchorPoints} from "./board.js";
import {copperLayers} from "./model.js";
import {pointInPolygon, round} from "./geom.js";

const SCALE = 1000;  // clipper works in integers: 1 unit = 1 micrometre
const ARC_TOLERANCE = 0.01 * SCALE;  // rounded corners deviate at most 0.01 mm
const CIRCLE_SIDES = 32;
const NPTH_CLEARANCE = 0.25;  // copper to an unplated hole, mm

/** Pure function. mm points to Clipper path. @example toPath([[1, 2]]) // [{X: 1000, Y: 2000}] */
export const toPath = pts => pts.map(([x, y]) => ({X: Math.round(x * SCALE), Y: Math.round(y * SCALE)}));
/** Pure function. Clipper path to mm points. @example fromPath([{X: 1000, Y: 2000}]) // [[1, 2]] */
export const fromPath = path => path.map(p => [round(p.X / SCALE, 4), round(p.Y / SCALE, 4)]);

/** Pure function. A shape (track, via, pad) as a Clipper path set grown by `grow` mm. Tracks and points become rounded outlines. */
function growShape(item, grow) {
  const co = new ClipperLib.ClipperOffset(2, ARC_TOLERANCE), out = new ClipperLib.Paths();
  const {shape} = item;
  const delta = (shape.r + grow) * SCALE;
  if (item.kind === "pad" && item.pad.shape !== "circle" && item.pad.shape !== "oval") {
    co.AddPath(toPath(padPolygon(item.pad)), ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon);
    co.Execute(out, grow * SCALE);
    return out;
  }
  if (shape.pts.length === 1) {
    const [x, y] = shape.pts[0], r = shape.r + grow;
    return [toPath(Array.from({length: CIRCLE_SIDES}, (_, i) => [x + r * Math.cos((2 * Math.PI * i) / CIRCLE_SIDES), y + r * Math.sin((2 * Math.PI * i) / CIRCLE_SIDES)]))];
  }
  co.AddPath(toPath(shape.pts), ClipperLib.JoinType.jtRound, ClipperLib.EndType.etOpenRound);
  co.Execute(out, delta);
  return out;
}

/** Pure function. Union of path sets. */
function union(pathSets) {
  const clipper = new ClipperLib.Clipper(), out = new ClipperLib.Paths();
  for (const paths of pathSets) clipper.AddPaths(paths, ClipperLib.PolyType.ptSubject, true);
  clipper.Execute(ClipperLib.ClipType.ctUnion, out, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  return out;
}

/** Pure function. a minus b (path sets). */
function difference(a, b) {
  const clipper = new ClipperLib.Clipper(), out = new ClipperLib.Paths();
  clipper.AddPaths(a, ClipperLib.PolyType.ptSubject, true);
  clipper.AddPaths(b, ClipperLib.PolyType.ptClip, true);
  clipper.Execute(ClipperLib.ClipType.ctDifference, out, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  return out;
}

/** Pure function. Intersection of path sets. */
function intersect(a, b) {
  const clipper = new ClipperLib.Clipper(), out = new ClipperLib.Paths();
  clipper.AddPaths(a, ClipperLib.PolyType.ptSubject, true);
  clipper.AddPaths(b, ClipperLib.PolyType.ptClip, true);
  clipper.Execute(ClipperLib.ClipType.ctIntersection, out, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  return out;
}

/** Pure function. Grow (or shrink, with a negative amount) a closed path set by mm with rounded corners. */
function offset(paths, mm) {
  const co = new ClipperLib.ClipperOffset(2, ARC_TOLERANCE), out = new ClipperLib.Paths();
  co.AddPaths(paths, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
  co.Execute(out, mm * SCALE);
  return out;
}

/** Pure function. A rectangle of length x width centred at (cx, cy), as a Clipper path. */
const rectPath = (cx, cy, w, h) => toPath([[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]]);

/** Pure function. Split a Clipper PolyTree into {outer, holes} polygons in mm. */
function treeToPolys(tree) {
  const polys = [];
  const walk = node => {
    for (const child of node.Childs()) {
      if (!child.IsHole()) polys.push({outer: fromPath(child.Contour()), holes: child.Childs().map(h => fromPath(h.Contour()))});
      walk(child);
    }
  };
  walk(tree);
  return polys;
}

/**
 * Pure function. Whether a point is inside a fill polygon (inside the outer ring and outside every hole).
 * @example pointInFill([1, 1], {outer: [[0, 0], [2, 0], [2, 2], [0, 2]], holes: []}) // true
 */
export const pointInFill = (p, poly) => pointInPolygon(p, poly.outer) && !poly.holes.some(h => pointInPolygon(p, h));

/**
 * Query. Fill every zone of the board, in order; a later zone keeps clear of the earlier fills of other nets.
 * @param {object} board
 * @param {object[]} pads from placedPads(board, custom)
 * @returns {{uid: string, layer: string, net: string, polys: {outer: number[][], holes: number[][][]}[]}[]}
 * @example fillZones({layers: 2, outline: [[0, 0], [10, 0], [10, 10], [0, 10]], footprints: [], tracks: [], vias: [], zones: [], rules: {clearance: 0.2, copperEdge: 0.3}}, []) // []
 */
export function fillZones(board, pads) {
  const layerItems = copperByLayer(board, pads);
  const edgeLimit = offset([toPath(board.outline)], -board.rules.copperEdge);
  const fills = [];
  for (const zone of board.zones) {
    if (!copperLayers(board).includes(zone.layer) || zone.poly.length < 3) continue;
    const clearance = Math.max(zone.clearance ?? board.rules.clearance, board.rules.clearance);
    const items = layerItems.get(zone.layer) ?? [];
    const foreign = items.filter(i => i.net !== zone.net || !i.net);
    const own = items.filter(i => i.net === zone.net && i.net);
    const holes = [];
    for (const pad of pads.filter(p => p.npth && p.layers.includes(zone.layer))) holes.push(...growShape({kind: "pad", shape: {pts: [[pad.x, pad.y]], r: pad.drill / 2}, pad}, NPTH_CLEARANCE));
    for (const f of fills) if (f.layer === zone.layer && f.net !== zone.net) holes.push(...offset(f.polys.flatMap(p => [toPath(p.outer)]), clearance));
    const blocked = union([...foreign.map(i => growShape(i, clearance)), holes]);
    let thermal = [];
    if (zone.connect !== "solid") {
      const {gap = 0.5, spoke = 0.5} = zone.thermal ?? {};
      for (const item of own.filter(i => i.kind === "pad")) {
        const ring = growShape(item, gap), p = item.pad, reach = Math.max(p.w, p.h) / 2 + gap + 0.2;
        const cross = union([[rectPath(p.x, p.y, 2 * reach, spoke)], [rectPath(p.x, p.y, spoke, 2 * reach)]]);
        thermal.push(...difference(ring, cross));
      }
    }
    let area = intersect([toPath(zone.poly)], edgeLimit);
    area = difference(area, union([blocked, thermal]));
    const minWidth = zone.minWidth ?? 0.2;
    if (minWidth > 0) area = offset(offset(area, -minWidth / 2), minWidth / 2);
    const tree = new ClipperLib.PolyTree(), clipper = new ClipperLib.Clipper();
    clipper.AddPaths(area, ClipperLib.PolyType.ptSubject, true);
    clipper.Execute(ClipperLib.ClipType.ctUnion, tree, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
    let polys = treeToPolys(tree);
    if (zone.removeIslands !== false) {
      const anchors = own.flatMap(anchorPoints);
      polys = polys.filter(poly => anchors.some(a => pointInFill(a, poly)));
    }
    fills.push({uid: zone.uid, layer: zone.layer, net: zone.net, polys});
  }
  return fills;
}
