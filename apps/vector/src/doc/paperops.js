/**
 * Path operations through paper.js (lazy-loaded): boolean operations on shapes, and smoothing freehand strokes into
 * few bezier curves. paper.js is used only as a geometry engine; nothing is drawn with it.
 */
import {pt} from "./model.js";
import {nodeSubpaths, transformSubpaths, nodeMatrix, mul, IDENTITY} from "./geom.js";

let paperLib = null;

/**
 * Command (loads paper.js once and sets up a hidden project). The paper.js scope.
 */
async function getPaper() {
  if (paperLib) return paperLib;
  const {default: paper} = await import("paper/dist/paper-core.js");
  paper.setup(new paper.Size(1, 1));
  paper.settings.insertItems = false;  // geometry only: items never join a scene graph
  paperLib = paper;
  return paper;
}

/**
 * Pure function (given the paper scope). Subpaths → a paper CompoundPath.
 */
function toPaper(paper, subpaths) {
  const children = subpaths.filter(sp => sp.pts.length > 1).map(sp => new paper.Path({
    closed: sp.closed,
    segments: sp.pts.map(p => new paper.Segment(new paper.Point(p.x, p.y), new paper.Point(p.ix - p.x, p.iy - p.y), new paper.Point(p.ox - p.x, p.oy - p.y))),
  }));
  return new paper.CompoundPath({children, fillRule: "nonzero"});
}

/**
 * Pure function. A paper item (Path or CompoundPath) → subpaths.
 */
function fromPaper(item) {
  const paths = item.children ? item.children : [item];
  return paths.filter(p => p.segments && p.segments.length > 1).map(p => ({
    closed: p.closed,
    pts: p.segments.map(s => {
      const x = s.point.x, y = s.point.y;
      const p2 = {x, y, ix: x + s.handleIn.x, iy: y + s.handleIn.y, ox: x + s.handleOut.x, oy: y + s.handleOut.y};
      const hasHandles = s.handleIn.length > 1e-9 || s.handleOut.length > 1e-9;
      return {...p2, k: hasHandles ? (s.handleIn.isCollinear?.(s.handleOut) ? "smooth" : "corner") : "corner"};
    }),
  }));
}

/**
 * Query (text needs font outlines). A node's outline in world (parent) coordinates; groups contribute every child.
 */
function worldSubpaths(n, outline, parent = IDENTITY) {
  const m = mul(parent, nodeMatrix(n));
  if (n.type === "group") return n.children.filter(c => c.visible !== false).flatMap(c => worldSubpaths(c, outline, m));
  if (n.type === "text") return transformSubpaths(outline(n), m);
  return transformSubpaths(nodeSubpaths(n), m);
}

export const BOOLEAN_OPS = ["unite", "subtract", "intersect", "exclude"];

/**
 * Command (loads paper.js). Combines nodes with a boolean operation. The bottom node (first in paint order) is the
 * base: subtract cuts every other node out of it; the others fold left to right. The result keeps the base's style.
 *
 * Args:
 *     nodes (Node[]): two or more, in paint order (bottom first), in the same parent coordinates
 *     op (string): unite | subtract | intersect | exclude
 *     outline (function): text node → subpaths (fonts.textToSubpaths)
 *
 * Returns:
 *     Promise<Subpath[]>
 *
 * Examples:
 *     >>> // await booleanOp([square, circle], "subtract", textToSubpaths) → square with a round bite
 */
export async function booleanOp(nodes, op, outline) {
  if (!BOOLEAN_OPS.includes(op)) throw new Error(`Unknown boolean operation "${op}".`);
  if (nodes.length < 2) throw new Error("A boolean operation needs at least two shapes.");
  const paper = await getPaper();
  const items = nodes.map(n => toPaper(paper, worldSubpaths(n, outline)).reduce({}));
  let result = items[0];
  if (op === "subtract") for (const item of items.slice(1)) result = result.subtract(item, {insert: false});
  else for (const item of items.slice(1)) result = result[op](item, {insert: false});
  return fromPaper(result.reduce({}));
}

/**
 * Command (loads paper.js). Smooths a freehand stroke into few cubic curves (paper's curve fitting).
 *
 * Args:
 *     points ({x, y}[]): raw pointer samples in world units
 *     tolerance (number): maximum error in world units; larger = smoother, fewer points
 *     closed (boolean): join the ends
 *
 * Returns:
 *     Promise<Subpath>
 *
 * Examples:
 *     >>> // await smoothStroke([{x:0,y:0},{x:5,y:1},{x:10,y:0}], 2, false) → {closed: false, pts: [2 points]}
 */
