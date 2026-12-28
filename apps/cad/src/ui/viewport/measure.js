/**
 * Pure measurement of picked entities. An item is what the user clicked in measure mode:
 *
 *   {kind: "vertex", bodyId, point}                     a vertex (edge end) or any picked point
 *   {kind: "edge", bodyId, edgeId, point, info}         info = kernel edgeInfo entry (kind, length, start, end, center, radius, tangent…)
 *   {kind: "face", bodyId, faceId, point, normal, info} info = kernel faces entry (kind, area, normal, origin, center, radius…)
 *
 * measureItems(items) returns {items, text, value, unit, lines, label}: `lines` are [a, b] world point pairs for
 * dimension lines and `label` the world point where the text goes.
 */

const PARALLEL_DOT = 0.99995;  // |cos| above this counts as parallel (about 0.6°: picking noise, not design intent)
const DIGITS = 2;  // mm and degrees shown to 0.01

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => Math.sqrt(dot(a, a));
const unit = (a) => scale(a, 1 / norm(a));
const mid = (a, b) => scale(add(a, b), 0.5);

/**
 * Pure function. A number for display with fixed decimals.
 *
 * @param {number} value
 * @returns {string}
 *
 * @example fmt(12.3456) // "12.35"
 * @example fmt(-0.001) // "0.00"
 */
export function fmt(value) {
  const text = value.toFixed(DIGITS);
  return /^-0\.0*$/.test(text) ? text.slice(1) : text;
}

/**
 * Pure function. Angle in degrees between two directions, folded to 0..90 (lines and planes have no sign).
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number}
 *
 * @example lineAngle([1, 0, 0], [1, 1, 0]) // 45
 * @example lineAngle([1, 0, 0], [-1, 0, 0]) // 0
 */
export function lineAngle(a, b) {
  const c = Math.min(1, Math.abs(dot(unit(a), unit(b))));
  return (Math.acos(c) * 180) / Math.PI;
}

/**
 * Pure function. Closest point to p on the infinite line through o with direction d.
 *
 * @param {number[]} p
 * @param {number[]} o
 * @param {number[]} d
 * @returns {number[]}
 *
 * @example closestOnLine([3, 4, 0], [0, 0, 0], [1, 0, 0]) // [3, 0, 0]
 */
export function closestOnLine(p, o, d) {
  const u = unit(d);
  return add(o, scale(u, dot(sub(p, o), u)));
}

/**
 * Pure function. Closest point to p on the plane through o with normal n.
 *
 * @param {number[]} p
 * @param {number[]} o
 * @param {number[]} n
 * @returns {number[]}
 *
 * @example closestOnPlane([1, 2, 7], [0, 0, 5], [0, 0, 1]) // [1, 2, 5]
 */
export function closestOnPlane(p, o, n) {
  const u = unit(n);
  return sub(p, scale(u, dot(sub(p, o), u)));
}

/** Pure function. Is this item a straight edge? @param {Object} item @returns {boolean} @example isLine({kind: "edge", info: {kind: "line"}}) // true */
const isLine = (item) => item.kind === "edge" && item.info?.kind === "line";
/** Pure function. Is this item a planar face? @param {Object} item @returns {boolean} @example isPlane({kind: "face", info: {kind: "plane"}}) // true */
const isPlane = (item) => item.kind === "face" && item.info?.kind === "plane" && !!item.info.normal;
/** Pure function. Direction of a line edge. @param {Object} item @returns {number[]} @example lineDir({info: {start: [0,0,0], end: [2,0,0]}}) // [2, 0, 0] */
const lineDir = (item) => item.info.tangent ?? sub(item.info.end, item.info.start);
/** Pure function. A point on a planar face. @param {Object} item @returns {number[]} @example planePoint({point: [1, 2, 3], info: {}}) // [1, 2, 3] */
const planePoint = (item) => item.info.origin ?? item.info.center ?? item.point;

/**
 * Pure function. Measures one item.
 *
 * @param {Object} item
 * @returns {{text: string, value: number|null, unit: string, lines: number[][][], label: number[]}}
 *
 * @example measureOne({kind: "edge", point: [5, 0, 0], info: {kind: "line", length: 10, start: [0, 0, 0], end: [10, 0, 0]}}).text // "Length 10.00 mm"
 * @example measureOne({kind: "edge", point: [5, 0, 0], info: {kind: "circle", length: 31.42, radius: 5, center: [0, 0, 0]}}).text // "R 5.00 mm · Ø 10.00 mm"
 * @example measureOne({kind: "face", point: [0, 0, 0], info: {kind: "plane", area: 200}}).text // "Area 200.00 mm²"
 */
