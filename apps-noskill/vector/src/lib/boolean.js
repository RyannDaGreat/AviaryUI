// Boolean path operations via paper.js (curve preserving), plus pencil simplification.
import paper from 'paper/dist/paper-core.js';
import { nodeSubs, subsToD, subsFromD, segCount } from './geom.js';
import { clone } from './util.js';
import { mkNode } from './model.js';

let ready = false;
function init() {
  if (ready) return;
  paper.setup(new paper.Size(64, 64));
  ready = true;
}

function toPaper(n) {
  const subs = nodeSubs(n);
  const d = subsToD(subs);
  const cp = new paper.CompoundPath({ pathData: d, insert: false });
  cp.fillRule = n.rule === 'evenodd' ? 'evenodd' : 'nonzero';
  return cp;
}

export const BOOL_OPS = ['unite', 'subtract', 'intersect', 'exclude'];

// nodes: bottom→top. Returns a new path node (style from bottom-most) or null.
export function booleanOp(nodes, op) {
  init();
  const list = nodes.filter((n) => n.type !== 'text' && n.type !== 'group' && nodeSubs(n));
  if (list.length < 2) return null;
  let acc = toPaper(list[0]);
  for (let i = 1; i < list.length; i++) {
    const other = toPaper(list[i]);
    const res = acc[op](other, { insert: false });
    acc.remove(); other.remove();
    acc = res;
  }
  const d = acc.pathData;
  acc.remove();
  const subs = subsFromD(d || '');
  if (!subs.length) return { empty: true };
  const base = list[0];
  const node = mkNode('path', {
    subs,
    rule: 'nonzero',
    fill: clone(base.fill ?? null),
    stroke: clone(base.stroke ?? null),
    opacity: base.opacity ?? 1,
    name: ({ unite: 'Union', subtract: 'Subtract', intersect: 'Intersect', exclude: 'Exclude' })[op],
  });
  if (base.blend) node.blend = base.blend;
  if (base.shadow) node.shadow = clone(base.shadow);
  return node;
}

// Pencil: fit smooth beziers through freehand points. tolerance in world units.
export function simplifyPoints(points, tolerance, closed = false) {
  init();
  const p = new paper.Path({ insert: false });
  for (const [x, y] of points) p.add(new paper.Point(x, y));
  if (closed) p.closed = true;
  p.simplify(tolerance);
  const pts = p.segments.map((s) => ({
    x: s.point.x, y: s.point.y,
    ix: s.handleIn.x, iy: s.handleIn.y, ox: s.handleOut.x, oy: s.handleOut.y,
  }));
  p.remove();
  return { closed, pts };
}

// Round all corners of a sub by a radius (used by "Round corners")
export function smoothPathData(d) {
  init();
  const p = new paper.CompoundPath({ pathData: d, insert: false });
  p.smooth({ type: 'catmull-rom' });
  const out = p.pathData;
  p.remove();
  return out;
}
export { segCount };