export async function smoothStroke(points, tolerance, closed) {
  const paper = await getPaper();
  const path = new paper.Path({segments: points.map(p => [p.x, p.y])});
  path.simplify(tolerance);
  if (closed) path.closePath();
  const [sp] = fromPaper(path);
  return sp ?? {closed, pts: points.slice(0, 1).map(p => pt(p.x, p.y))};
}

const CORNER_ANGLE_DEG = 45;  // a bend sharper than this stays a corner when simplifying (a square keeps its four corners)

/**
 * Pure function. The indices of the anchors where the path turns sharply: the angle between the direction coming in
 * and the direction going out is more than CORNER_ANGLE_DEG. Ends of an open path never count.
 *
 * Examples:
 *     >>> sharpAnchors({closed: true, pts: [pt(0, 0), pt(10, 0), pt(10, 10), pt(0, 10)]})
 *     [0, 1, 2, 3]
 *     >>> sharpAnchors({closed: false, pts: [pt(0, 0), pt(10, 1), pt(20, 0)]})
 *     []
 */
export function sharpAnchors(sp) {
  const n = sp.pts.length, out = [];
  for (let i = 0; i < n; i++) {
    if (!sp.closed && (i === 0 || i === n - 1)) continue;
    const p = sp.pts[i], a = sp.pts[(i - 1 + n) % n], b = sp.pts[(i + 1) % n];
    const inHandle = p.ix !== p.x || p.iy !== p.y, outHandle = p.ox !== p.x || p.oy !== p.y;
    const din = inHandle ? [p.x - p.ix, p.y - p.iy] : [p.x - a.x, p.y - a.y];
    const dout = outHandle ? [p.ox - p.x, p.oy - p.y] : [b.x - p.x, b.y - p.y];
    const turn = Math.abs(Math.atan2(din[0] * dout[1] - din[1] * dout[0], din[0] * dout[0] + din[1] * dout[1])) * 180 / Math.PI;
    if (turn > CORNER_ANGLE_DEG) out.push(i);
  }
  return out;
}

/**
 * Command (needs the paper scope). One run of a path between two anchors, simplified. The run's two end anchors stay
 * where they are; only the curve between them is refitted.
 *
 * Args:
 *     pts (Pt[]): the run's anchors, first and last are the end anchors
 *
 * Returns:
 *     Pt[] the refitted run (same end positions)
 */
function simplifyRun(paper, pts, tolerance) {
  if (pts.length < 3) return pts;
  const path = new paper.Path({segments: pts.map(p => new paper.Segment(new paper.Point(p.x, p.y), new paper.Point(p.ix - p.x, p.iy - p.y), new paper.Point(p.ox - p.x, p.oy - p.y)))});
  path.firstSegment.handleIn = new paper.Point(0, 0);  // handles pointing away from the run belong to the neighbour run
  path.lastSegment.handleOut = new paper.Point(0, 0);
  path.flatten(tolerance / 2);
  path.simplify(tolerance);
  return fromPaper(path)[0]?.pts ?? pts;
}

/**
 * Command (loads paper.js). Simplifies an existing path: fewer anchors, same shape within `tolerance`. Sharp corners
 * stay corners; only the stretches between them are refitted.
 *
 * Examples:
 *     >>> // await simplifySubpaths(subpaths, 1) → subpaths with fewer points
 *     >>> // a square stays a square: its four corners are kept
 */
export async function simplifySubpaths(subpaths, tolerance) {
  const paper = await getPaper();
  return subpaths.map(sp => {
    const breaks = sharpAnchors(sp);
    if (!breaks.length) {
      const path = toPaper(paper, [sp]).children[0];
      path.flatten(tolerance / 2);
      path.simplify(tolerance);
      return fromPaper(path)[0] ?? sp;
    }
    const n = sp.pts.length;
    const starts = sp.closed ? breaks : [0, ...breaks];
    const ends = sp.closed ? breaks.map((_, i) => breaks[(i + 1) % breaks.length] + (i === breaks.length - 1 ? n : 0)) : [...breaks, n - 1];
    const runs = starts.map((s, i) => {
      const pts = [];
      for (let k = s; k <= ends[i]; k++) pts.push(sp.pts[k % n]);
      return simplifyRun(paper, pts, tolerance);
    });
    const pts = [];
    runs.forEach((run, i) => {
      const prev = runs[(i - 1 + runs.length) % runs.length], last = prev[prev.length - 1], first = run[0];
      const joined = (i === 0 && !sp.closed) ? first : {...first, ix: last.ix, iy: last.iy, k: "corner"};  // a corner: incoming handle from the run before, outgoing from this one
      pts.push(joined, ...run.slice(1, -1));
    });
    if (!sp.closed) pts.push(runs[runs.length - 1][runs[runs.length - 1].length - 1]);
    return {closed: sp.closed, pts};
  });
}
