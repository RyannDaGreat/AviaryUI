/**
 * Export writers: solved sketches to SVG and DXF, kernel bodies to OBJ and binary STL. No I/O here: each returns text or
 * an ArrayBuffer, and the caller saves it with files.js.
 *
 * A solved sketch is {entities} as in model.js with solved point x/y and circle/arc r (solveSketch's result). Points
 * may also reference the built-in origin "O". A body is a kernel body (see kernel/build.js):
 * {id, name, mesh: {vertices: Float32Array [N*3] xyz, normals: Float32Array [N*3] xyz, triangles: Uint32Array [T*3]}}.
 */

import Drawing from "dxf-writer";
import {splineBeziers} from "../sketch/geometry.js";

const DECIMALS = 4;  // 0.1 µm in mm: far below any manufacturing tolerance, keeps the text short
const SVG_STROKE_WIDTH = 0.25;  // mm, the ISO 128 thin line width: visible in print, a hairline for laser cutters
const SVG_MARGIN = 1;  // mm of white space round the drawing so strokes on the bounds are not clipped
const SVG_DASH = "2 1";  // mm dash and gap for construction lines
const DXF_LAYER_GEOMETRY = "SKETCH";
const DXF_LAYER_CONSTRUCTION = "CONSTRUCTION";
const STL_HEADER_BYTES = 80;  // fixed by the binary STL format
const STL_TRIANGLE_BYTES = 50;  // normal + 3 vertices (12 float32) + uint16 attribute count, fixed by the format
const STL_HEADER_TEXT = "Penguin CAD binary STL, millimetres";  // must not start with "solid" (readers take that as ASCII STL)
const ORIGIN = {x: 0, y: 0};  // the built-in point "O" every sketch has (model.js)

/**
 * Pure function. Formats a number for text output: DECIMALS places, trailing zeros dropped, no "-0".
 *
 * @param {number} value
 * @returns {string}
 *
 * @example num(1.23456789) // "1.2346"
 * @example num(-0.00001) // "0"
 * @example num(20) // "20"
 */
export function num(value) {
  const rounded = Number(value.toFixed(DECIMALS));
  return String(rounded === 0 ? 0 : rounded);
}

/**
 * Pure function. A lookup from point id to {x, y} for a solved sketch, including the built-in origin "O".
 * Throws on an unknown id (a broken reference must not export as a stray line to 0,0).
 *
 * @param {Object[]} entities - Solved sketch entities
 * @returns {(id: string) => {x: number, y: number}}
 *
 * @example pointLookup([{id: "p1", type: "point", x: 2, y: 3}])("p1") // {x: 2, y: 3, ...}
 * @example pointLookup([])("O") // {x: 0, y: 0}
 */
export function pointLookup(entities) {
  const points = new Map(entities.filter(e => e.type === "point").map(e => [e.id, e]));
  return id => {
    if (id === "O") return points.get(id) ?? ORIGIN;
    const p = points.get(id);
    if (!p) throw new Error(`Sketch references a missing point "${id}"`);
    return p;
  };
}

/**
 * Pure function. Start angle and counter-clockwise sweep (radians) of a sketch arc, sweep in (0, 2π].
 *
 * @param {{x: number, y: number}} c - Centre
 * @param {{x: number, y: number}} s - Start point
 * @param {{x: number, y: number}} e - End point
 * @returns {{a0: number, sweep: number}}
 *
 * @example arcAngles({x: 0, y: 0}, {x: 1, y: 0}, {x: 0, y: 1}) // {a0: 0, sweep: 1.5707963267948966}
 * @example arcAngles({x: 0, y: 0}, {x: 0, y: 1}, {x: 1, y: 0}).sweep // 4.71238898038469
 */
export function arcAngles(c, s, e) {
  const a0 = Math.atan2(s.y - c.y, s.x - c.x);
  const a1 = Math.atan2(e.y - c.y, e.x - c.x);
  const full = 2 * Math.PI;
  const sweep = ((a1 - a0) % full + full) % full;
  return {a0, sweep: sweep === 0 ? full : sweep};
}

