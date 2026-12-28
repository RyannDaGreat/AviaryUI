/**
 * Infill pattern generators. Each returns open polylines (Float64Array of interleaved x, y in mm) covering a bounding box;
 * the caller clips them to the region. Patterns are anchored to the bed origin, so consecutive layers line up.
 */

const DEG = Math.PI / 180;
/** Lines run a little past the box so rotated boxes are always covered. */
const LINE_MARGIN_MM = 1;
const SQRT3 = Math.sqrt(3);
/** Triangle pattern directions are 60 degrees apart (three line families meeting in points). */
const TRIANGLE_STEP_DEG = 60;
/** Gyroid: marching-squares samples per period. Fewer looks faceted, more costs time. */
const GYROID_SAMPLES_PER_PERIOD = 10;
/**
 * Gyroid: average length of the zero contour of one z-slice per mm2, times the period (measured numerically, see
 * agents/.scratchpad/slicer/gyroid_k.mjs). Period = lineWidth * K / density gives the requested volume fraction.
 */
const GYROID_LENGTH_PER_AREA_TIMES_PERIOD = 2.44;
const TWO_PI = 2 * Math.PI;

/**
 * Pure function. Parallel lines covering a box, at a given direction, anchored so that line k sits at k * spacing from the origin.
 * @param {{minX, minY, maxX, maxY}} box mm
 * @param {number} angleDeg direction of the lines (0 = along +X)
 * @param {number} spacingMm distance between lines
 * @returns {Float64Array[]} two-point polylines
 * @example parallelLines({minX: 0, minY: 0, maxX: 10, maxY: 10}, 0, 5).length // 3 (y = 0, 5, 10)
 */
export function parallelLines(box, angleDeg, spacingMm) {
  const c = Math.cos(angleDeg * DEG), s = Math.sin(angleDeg * DEG);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [x, y] of [[box.minX, box.minY], [box.maxX, box.minY], [box.minX, box.maxY], [box.maxX, box.maxY]]) {
    const u = x * c + y * s, v = -x * s + y * c;
    minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
  }
  const lines = [];
  for (let k = Math.ceil((minV - LINE_MARGIN_MM) / spacingMm); k * spacingMm <= maxV + LINE_MARGIN_MM; k++) {
    const v = k * spacingMm, u0 = minU - LINE_MARGIN_MM, u1 = maxU + LINE_MARGIN_MM;
    lines.push(Float64Array.of(u0 * c - v * s, u0 * s + v * c, u1 * c - v * s, u1 * s + v * c));
  }
  return lines;
}

/**
 * Pure function. Honeycomb (regular hexagons, pointy top before rotation) as zigzag rows plus vertical connectors.
 * @param {{minX, minY, maxX, maxY}} box mm
 * @param {number} angleDeg pattern rotation
 * @param {number} edgeMm hexagon edge length
 * @returns {Float64Array[]} polylines
 * @example honeycomb({minX: 0, minY: 0, maxX: 10, maxY: 10}, 0, 2).length > 0 // true
 */
export function honeycomb(box, angleDeg, edgeMm) {
  const c = Math.cos(angleDeg * DEG), s = Math.sin(angleDeg * DEG);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [x, y] of [[box.minX, box.minY], [box.maxX, box.minY], [box.minX, box.maxY], [box.maxX, box.maxY]]) {
    const u = x * c + y * s, v = -x * s + y * c;
    minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
  }
  const period = SQRT3 * edgeMm, rowStep = 1.5 * edgeMm, rise = edgeMm / 2;
  const toWorld = (u, v) => [u * c - v * s, u * s + v * c];
  const lines = [];
  const rowMin = Math.floor((minV - edgeMm) / rowStep), rowMax = Math.ceil((maxV + edgeMm) / rowStep);
  for (let row = rowMin; row <= rowMax; row++) {
    const y = row * rowStep;
    const shift = (row & 1) * period / 2; // odd rows are shifted by half a period (valleys sit under the previous row's peaks)
    const first = Math.floor((minU - shift) / period) - 1, last = Math.ceil((maxU - shift) / period) + 1;
    const zig = [];
    for (let m = first; m <= last; m++) {
      const valleyX = shift + m * period;
      zig.push(...toWorld(valleyX, y), ...toWorld(valleyX + period / 2, y + rise));
      lines.push(Float64Array.from([...toWorld(valleyX + period / 2, y + rise), ...toWorld(valleyX + period / 2, y + rowStep)]));
    }
    zig.push(...toWorld(shift + (last + 1) * period, y));
    lines.push(Float64Array.from(zig));
  }
  return lines;
}

/**
 * Pure function. Gyroid slice: zero contour of sin x cos y + sin y cos z + sin z cos x at height z, by marching squares,
 * chained into polylines.
 * @param {{minX, minY, maxX, maxY}} box mm
 * @param {number} periodMm length of one gyroid period
 * @param {number} zMm height of the layer
 * @returns {Float64Array[]} polylines
 * @example gyroid({minX: 0, minY: 0, maxX: 20, maxY: 20}, 5, 0.2).length > 0 // true
 */
