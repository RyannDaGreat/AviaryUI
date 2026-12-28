// Declarative builders used by the demo documents (pure, Node-safe).
//
// Colours: '#rrggbb' strings, or paints made with lin()/rad()/solid().
// Common opts for every shape:
//   fill, stroke ('#hex' or paint), sw (stroke width), cap, join, miter, dash:[..], dashOffset, start, end (arrowheads:
//   'arrow'|'open'|'circle'|'square'|'diamond'|'bar'), as (arrow scale), opacity, blend ('multiply'..), rot (degrees),
//   name, shadow:{dx,dy,b,c,a}, blur, rule ('evenodd'), locked, visible.
import { mkNode, mkLayer, mkArtboard, solid, linear, radial, mkStroke, resetNames } from './model.js';
import { subsFromD, transformSubs, mRotate, P } from './geom.js';

export { solid };
const paint = (p) => (p == null ? null : typeof p === 'string' ? solid(p) : p);

/** linear gradient: lin(['#f00','#00f'], angleDegrees=90 (0 = left→right... see below)).
 *  angle in degrees: 0 = left→right, 90 = top→bottom. Stops may be '#hex', [offset,'#hex',alpha] or {o,c,a}. */
export function lin(stops, angle = 0) {
  const a = (angle * Math.PI) / 180;
  const dx = Math.cos(a) / 2, dy = Math.sin(a) / 2;
  return linear(stops, 0.5 - dx, 0.5 - dy, 0.5 + dx, 0.5 + dy);
}
/** radial gradient in bounding-box units; cx,cy,r default centre / 0.5 */
export function rad(stops, cx = 0.5, cy = 0.5, r = 0.5, fx = cx, fy = cy) {
  return radial(stops, cx, cy, r, fx, fy);
}

function style(o) {
  const s = {};
  if ('fill' in o) s.fill = paint(o.fill); else s.fill = null;
  if (o.stroke) {
    s.stroke = mkStroke(paint(o.stroke), o.sw ?? 1, {
      cap: o.cap || 'butt', join: o.join || 'miter', miter: o.miter ?? 4, dash: o.dash || [], dashOffset: o.dashOffset || 0,
      start: o.start || 'none', end: o.end || 'none', as: o.as || 1,
    });
  } else s.stroke = null;
  if (o.opacity != null) s.opacity = o.opacity;
  if (o.blend) s.blend = o.blend;
  if (o.shadow) s.shadow = { dx: 0, dy: 4, b: 8, c: '#000000', a: 0.35, ...o.shadow };
  if (o.blur) s.blur = o.blur;
  if (o.rule) s.rule = o.rule;
  if (o.locked) s.locked = true;
  if (o.visible === false) s.visible = false;
  if (o.name) s.name = o.name;
  return s;
}

export const rect = (x, y, w, h, o = {}) => mkNode('rect', { x, y, w, h, r: o.r || 0, rot: o.rot || 0, ...style(o) });
export const ellipse = (cx, cy, rx, ry, o = {}) => mkNode('ellipse', { x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2, rot: o.rot || 0, ...style(o) });
export const circle = (cx, cy, r, o = {}) => ellipse(cx, cy, r, r, o);
export const polygon = (cx, cy, r, sides, o = {}) => mkNode('polygon', { x: cx - r, y: cy - r, w: r * 2, h: r * 2, sides, rot: o.rot || 0, ...style(o) });
export const star = (cx, cy, r, points = 5, inner = 0.5, o = {}) => mkNode('star', { x: cx - r, y: cy - r, w: r * 2, h: r * 2, points, inner, rot: o.rot || 0, ...style(o) });
/** path from SVG path data in world coordinates (M L H V C S Q T A Z, absolute or relative) */
export function path(d, o = {}) {
  let subs = subsFromD(d);
  if (o.rot) {
    const xs = subs.flatMap((s) => s.pts.map((p) => p.x)), ys = subs.flatMap((s) => s.pts.map((p) => p.y));
    subs = transformSubs(subs, mRotate(o.rot, (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2));
  }
  return mkNode('path', { subs, ...style(o) });
}
/** polyline / polygon from [[x,y],...] points */
export function poly(points, closed = true, o = {}) {
  return mkNode('path', { subs: [{ closed, pts: points.map(([x, y]) => P(x, y)) }], ...style(o) });
}
export const line = (x1, y1, x2, y2, o = {}) => poly([[x1, y1], [x2, y2]], false, { ...o, fill: undefined });
/** text: (string, x, y baseline-left, opts {font,size,weight,italic,align:'left|center|right',ls,lh, onPath:'M..d', offset:0..1}) */
export function text(str, x, y, o = {}) {
  const n = mkNode('text', {
    text: str, x, y, font: o.font || 'Inter', size: o.size || 24, weight: o.weight || 400, italic: !!o.italic,
    align: o.align || 'left', ls: o.ls || 0, lh: o.lh || 1.2, rot: o.rot || 0, offset: o.offset || 0,
    tpath: o.onPath ? subsFromD(o.onPath) : null,
    ...style({ fill: '#000000', ...o }),
  });
  return n;
}
export const group = (children, o = {}) => mkNode('group', { children, ...(o.name ? { name: o.name } : {}), ...(o.opacity != null ? { opacity: o.opacity } : {}), ...(o.blend ? { blend: o.blend } : {}), ...(o.clip ? { clip: true } : {}), ...(o.shadow ? { shadow: { dx: 0, dy: 4, b: 8, c: '#000000', a: 0.35, ...o.shadow } } : {}), ...(o.blur ? { blur: o.blur } : {}) });
/** clip group: the LAST child is the clipping shape; the others are clipped by it */
export const clipGroup = (children, clipShape, o = {}) => group([...children, clipShape], { ...o, clip: true });
export const layer = (name, children = []) => { const l = mkLayer(name); l.children = children; return l; };
export const artboard = (name, x, y, w, h, bg = '#ffffff') => mkArtboard(name, x, y, w, h, bg);
export function doc(name, artboards, layers) {
  return { v: 1, name, artboards, layers };
}
export { resetNames };