/**
 * Pure function. The exportable curves of a solved sketch in one plain form: lines, circles, arcs (centre, radius,
 * start angle, CCW sweep) and splines (cubic Bézier segments from geometry.js). Points are skipped: a lone point
 * is not a cut or drawn path.
 *
 * @param {{entities: Object[]}} sketch - Solved sketch
 * @param {boolean} [includeConstruction] - Keep construction geometry (flagged construction: true)
 * @returns {Object[]} {type: "line", a, b} | {type: "circle", c, r} | {type: "arc", c, r, a0, sweep} |
 *   {type: "bezier", segments: [[p0, c1, c2, p1], ...]}; each with id and construction
 *
 * @example
 *   const ents = [{id: "a", type: "point", x: 0, y: 0}, {id: "b", type: "point", x: 5, y: 0},
 *                 {id: "l", type: "line", p1: "a", p2: "b"}, {id: "k", type: "circle", c: "O", r: 2, construction: true}];
 *   sketchCurves({entities: ents}) // [{type: "line", id: "l", construction: false, a: {x: 0, ...}, b: {x: 5, ...}}]
 *   sketchCurves({entities: ents}, true).length // 2
 */
export function sketchCurves(sketch, includeConstruction = false) {
  const point = pointLookup(sketch.entities);
  const curves = [];
  for (const e of sketch.entities) {
    const construction = Boolean(e.construction);
    if (e.type === "point" || (construction && !includeConstruction)) continue;
    const base = {id: e.id, construction};
    if (e.type === "line") curves.push({type: "line", ...base, a: point(e.p1), b: point(e.p2)});
    else if (e.type === "circle") curves.push({type: "circle", ...base, c: point(e.c), r: e.r});
    else if (e.type === "arc") {
      const c = point(e.c);
      curves.push({type: "arc", ...base, c, r: e.r, ...arcAngles(c, point(e.s), point(e.e))});
    } else if (e.type === "spline") {
      curves.push({type: "bezier", ...base, segments: splineBeziers(e.pts.map(point), e.closed)});
    } else throw new Error(`Cannot export sketch entity type "${e.type}"`);
  }
  return curves;
}

/**
 * Pure function. Axis-aligned bounds of curves from sketchCurves. Circles and arcs are exact (end points plus the
 * axis extremes inside the sweep); Béziers use their control points, which contain the curve (a slightly loose box).
 *
 * @param {Object[]} curves
 * @returns {{minX: number, minY: number, maxX: number, maxY: number}}
 *
 * @example curvesBounds([{type: "circle", c: {x: 1, y: 1}, r: 2}]) // {minX: -1, minY: -1, maxX: 3, maxY: 3}
 * @example curvesBounds([{type: "arc", c: {x: 0, y: 0}, r: 1, a0: 0, sweep: Math.PI / 2}]) // {minX: ~0, minY: 0, maxX: 1, maxY: 1}
 */
export function curvesBounds(curves) {
  if (curves.length === 0) throw new Error("The sketch has no curves to export");
  const b = {minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity};
  const add = p => {
    b.minX = Math.min(b.minX, p.x); b.minY = Math.min(b.minY, p.y);
    b.maxX = Math.max(b.maxX, p.x); b.maxY = Math.max(b.maxY, p.y);
  };
  const onCircle = (c, r, a) => ({x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a)});
  for (const k of curves) {
    if (k.type === "line") { add(k.a); add(k.b); }
    else if (k.type === "circle") { add({x: k.c.x - k.r, y: k.c.y - k.r}); add({x: k.c.x + k.r, y: k.c.y + k.r}); }
    else if (k.type === "arc") {
      add(onCircle(k.c, k.r, k.a0));
      add(onCircle(k.c, k.r, k.a0 + k.sweep));
      for (let q = 0; q < 4; q++) {
        const a = (q * Math.PI) / 2;
        const into = ((a - k.a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        if (into <= k.sweep) add(onCircle(k.c, k.r, a));
      }
    } else for (const segment of k.segments) segment.forEach(add);
  }
  return b;
}

/**
 * Pure function. SVG path data of one curve with y negated (SVG y points down, sketch y up). Arcs become two
 * arc commands of half the sweep each, so a full-turn arc still draws and the large-arc flag is always 0.
 *
 * @param {Object} curve - From sketchCurves (not a circle)
 * @returns {string}
 *
 * @example svgPathData({type: "line", a: {x: 0, y: 0}, b: {x: 10, y: 5}}) // "M0 0L10 -5"
 * @example svgPathData({type: "arc", c: {x: 0, y: 0}, r: 1, a0: 0, sweep: Math.PI}) // "M1 0A1 1 0 0 0 0 -1A1 1 0 0 0 -1 0"
 */
export function svgPathData(curve) {
  const xy = p => `${num(p.x)} ${num(-p.y)}`;
  if (curve.type === "line") return `M${xy(curve.a)}L${xy(curve.b)}`;
  if (curve.type === "arc") {
    const {c, r, a0, sweep} = curve;
    const at = a => ({x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a)});
    const arc = `A${num(r)} ${num(r)} 0 0 0 `;  // sweep flag 0: counter-clockwise on screen once y is flipped
    return `M${xy(at(a0))}${arc}${xy(at(a0 + sweep / 2))}${arc}${xy(at(a0 + sweep))}`;
  }
  if (curve.type === "bezier") {
    return `M${xy(curve.segments[0][0])}` + curve.segments.map(([, c1, c2, p]) => `C${xy(c1)} ${xy(c2)} ${xy(p)}`).join("");
  }
  throw new Error(`No SVG path for curve type "${curve.type}"`);
}