export function measureOne(item) {
  if (item.kind === "vertex") {
    const [x, y, z] = item.point;
    return {text: `X ${fmt(x)} · Y ${fmt(y)} · Z ${fmt(z)}`, value: null, unit: "mm", lines: [], label: item.point};
  }
  if (item.kind === "edge") {
    const info = item.info ?? {};
    if ((info.kind === "circle") && info.radius) {
      return {text: `R ${fmt(info.radius)} mm · Ø ${fmt(2 * info.radius)} mm`, value: info.radius, unit: "mm",
        lines: info.center ? [[info.center, item.point]] : [], label: item.point};
    }
    return {text: `Length ${fmt(info.length)} mm`, value: info.length, unit: "mm", lines: [], label: info.midpoint ?? item.point};
  }
  const info = item.info ?? {};
  const radius = info.radius ? ` · R ${fmt(info.radius)} mm` : "";
  return {text: `Area ${fmt(info.area)} mm²${radius}`, value: info.area, unit: "mm²", lines: [], label: item.point};
}

/**
 * Pure function. Measures two items: the most meaningful relation between them (parallel distance, angle, point
 * distance with components).
 *
 * @param {Object} a
 * @param {Object} b
 * @returns {{text: string, value: number, unit: string, lines: number[][][], label: number[]}}
 *
 * @example measureTwo({kind: "vertex", point: [0, 0, 0]}, {kind: "vertex", point: [3, 4, 0]}).text
 *   // "Distance 5.00 mm · dX 3.00 · dY 4.00 · dZ 0.00"
 * @example measureTwo({kind: "face", point: [0, 0, 0], info: {kind: "plane", normal: [0, 0, 1]}},
 *                     {kind: "face", point: [5, 5, 10], info: {kind: "plane", normal: [0, 0, -1]}}).text // "Distance 10.00 mm"
 * @example measureTwo({kind: "face", point: [0, 0, 0], info: {kind: "plane", normal: [0, 0, 1]}},
 *                     {kind: "face", point: [5, 0, 5], info: {kind: "plane", normal: [1, 0, 0]}}).text // "Angle 90.00°"
 */
export function measureTwo(a, b) {
  const distance = (p, q, extra = "") => ({text: `Distance ${fmt(norm(sub(q, p)))} mm${extra}`, value: norm(sub(q, p)),
    unit: "mm", lines: [[p, q]], label: mid(p, q)});
  const angle = (u, v, at) => ({text: `Angle ${fmt(lineAngle(u, v))}°`, value: lineAngle(u, v), unit: "°", lines: [], label: at});
  if (isPlane(a) && isPlane(b)) {
    const [na, nb] = [a.info.normal, b.info.normal];
    if (Math.abs(dot(unit(na), unit(nb))) < PARALLEL_DOT) return angle(na, nb, mid(a.point, b.point));
    return distance(a.point, closestOnPlane(a.point, planePoint(b), nb));
  }
  if (isLine(a) && isLine(b)) {
    const [da, db] = [lineDir(a), lineDir(b)];
    if (Math.abs(dot(unit(da), unit(db))) < PARALLEL_DOT) return angle(da, db, mid(a.point, b.point));
    return distance(a.point, closestOnLine(a.point, b.info.start, db));
  }
  const [line, other] = isLine(a) ? [a, b] : isLine(b) ? [b, a] : [null, null];
  if (line && isPlane(other)) {
    const d = lineDir(line), n = other.info.normal;
    if (Math.abs(dot(unit(d), unit(n))) > 1 - PARALLEL_DOT) return {...angle(d, n, mid(line.point, other.point)),
      text: `Angle ${fmt(90 - lineAngle(d, n))}°`, value: 90 - lineAngle(d, n)};
    return distance(line.point, closestOnPlane(line.point, planePoint(other), n));
  }
  if (line && other.kind === "vertex") return distance(other.point, closestOnLine(other.point, line.info.start, lineDir(line)));
  const [plane, vertex] = isPlane(a) ? [a, b] : isPlane(b) ? [b, a] : [null, null];
  if (plane && vertex.kind === "vertex") return distance(vertex.point, closestOnPlane(vertex.point, planePoint(plane), plane.info.normal));
  const [dx, dy, dz] = sub(b.point, a.point);
  return distance(a.point, b.point, ` · dX ${fmt(dx)} · dY ${fmt(dy)} · dZ ${fmt(dz)}`);
}

/**
 * Pure function. The measure result for 0, 1 or 2 items (what onmeasure reports).
 *
 * @param {Object[]} items
 * @returns {{items: Object[], text: string, value: number|null, unit?: string, lines: number[][][], label: number[]|null}}
 *
 * @example measureItems([]).text // ""
 * @example measureItems([{kind: "vertex", point: [1, 2, 3]}]).text // "X 1.00 · Y 2.00 · Z 3.00"
 */
export function measureItems(items) {
  if (!items.length) return {items, text: "", value: null, lines: [], label: null};
  const result = items.length === 1 ? measureOne(items[0]) : measureTwo(items[0], items[1]);
  return {items, ...result};
}