export function gyroid(box, periodMm, zMm) {
  const cell = periodMm / GYROID_SAMPLES_PER_PERIOD;
  const k = TWO_PI / periodMm;
  const i0 = Math.floor((box.minX - LINE_MARGIN_MM) / cell), j0 = Math.floor((box.minY - LINE_MARGIN_MM) / cell);
  const nx = Math.ceil((box.maxX + LINE_MARGIN_MM) / cell) - i0 + 1, ny = Math.ceil((box.maxY + LINE_MARGIN_MM) / cell) - j0 + 1;
  const sinZ = Math.sin(k * zMm), cosZ = Math.cos(k * zMm);
  const sinX = new Float64Array(nx), cosX = new Float64Array(nx), sinY = new Float64Array(ny), cosY = new Float64Array(ny);
  for (let i = 0; i < nx; i++) { sinX[i] = Math.sin(k * (i0 + i) * cell); cosX[i] = Math.cos(k * (i0 + i) * cell); }
  for (let j = 0; j < ny; j++) { sinY[j] = Math.sin(k * (j0 + j) * cell); cosY[j] = Math.cos(k * (j0 + j) * cell); }
  const value = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    value[j * nx + i] = sinX[i] * cosY[j] + sinY[j] * cosZ + sinZ * cosX[i];
  }
  // Edge ids: horizontal edge at node (i, j) = 2 * (j * nx + i), vertical edge = that + 1.
  const edgeId = (i, j, vertical) => 2 * (j * nx + i) + (vertical ? 1 : 0);
  const cellEdge = [(i, j) => edgeId(i, j, false), (i, j) => edgeId(i + 1, j, true), (i, j) => edgeId(i, j + 1, false), (i, j) => edgeId(i, j, true)];
  const crossing = id => {
    const vertical = id & 1, node = id >> 1, i = node % nx, j = (node - i) / nx;
    const a = value[node], b = value[vertical ? node + nx : node + 1];
    const t = a / (a - b);
    return [(i0 + i + (vertical ? 0 : t)) * cell, (j0 + j + (vertical ? t : 0)) * cell];
  };
  // Segment pairs (edge a, edge b) per marching squares case; edges: 0 bottom, 1 right, 2 top, 3 left.
  const CASES = [[], [[3, 0]], [[0, 1]], [[3, 1]], [[1, 2]], null, [[0, 2]], [[3, 2]], [[3, 2]], [[0, 2]], null, [[1, 2]], [[3, 1]], [[0, 1]], [[3, 0]], []];
  const adjacency = new Map();
  const link = (a, b) => {
    for (const [p, q] of [[a, b], [b, a]]) { const l = adjacency.get(p); if (l) l.push(q); else adjacency.set(p, [q]); }
  };
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const v00 = value[j * nx + i], v10 = value[j * nx + i + 1], v11 = value[(j + 1) * nx + i + 1], v01 = value[(j + 1) * nx + i];
    const code = (v00 > 0 ? 1 : 0) | (v10 > 0 ? 2 : 0) | (v11 > 0 ? 4 : 0) | (v01 > 0 ? 8 : 0);
    let segs = CASES[code];
    if (segs === null) { // saddle: the centre value decides which diagonal stays connected
      const centreAbove = v00 + v10 + v11 + v01 > 0;
      segs = (code === 5) === centreAbove ? [[0, 1], [2, 3]] : [[3, 0], [1, 2]];
    }
    for (const [ea, eb] of segs) link(cellEdge[ea](i, j), cellEdge[eb](i, j));
  }
  return chainAdjacency(adjacency, crossing);
}

/**
 * Near-pure function (consumes `adjacency`). Walks an undirected graph whose nodes have degree 1 or 2 into polylines.
 * @param {Map<number, number[]>} adjacency node -> neighbours
 * @param {(id: number) => number[]} position node -> [x, y]
 * @returns {Float64Array[]} polylines (closed ones repeat their first point)
 */
function chainAdjacency(adjacency, position) {
  const visited = new Set();
  const lines = [];
  const walk = start => {
    const pts = [];
    let prev = -1, cur = start;
    for (;;) {
      visited.add(cur);
      pts.push(...position(cur));
      const next = adjacency.get(cur).find(n => n !== prev && !visited.has(n));
      if (next === undefined) {
        if (adjacency.get(cur).includes(start) && pts.length > 4 && cur !== start && prev !== start) pts.push(...position(start));
        break;
      }
      prev = cur; cur = next;
    }
    lines.push(Float64Array.from(pts));
  };
  for (const [node, nbrs] of adjacency) if (nbrs.length === 1 && !visited.has(node)) walk(node); // open chains first
  for (const node of adjacency.keys()) if (!visited.has(node)) walk(node);
  return lines;
}

/**
 * Pure function. Infill polylines of the named pattern covering a box.
 * @param {object} p
 * @param {"lines"|"grid"|"triangles"|"honeycomb"|"gyroid"} p.pattern
 * @param {{minX, minY, maxX, maxY}} p.box mm
 * @param {number} p.density 0..1 (fraction of the area that is plastic)
 * @param {number} p.lineWidth mm
 * @param {number} p.angleDeg base direction
 * @param {number} p.layerIndex counts printed layers (lines alternate direction per layer)
 * @param {number} p.z layer height in model space (gyroid is a function of z)
 * @returns {Float64Array[]} polylines, to be clipped by the caller
 * @example infillPolylines({pattern: "grid", box, density: 0.2, lineWidth: 0.44, angleDeg: 45, layerIndex: 0, z: 0.2}).length > 0 // true
 */
export function infillPolylines({pattern, box, density, lineWidth, angleDeg, layerIndex, z}) {
  const spacing = lineWidth / density;
  switch (pattern) {
    case "lines": return parallelLines(box, angleDeg + 90 * (layerIndex & 1), spacing);
    case "grid": return [angleDeg, angleDeg + 90].flatMap(a => parallelLines(box, a, spacing * 2));
    case "triangles": return [0, 1, 2].flatMap(n => parallelLines(box, angleDeg + n * TRIANGLE_STEP_DEG, spacing * 3));
    case "honeycomb": return honeycomb(box, angleDeg, 2 * lineWidth / (SQRT3 * density));
    case "gyroid": return gyroid(box, lineWidth * GYROID_LENGTH_PER_AREA_TIMES_PERIOD / density, z);
    default: throw new Error("Unknown infill pattern: " + pattern);
  }
}