/**
 * Pure function. A solved sketch as an SVG document in millimetres (1 user unit = 1 mm), the y axis flipped so it
 * looks like the sketch. Arcs are SVG arc commands, splines cubic Béziers. Construction geometry, when included,
 * is dashed in its own group.
 *
 * @param {{entities: Object[]}} solvedSketch
 * @param {{stroke?: string, strokeWidth?: number, includeConstruction?: boolean}} [options]
 *   stroke: line colour (default black); strokeWidth: mm (default 0.25)
 * @returns {string} SVG text
 *
 * @example
 *   const ents = [{id: "c", type: "point", x: 0, y: 0}, {id: "k", type: "circle", c: "c", r: 5}];
 *   sketchToSvg({entities: ents}) // '<?xml ...?>\n<svg ... width="12mm" height="12mm" viewBox="-6 -6 12 12">...<circle cx="0" cy="0" r="5"/>...'
 */
export function sketchToSvg(solvedSketch, {stroke = "#000", strokeWidth = SVG_STROKE_WIDTH, includeConstruction = false} = {}) {
  const curves = sketchCurves(solvedSketch, includeConstruction);
  const {minX, minY, maxX, maxY} = curvesBounds(curves);
  const x = minX - SVG_MARGIN, y = -maxY - SVG_MARGIN;
  const w = maxX - minX + 2 * SVG_MARGIN, h = maxY - minY + 2 * SVG_MARGIN;
  const element = k => k.type === "circle"
    ? `<circle cx="${num(k.c.x)}" cy="${num(-k.c.y)}" r="${num(k.r)}"/>`
    : `<path d="${svgPathData(k)}"/>`;
  const group = (list, attrs) => list.length ? [`  <g${attrs}>`, ...list.map(k => `    ${element(k)}`), "  </g>"] : [];
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${num(w)}mm" height="${num(h)}mm" viewBox="${num(x)} ${num(y)} ${num(w)} ${num(h)}"` +
      ` fill="none" stroke="${stroke}" stroke-width="${num(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round">`,
    ...group(curves.filter(k => !k.construction), ` id="geometry"`),
    ...group(curves.filter(k => k.construction), ` id="construction" stroke-dasharray="${SVG_DASH}"`),
    `</svg>`,
    ``,
  ].join("\n");
}

/**
 * Pure function. Control points and clamped knot vector of the cubic B-spline that equals a chain of cubic Bézier
 * segments exactly (every inner knot has multiplicity 3, so each knot span is one Bézier).
 *
 * @param {{x: number, y: number}[][]} segments - [[p0, c1, c2, p1], ...], each starting where the last ended
 * @returns {{controlPoints: number[][], knots: number[]}} 3n+1 control points, 3n+5 knots for n segments
 *
 * @example
 *   const seg = [{x: 0, y: 0}, {x: 1, y: 1}, {x: 2, y: 1}, {x: 3, y: 0}];
 *   beziersToBspline([seg]) // {controlPoints: [[0, 0], [1, 1], [2, 1], [3, 0]], knots: [0, 0, 0, 0, 1, 1, 1, 1]}
 *   beziersToBspline([seg, seg]).knots // [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2]
 */
export function beziersToBspline(segments) {
  const controlPoints = [[segments[0][0].x, segments[0][0].y]];
  for (const [, c1, c2, p] of segments) controlPoints.push([c1.x, c1.y], [c2.x, c2.y], [p.x, p.y]);
  const n = segments.length;
  const knots = [0, 0, 0, 0];
  for (let i = 1; i < n; i++) knots.push(i, i, i);
  knots.push(n, n, n, n);
  return {controlPoints, knots};
}

/**
 * Near-pure function (dxf-writer numbers entities from a module-global handle counter, so handle values differ
 * between calls; the geometry is deterministic). A solved sketch as DXF text in millimetres: LINE, CIRCLE, ARC and
 * exact cubic SPLINE entities on layer SKETCH; construction geometry on layer CONSTRUCTION (dashed).
 *
 * @param {{entities: Object[]}} solvedSketch
 * @returns {string} DXF text (AutoCAD 2007 format)
 *
 * @example
 *   const ents = [{id: "a", type: "point", x: 0, y: 0}, {id: "b", type: "point", x: 5, y: 0}, {id: "l", type: "line", p1: "a", p2: "b"}];
 *   sketchToDxf({entities: ents}) // "0\nSECTION\n2\nHEADER\n...0\nLINE\n...8\nSKETCH\n10\n0\n20\n0\n...11\n5\n...EOF"
 */
export function sketchToDxf(solvedSketch) {
  const curves = sketchCurves(solvedSketch, true);
  if (curves.length === 0) throw new Error("The sketch has no curves to export");
  const dxf = new Drawing();
  dxf.setUnits("Millimeters");
  dxf.addLayer(DXF_LAYER_GEOMETRY, Drawing.ACI.WHITE, "CONTINUOUS");
  dxf.addLayer(DXF_LAYER_CONSTRUCTION, Drawing.ACI.CYAN, "DASHED");
  const degrees = radians => (radians * 180) / Math.PI;
  for (const k of curves) {
    dxf.setActiveLayer(k.construction ? DXF_LAYER_CONSTRUCTION : DXF_LAYER_GEOMETRY);
    if (k.type === "line") dxf.drawLine(k.a.x, k.a.y, k.b.x, k.b.y);
    else if (k.type === "circle") dxf.drawCircle(k.c.x, k.c.y, k.r);
    else if (k.type === "arc") dxf.drawArc(k.c.x, k.c.y, k.r, degrees(k.a0), degrees(k.a0 + k.sweep));
    else {
      const {controlPoints, knots} = beziersToBspline(k.segments);
      dxf.drawSpline(controlPoints, 3, knots);
    }
  }
  return dxf.toDxfString();
}

/**
 * Pure function. Checks a kernel mesh is well formed; throws naming the body if not (a bad index would write a
 * broken face reference in OBJ or NaN coordinates in STL).
 *
 * @param {Object} body - {id, mesh: {vertices: Float32Array [N*3], normals: Float32Array [N*3], triangles: Uint32Array [T*3]}}
 * @returns {Object} the same body
 *
 * @example checkMesh({id: "b", mesh: {vertices: new Float32Array(9), normals: new Float32Array(9), triangles: new Uint32Array([0, 1, 2])}}).id // "b"
 * @example // checkMesh({id: "b", mesh: {..., triangles: [0, 1, 7]}}) throws Error('Body "b" mesh: triangle index 7 is past its 3 vertices')
 */
export function checkMesh(body) {
  const {vertices, normals, triangles} = body.mesh ?? {};
  if (!vertices || !normals || !triangles) throw new Error(`Body "${body.id}" has no mesh`);
  if (vertices.length % 3 || triangles.length % 3) throw new Error(`Body "${body.id}" mesh arrays are not whole xyz triples`);
  if (normals.length !== vertices.length) throw new Error(`Body "${body.id}" mesh has ${normals.length / 3} normals for ${vertices.length / 3} vertices`);
  const count = vertices.length / 3;
  for (const i of triangles) if (i >= count) throw new Error(`Body "${body.id}" mesh: triangle index ${i} is past its ${count} vertices`);
  return body;
}

/**
 * Pure function. Kernel bodies as Wavefront OBJ text: one "o" per body (named by body name, else id), then its
 * vertices (v), vertex normals (vn) and triangles (f v//vn, 1-based indices running across bodies). Millimetres.
 *
 * @param {Object[]} bodies - Kernel bodies with mesh {vertices: Float32Array [N*3], normals: Float32Array [N*3], triangles: Uint32Array [T*3]}
 * @returns {string}
 *
 * @example
 *   const mesh = {vertices: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), triangles: new Uint32Array([0, 1, 2])};
 *   bodiesToObj([{id: "b1", name: "Plate", mesh}]) // "# Penguin CAD OBJ, millimetres\no Plate\nv 0 0 0\nv 1 0 0\nv 0 1 0\nvn 0 0 1\nvn 0 0 1\nvn 0 0 1\nf 1//1 2//2 3//3\n"
 */
export function bodiesToObj(bodies) {
  if (bodies.length === 0) throw new Error("There are no bodies to export");
  const lines = ["# Penguin CAD OBJ, millimetres"];
  let offset = 1;  // OBJ indices are 1-based and global to the file
  for (const body of bodies) {
    const {vertices, normals, triangles} = checkMesh(body).mesh;
    lines.push(`o ${(body.name || body.id).replace(/\s+/g, "_")}`);  // OBJ names end at whitespace in many readers
    for (let i = 0; i < vertices.length; i += 3) lines.push(`v ${num(vertices[i])} ${num(vertices[i + 1])} ${num(vertices[i + 2])}`);
    for (let i = 0; i < normals.length; i += 3) lines.push(`vn ${num(normals[i])} ${num(normals[i + 1])} ${num(normals[i + 2])}`);
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = [triangles[i] + offset, triangles[i + 1] + offset, triangles[i + 2] + offset];
      lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
    }
    offset += vertices.length / 3;
  }
  return lines.join("\n") + "\n";
}

/**
 * Pure function. Unit normal of triangle abc by the right-hand rule, or [0, 0, 0] for a zero-area triangle (the STL
 * convention for "no normal": readers recompute it).
 *
 * @param {ArrayLike<number>} v - Vertices [N*3] xyz
 * @param {number} a - Vertex index
 * @param {number} b
 * @param {number} c
 * @returns {number[]} [nx, ny, nz]
 *
 * @example triangleNormal([0, 0, 0, 1, 0, 0, 0, 1, 0], 0, 1, 2) // [0, 0, 1]
 * @example triangleNormal([0, 0, 0, 1, 0, 0, 2, 0, 0], 0, 1, 2) // [0, 0, 0]
 */
export function triangleNormal(v, a, b, c) {
  const ux = v[3 * b] - v[3 * a], uy = v[3 * b + 1] - v[3 * a + 1], uz = v[3 * b + 2] - v[3 * a + 2];
  const wx = v[3 * c] - v[3 * a], wy = v[3 * c + 1] - v[3 * a + 1], wz = v[3 * c + 2] - v[3 * a + 2];
  const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
  const length = Math.hypot(...n);
  return length === 0 ? [0, 0, 0] : n.map(k => k / length);
}

/**
 * Pure function. Kernel bodies as one binary STL (all bodies' triangles in one solid; facet normals from the
 * triangle winding). Millimetres. The fallback when the kernel is busy and cannot run its own exporter.
 *
 * @param {Object[]} bodies - Kernel bodies with mesh {vertices: Float32Array [N*3], normals: Float32Array [N*3], triangles: Uint32Array [T*3]}
 * @returns {ArrayBuffer} 84 + 50·T bytes
 *
 * @example
 *   const mesh = {vertices: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normals: new Float32Array(9), triangles: new Uint32Array([0, 1, 2])};
 *   bodiesToStl([{id: "b1", mesh}]).byteLength // 134
 *   new DataView(bodiesToStl([{id: "b1", mesh}])).getUint32(80, true) // 1
 */
export function bodiesToStl(bodies) {
  if (bodies.length === 0) throw new Error("There are no bodies to export");
  const meshes = bodies.map(body => checkMesh(body).mesh);
  const count = meshes.reduce((sum, m) => sum + m.triangles.length / 3, 0);
  const buffer = new ArrayBuffer(STL_HEADER_BYTES + 4 + STL_TRIANGLE_BYTES * count);
  const view = new DataView(buffer);
  new Uint8Array(buffer, 0, STL_HEADER_BYTES).set(new TextEncoder().encode(STL_HEADER_TEXT));
  view.setUint32(STL_HEADER_BYTES, count, true);
  let at = STL_HEADER_BYTES + 4;
  const put = value => { view.setFloat32(at, value, true); at += 4; };
  for (const {vertices: v, triangles} of meshes) {
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i], b = triangles[i + 1], c = triangles[i + 2];
      triangleNormal(v, a, b, c).forEach(put);
      for (const k of [a, b, c]) { put(v[3 * k]); put(v[3 * k + 1]); put(v[3 * k + 2]); }
      at += 2;  // attribute byte count: 0
    }
  }
  return buffer;
}
