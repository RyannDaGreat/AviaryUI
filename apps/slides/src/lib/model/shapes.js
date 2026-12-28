/**
 * Shape geometry: each preset draws an SVG path for a w x h box, has connection sites connectors attach to, an optional
 * adjustment (`adj`, 0–1, dragged with the yellow handle) and the PPTX preset name the export writes.
 * Every function is pure. Add presets to GEOMS; the Shapes gallery lists them in order, grouped by `group`.
 *
 * A preset is {name, group, pptx, path(w, h, a), adj?, knob?(w, h), sites?, textInset?, back?(w, h, a), details?(w, h, a), open?}:
 * - path: the outline (several sub-paths allowed; holes wind the other way, so the nonzero fill rule cuts them out)
 * - adj: the default adjustment; knob(w, h) maps it to the handle's point in the box and back ({at(a), from(p)})
 * - sites: connection sites as box fractions [[fx, fy]…] (default the middle of each side)
 * - textInset: the text area inside a shape that is not a box, as box fractions [top, right, bottom, left]
 * - back: outlines drawn behind the main one with the same fill and line (the stacked pages of a multi-document)
 * - details: inner marks drawn over the fill: [{d, shade}] (shade > 0 lightens, < 0 darkens) or [{d, line: true}]; a line
 *   lying outside the fill (a callout's leader) says `outside: true` and takes the fill colour when the shape has no line
 * - open: the outline is a line, not an area (an arc): it is stroked with the fill colour when it has no line
 */

const ARC_STEP = 4;  // degrees per segment of a sampled curve: 90 segments a turn keep a 720-unit circle within 0.2 units of true
const SIDES = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];  // default connection sites: the middle of each side
const CALLOUT_BODY = 0.78;  // share of a callout's box its body takes; the tail fills the rest below
const TEXT_IN_BODY = [0, 0, 0.22, 0];  // 1 - CALLOUT_BODY: callout text stays in the body, off the tail
const DEG = Math.PI / 180;
export const ICON_BOX = 24;  // icon paths (mdi) are drawn in a 24 x 24 box

/**
 * Pure function. Round to 0.01 for compact paths.
 *
 * @example round(1.23456) // 1.23
 */
function round(v) {
  return Math.round(v * 100) / 100;
}

/**
 * Pure function. Points to an SVG path string, closed.
 *
 * @param {number[][]} points - [[x, y], …]
 * @returns {string}
 *
 * @example poly([[0, 0], [10, 0], [5, 8]]) // "M0 0L10 0L5 8Z"
 */
export function poly(points) {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${round(x)} ${round(y)}`).join("") + "Z";
}

/**
 * Pure function. Several closed point lists as one path.
 *
 * @example polys([[0, 0], [1, 0], [0, 1]], [[2, 2], [3, 2], [2, 3]]) // "M0 0L1 0L0 1ZM2 2L3 2L2 3Z"
 */
function polys(...lists) {
  return lists.map(poly).join("");
}

/**
 * Pure function. Points of a regular polygon or star inscribed in the w x h box.
 *
 * @param {number} n - corners (star points)
 * @param {number} w
 * @param {number} h
 * @param {number} [inner] - inner radius ratio for a star (1 for a polygon)
 * @param {number} [start] - start angle in degrees (-90 puts a corner at the top)
 * @returns {number[][]}
 *
 * @example radial(4, 10, 10).length // 4
 * @example radial(5, 10, 10, 0.4).length // 10
 */
export function radial(n, w, h, inner = 1, start = -90) {
  const points = [];
  const count = inner === 1 ? n : n * 2;
  for (let i = 0; i < count; i++) {
    const r = inner === 1 || i % 2 === 0 ? 1 : inner;
    const a = (start + i * 360 / count) * DEG;
    points.push([w / 2 + Math.cos(a) * w / 2 * r, h / 2 + Math.sin(a) * h / 2 * r]);
  }
  return points;
}

/**
 * Pure function. Points along an ellipse from angle a0 to a1 (degrees, clockwise on screen from +x), both ends included.
 *
 * @example ellipsePts(0, 0, 10, 10, 0, 90).at(-1).map(Math.round) // [0, 10]
 * @example ellipsePts(0, 0, 10, 10, 0, 90)[0] // [10, 0]
 */
function ellipsePts(cx, cy, rx, ry, a0, a1) {
  const steps = Math.max(1, Math.ceil(Math.abs(a1 - a0) / ARC_STEP));
  return Array.from({length: steps + 1}, (_, i) => {
    const a = (a0 + (a1 - a0) * i / steps) * DEG;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}

/**
 * Pure function. A closed ellipse as two SVG arcs; clockwise, or counter-clockwise (a hole) with `hole`.
 *
 * @example ellipsePath(5, 5, 5, 5) // "M0 5A5 5 0 1 1 10 5A5 5 0 1 1 0 5Z"
 */
function ellipsePath(cx, cy, rx, ry, hole = false) {
  const s = hole ? 0 : 1;
  return `M${round(cx - rx)} ${round(cy)}A${round(rx)} ${round(ry)} 0 1 ${s} ${round(cx + rx)} ${round(cy)}A${round(rx)} ${round(ry)} 0 1 ${s} ${round(cx - rx)} ${round(cy)}Z`;
}

/**
 * Pure function. A rounded rectangle path with corner radius r (clamped to half the shorter side).
 *
 * @example roundRectPath(0, 0, 10, 10, 0) // "M0 0H10V10H0Z"
 */
function roundRectPath(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  if (r <= 0) return `M${round(x)} ${round(y)}H${round(x + w)}V${round(y + h)}H${round(x)}Z`;
  const [R, X, Y, W, H] = [r, x, y, w, h].map(round);
  return `M${X + R} ${Y}H${round(x + w - r)}A${R} ${R} 0 0 1 ${round(x + w)} ${Y + R}V${round(y + h - r)}A${R} ${R} 0 0 1 ${round(x + w - r)} ${round(y + h)}` +
    `H${X + R}A${R} ${R} 0 0 1 ${X} ${round(y + h - r)}V${Y + R}A${R} ${R} 0 0 1 ${X + R} ${Y}Z`;
}

/**
 * Pure function. Stretch point lists so their bounds fill the box (x0, y0)–(x1, y1).
 *
 * @example fitPoints([[[0, 0], [2, 1]]], 0, 0, 10, 10) // [[[0, 0], [10, 10]]]
 */
function fitPoints(lists, x0, y0, x1, y1) {
  const all = lists.flat();
  const minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0]));
  const minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
  const sx = (x1 - x0) / (maxX - minX || 1), sy = (y1 - y0) / (maxY - minY || 1);
  return lists.map(list => list.map(([x, y]) => [x0 + (x - minX) * sx, y0 + (y - minY) * sy]));
}

/**
 * Pure function. Unit-box fractions scaled to a w x h box.
 *
 * @example scalePts([[0.5, 1]], 10, 20) // [[5, 20]]
 */
function scalePts(points, w, h) {
  return points.map(([x, y]) => [x * w, y * h]);
}

/**
 * Pure function. An adjustment handle that slides along the segment (x0, y0)–(x1, y1) as adj goes 0 → 1.
 *
 * @returns {{at: (a: number) => {x: number, y: number}, from: (p: {x: number, y: number}) => number}}
 *
 * @example line(0, 0, 10, 0).at(0.5) // {x: 5, y: 0}
 * @example line(0, 0, 10, 0).from({x: 2.5, y: 7}) // 0.25
 */
function line(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1;
  return {at: a => ({x: x0 + dx * a, y: y0 + dy * a}), from: p => ((p.x - x0) * dx + (p.y - y0) * dy) / len2};
}

/**
 * Pure function. An adjustment handle on the ellipse inscribed in the box: adj is the clockwise sweep from `start`
 * degrees, as a fraction of a turn.
 *
 * @example angular(10, 10, 0).at(0.25) // {x: 5, y: 10}
 * @example angular(10, 10, 0).from({x: 5, y: 10}) // 0.25
 */
function angular(w, h, start) {
  return {
    at: a => ({x: w / 2 + Math.cos((start + a * 360) * DEG) * w / 2, y: h / 2 + Math.sin((start + a * 360) * DEG) * h / 2}),
    from: p => {
      const turn = (Math.atan2((p.y - h / 2) / (h / 2), (p.x - w / 2) / (w / 2)) / DEG - start + 720) % 360;
      return (turn || 360) / 360;
    },
  };
}

/**
 * Pure function. A point of a shape built pointing right in a W x H frame, turned to point `dir` in the w x h box.
 * For "up" and "down" the frame is the box turned on its side (W = h, H = w).
 *
 * @example mapDir("left", [10, 2], 10, 4) // [0, 2]
 * @example mapDir("up", [10, 2], 10, 4) // [2, 0]
 * @example mapDir("down", [10, 2], 10, 4) // [2, 10]
 */
function mapDir(dir, [x, y], W) {
  if (dir === "left") return [W - x, y];
  if (dir === "up") return [y, W - x];
  if (dir === "down") return [y, x];
  return [x, y];
}

/**
 * Pure function. Path and knob of a shape drawn pointing right, turned to point `dir`.
 *
 * @param {"right"|"left"|"up"|"down"} dir
 * @param {(W: number, H: number, a: number) => number[][][]} build - point lists in the right-pointing frame
 * @param {(W: number, H: number) => number[][]} [knobSeg] - the handle's segment [[x0, y0], [x1, y1]] in that frame
 * @returns {{path: Function, knob?: Function}}
 *
 * @example oriented("up", (W, H) => [[[0, 0], [W, H / 2], [0, H]]]).path(4, 10, 0) // "M0 10L2 0L4 10Z"
 */
function oriented(dir, build, knobSeg) {
  const frame = (w, h) => (dir === "up" || dir === "down" ? [h, w] : [w, h]);
  const out = {path: (w, h, a) => { const [W, H] = frame(w, h); return polys(...build(W, H, a).map(list => list.map(p => mapDir(dir, p, W, H)))); }};
  if (knobSeg) out.knob = (w, h) => { const [W, H] = frame(w, h); const [p0, p1] = knobSeg(W, H).map(p => mapDir(dir, p, W, H)); return line(p0[0], p0[1], p1[0], p1[1]); };
  return out;
}

/**
 * Pure function. The outline of a thick arrow following a centre line: the band's two sides, and a triangular head at
 * the line's end.
 *
 * @param {number[][]} center - centre line points, at least two
 * @param {number} t - band thickness
 * @param {number} headLen - head length past the line's end
 * @param {number} headHalf - half the head's width
 * @returns {number[][]}
 *
 * @example bandArrow([[0, 0], [10, 0]], 2, 3, 2).length // 7
 */
function bandArrow(center, t, headLen, headHalf) {
  const normal = i => {
    const a = center[Math.max(0, i - 1)], b = center[Math.min(center.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    return [-dy / len, dx / len];
  };
  const left = center.map((p, i) => { const n = normal(i); return [p[0] + n[0] * t / 2, p[1] + n[1] * t / 2]; });
  const right = center.map((p, i) => { const n = normal(i); return [p[0] - n[0] * t / 2, p[1] - n[1] * t / 2]; });
  const end = center.at(-1), n = normal(center.length - 1), d = [n[1], -n[0]];
  const head = [[end[0] + n[0] * headHalf, end[1] + n[1] * headHalf], [end[0] + d[0] * headLen, end[1] + d[1] * headLen], [end[0] - n[0] * headHalf, end[1] - n[1] * headHalf]];
  return [...left, ...head, ...right.reverse()];
}

/**
 * Pure function. The outline of a cloud filling the box: bumps (circular arcs) between points round an ellipse.
 *
 * @example cloudPts(100, 60).length > 50 // true
 */
function cloudPts(w, h) {
  const ANGLES = [-160, -118, -78, -38, 2, 40, 80, 118, 152];  // irregular bump spacing reads as a cloud, not a flower
  const BULGE = 0.62;  // bump radius as a share of the chord between its ends: a bit over half makes a round bump
  const base = ANGLES.map(a => [Math.cos(a * DEG), Math.sin(a * DEG) * 0.8]);
  const out = [];
  base.forEach((p, i) => {
    const q = base[(i + 1) % base.length];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, chord = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const r = chord * BULGE, off = Math.sqrt(r * r - chord * chord / 4);
    const nx = (q[1] - p[1]) / chord, ny = -(q[0] - p[0]) / chord;  // points away from the cloud's centre
    const cx = mx - nx * off, cy = my - ny * off;
    let a0 = Math.atan2(p[1] - cy, p[0] - cx) / DEG, a1 = Math.atan2(q[1] - cy, q[0] - cx) / DEG;
    while (a1 < a0) a1 += 360;
    out.push(...ellipsePts(cx, cy, r, r, a0, a1).slice(0, -1));
  });
  return fitPoints([out], 0, 0, w, h)[0];
}

/**
 * Pure function. Thirds of a document page with a wavy bottom, in the box (x, y, w, h).
 *
 * @example documentPath(0, 0, 10, 10).startsWith("M0 0H10") // true
 */
function documentPath(x, y, w, h) {
  return `M${round(x)} ${round(y)}H${round(x + w)}V${round(y + h * 0.82)}C${round(x + w * 0.72)} ${round(y + h * 0.66)} ${round(x + w * 0.38)} ${round(y + h * 1.06)} ${round(x)} ${round(y + h * 0.88)}Z`;
}

/**
 * Pure function. A plus sign's outline, centred in the box, with arms `ht` thick from the centre line and `m` from the edges.
 *
 * @example plusPts(10, 10, 1, 0).length // 12
 */
function plusPts(w, h, ht, m) {
  const cx = w / 2, cy = h / 2;
  return [[cx - ht, m], [cx + ht, m], [cx + ht, cy - ht], [w - m, cy - ht], [w - m, cy + ht], [cx + ht, cy + ht], [cx + ht, h - m],
    [cx - ht, h - m], [cx - ht, cy + ht], [m, cy + ht], [m, cy - ht], [cx - ht, cy - ht]];
}

/**
 * Pure function. A rectangle's points, clockwise.
 *
 * @example rectPts(1, 2, 3, 4) // [[1, 2], [4, 2], [4, 6], [1, 6]]
 */
function rectPts(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

/**
 * Pure function. A thick straight bar from p to q, `t` wide, as four points clockwise.
 *
 * @example barPts([0, 0], [10, 0], 2) // [[0, -1], [10, -1], [10, 1], [0, 1]]
 */
function barPts(p, q, t) {
  const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len * t / 2, ny = dx / len * t / 2;
  return [[p[0] - nx, p[1] - ny], [q[0] - nx, q[1] - ny], [q[0] + nx, q[1] + ny], [p[0] + nx, p[1] + ny]];
}

/**
 * Pure function. A callout body (rect, rounded rect) with a wedge tail whose tip slides along the bottom of the box.
 *
 * @param {number} w
 * @param {number} h
 * @param {number} a - tip position along the bottom, 0–1
 * @param {number} r - body corner radius
 * @returns {string}
 *
 * @example calloutPath(100, 100, 0.2, 0).startsWith("M0 0") // true
 */
function calloutPath(w, h, a, r) {
  const bh = h * CALLOUT_BODY, tip = [a * w, h];
  const [b0, b1] = a < 0.5 ? [0.2 * w, 0.36 * w] : [0.64 * w, 0.8 * w];  // the tail leaves the body on the tip's side
  r = Math.min(r, w / 2, bh / 2);
  const R = round(r);
  if (r <= 0) return poly([[0, 0], [w, 0], [w, bh], [b1, bh], tip, [b0, bh], [0, bh]]);
  return `M${R} 0H${round(w - r)}A${R} ${R} 0 0 1 ${round(w)} ${R}V${round(bh - r)}A${R} ${R} 0 0 1 ${round(w - r)} ${round(bh)}` +
    `H${round(b1)}L${round(tip[0])} ${round(tip[1])}L${round(b0)} ${round(bh)}H${R}A${R} ${R} 0 0 1 0 ${round(bh - r)}V${R}A${R} ${R} 0 0 1 ${R} 0Z`;
}

/**
 * Pure function. Unit-square fractions from the 21600-unit coordinate grid of classic preset shapes.
 *
 * @example grid21600([[10800, 21600]]) // [[0.5, 1]]
 */
function grid21600(points) {
  return points.map(([x, y]) => [x / 21600, y / 21600]);
}

const LIGHTNING = grid21600([[8458, 0], [0, 3923], [7564, 8416], [4993, 9720], [12197, 13904], [9987, 14934], [21600, 21600], [14768, 12911], [16558, 12016], [11030, 6840], [12831, 6120], [8458, 0]]);
const EXPLOSION1 = grid21600([[10800, 5800], [14522, 0], [14155, 5325], [18380, 4457], [16702, 7315], [21097, 8137], [17607, 10475], [21600, 13290], [16837, 12942], [18145, 18095],
  [14020, 14457], [13247, 19737], [10532, 14935], [8485, 21600], [7715, 15627], [4762, 17617], [5667, 13937], [135, 14587], [3722, 11775], [0, 8615], [4627, 7617], [370, 2295], [7312, 6320], [8352, 2295]]);
const EXPLOSION2 = grid21600([[11462, 4342], [14790, 0], [14525, 5777], [18007, 3172], [16380, 6532], [21600, 6645], [16985, 9402], [18270, 11290], [16380, 12310], [18877, 15632],
  [14640, 14350], [14942, 17370], [12180, 15935], [11612, 18842], [9872, 17370], [8700, 19712], [7527, 18125], [4917, 21600], [4805, 18240], [1285, 17825], [3330, 15370], [0, 12877],
  [3935, 11592], [1172, 8270], [5372, 7817], [4502, 3625], [8550, 6382], [9722, 1887]]);
const RIBBON = [[0, 0.25], [0.2, 0.25], [0.2, 0], [0.8, 0], [0.8, 0.25], [1, 0.25], [0.9, 0.625], [1, 1], [0.7, 1], [0.7, 0.75], [0.3, 0.75], [0.3, 1], [0, 1], [0.1, 0.625]];
const RIBBON_ENDS = [[[0, 0.25], [0.2, 0.25], [0.2, 0.75], [0.3, 0.75], [0.3, 1], [0, 1], [0.1, 0.625]], [[0.8, 0.25], [1, 0.25], [0.9, 0.625], [1, 1], [0.7, 1], [0.7, 0.75], [0.8, 0.75]]];
const RIBBON_FOLDS = [[[0.2, 0.75], [0.3, 0.75], [0.3, 0.9]], [[0.7, 0.75], [0.8, 0.75], [0.7, 0.9]]];
const STAR_TEXT = [0.3, 0.28, 0.24, 0.28];  // text area inside a star: its inner polygon, roughly

/**
 * Pure function. A star preset with n points and the default inner radius ratio `inner`.
 *
 * @example star(5, 0.38).pptx // "star5"
 */
function star(n, inner) {
  return {name: `${n}-point star`, group: "Stars & banners", pptx: `star${n}`, adj: inner, textInset: STAR_TEXT,
    knob: (w, h) => line(w / 2, h / 2, w / 2, 0), path: (w, h, a) => poly(radial(n, w, h, Math.max(0.01, a), -90))};
}

/**
 * Pure function. A right/left/up/down block arrow preset: adj is the shaft's share of the arrow's width.
 *
 * @example blockArrow("up", "Up arrow", "upArrow").pptx // "upArrow"
 */
function blockArrow(dir, name, pptx) {
  const head = (W, H) => Math.min(W * 0.45, H * 0.6);
  return {name, group: "Arrows", pptx, adj: 0.5, ...oriented(dir, (W, H, a) => {
    const hl = head(W, H), t = H * a / 2;
    return [[[0, H / 2 - t], [W - hl, H / 2 - t], [W - hl, 0], [W, H / 2], [W - hl, H], [W - hl, H / 2 + t], [0, H / 2 + t]]];
  }, (W, H) => [[W - head(W, H), H / 2], [W - head(W, H), 0]])};
}

/**
 * Pure function. A double-headed arrow preset (left-right, or up-down when turned).
 *
 * @example doubleArrow("up", "Up-down arrow", "upDownArrow").name // "Up-down arrow"
 */
function doubleArrow(dir, name, pptx) {
  const head = (W, H) => Math.min(W * 0.3, H * 0.6);
  return {name, group: "Arrows", pptx, adj: 0.5, ...oriented(dir, (W, H, a) => {
    const hl = head(W, H), t = H * a / 2;
    return [[[0, H / 2], [hl, 0], [hl, H / 2 - t], [W - hl, H / 2 - t], [W - hl, 0], [W, H / 2], [W - hl, H], [W - hl, H / 2 + t], [hl, H / 2 + t], [hl, H]]];
  }, (W, H) => [[W - head(W, H), H / 2], [W - head(W, H), 0]])};
}

/**
 * Pure function. A shape drawn from fixed unit-square points (no adjustment).
 *
 * @example fixed("Merge", "Flowchart", "flowChartMerge", [[0, 0], [1, 0], [0.5, 1]]).path(10, 10) // "M0 0L10 0L5 10Z"
 */
function fixed(name, group, pptx, points, extra = {}) {
  return {name, group, pptx, path: (w, h) => poly(scalePts(points, w, h)), ...extra};
}

/**
 * The presets. See the module comment for the fields. Keys are stored in decks: never rename one.
 */
export const GEOMS = {
  // ---- Basic ----
  rect: {name: "Rectangle", group: "Basic", pptx: "rect", path: (w, h) => `M0 0H${round(w)}V${round(h)}H0Z`},
  roundRect: {name: "Rounded rectangle", group: "Basic", pptx: "roundRect", adj: 0.36, knob: (w, h) => line(0, 0, Math.min(w, h) / 2, 0),
    path: (w, h, a) => roundRectPath(0, 0, w, h, a * Math.min(w, h) / 2)},
  snipRect: {name: "Snipped corner", group: "Basic", pptx: "snip1Rect", adj: 0.33, knob: (w, h) => line(w, 0, w - Math.min(w, h) / 2, 0),
    path: (w, h, a) => { const s = a * Math.min(w, h) / 2; return poly([[0, 0], [w - s, 0], [w, s], [w, h], [0, h]]); }},
  snip2Rect: {name: "Snipped top corners", group: "Basic", pptx: "snip2SameRect", adj: 0.33, knob: (w, h) => line(w, 0, w - Math.min(w, h) / 2, 0),
    path: (w, h, a) => { const s = a * Math.min(w, h) / 2; return poly([[s, 0], [w - s, 0], [w, s], [w, h], [0, h], [0, s]]); }},
  ellipse: {name: "Ellipse", group: "Basic", pptx: "ellipse", path: (w, h) => ellipsePath(w / 2, h / 2, w / 2, h / 2)},
  triangle: {name: "Triangle", group: "Basic", pptx: "triangle", adj: 0.5, knob: (w) => line(0, 0, w, 0),
    sites: a => [[a, 0], [(a + 1) / 2, 0.5], [0.5, 1], [a / 2, 0.5]], path: (w, h, a) => poly([[a * w, 0], [w, h], [0, h]])},
  rightTriangle: {name: "Right triangle", group: "Basic", pptx: "rtTriangle", sites: [[0, 0], [0.5, 0.5], [0.5, 1], [0, 0.5]], path: (w, h) => poly([[0, 0], [w, h], [0, h]])},
  parallelogram: {name: "Parallelogram", group: "Basic", pptx: "parallelogram", adj: 0.25, knob: (w) => line(0, 0, w, 0), textInset: [0, 0.12, 0, 0.12],
    path: (w, h, a) => poly([[a * w, 0], [w, 0], [w - a * w, h], [0, h]])},
  trapezoid: {name: "Trapezoid", group: "Basic", pptx: "trapezoid", adj: 0.5, knob: (w) => line(0, 0, w / 2, 0), textInset: [0, 0.12, 0, 0.12],
    path: (w, h, a) => poly([[a * w / 2, 0], [w - a * w / 2, 0], [w, h], [0, h]])},
  diamond: {name: "Diamond", group: "Basic", pptx: "diamond", path: (w, h) => poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]])},
  pentagon: {name: "Pentagon", group: "Basic", pptx: "pentagon", textInset: [0.2, 0.18, 0.05, 0.18], path: (w, h) => poly(radial(5, w, h))},
  hexagon: {name: "Hexagon", group: "Basic", pptx: "hexagon", adj: 0.5, knob: (w) => line(0, 0, w / 2, 0), textInset: [0, 0.12, 0, 0.12],
    path: (w, h, a) => { const o = a * w / 2; return poly([[o, 0], [w - o, 0], [w, h / 2], [w - o, h], [o, h], [0, h / 2]]); }},
  heptagon: {name: "Heptagon", group: "Basic", pptx: "heptagon", textInset: [0.15, 0.12, 0.08, 0.12], path: (w, h) => poly(radial(7, w, h))},
  octagon: {name: "Octagon", group: "Basic", pptx: "octagon", adj: 0.58, knob: (w, h) => line(0, 0, Math.min(w, h) / 2, 0), textInset: [0.08, 0.08, 0.08, 0.08],
    path: (w, h, a) => { const c = a * Math.min(w, h) / 2; return poly([[c, 0], [w - c, 0], [w, c], [w, h - c], [w - c, h], [c, h], [0, h - c], [0, c]]); }},
  decagon: {name: "Decagon", group: "Basic", pptx: "decagon", textInset: [0.1, 0.08, 0.1, 0.08], path: (w, h) => poly(radial(10, w, h, 1, 0))},
  dodecagon: {name: "Dodecagon", group: "Basic", pptx: "dodecagon", textInset: [0.08, 0.08, 0.08, 0.08], path: (w, h) => poly(radial(12, w, h, 1, -75))},
  plus: {name: "Cross", group: "Basic", pptx: "plus", adj: 0.5, knob: (w, h) => line(0, 0, Math.min(w, h) / 2, 0),
    path: (w, h, a) => { const c = a * Math.min(w, h) / 2; return poly([[c, 0], [w - c, 0], [w - c, c], [w, c], [w, h - c], [w - c, h - c], [w - c, h], [c, h], [c, h - c], [0, h - c], [0, c], [c, c]]); }},
  frame: {name: "Frame", group: "Basic", pptx: "frame", adj: 0.25, knob: (w, h) => line(0, 0, Math.min(w, h) / 2, Math.min(w, h) / 2),
    path: (w, h, a) => { const t = a * Math.min(w, h) / 2; return polys(rectPts(0, 0, w, h), rectPts(t, t, w - 2 * t, h - 2 * t).reverse()); }},
  donut: {name: "Donut", group: "Basic", pptx: "donut", adj: 0.5, knob: (w, h) => line(0, h / 2, w / 2, h / 2),
    path: (w, h, a) => ellipsePath(w / 2, h / 2, w / 2, h / 2) + ellipsePath(w / 2, h / 2, w / 2 * (1 - a), h / 2 * (1 - a), true)},
  noSymbol: {name: "No symbol", group: "Basic", pptx: "noSmoking", adj: 0.3, knob: (w, h) => line(0, h / 2, w / 2, h / 2), path: (w, h, a) => {
    const ri = 1 - a, c = a / 2, phi = Math.acos(Math.min(1, c / ri)) / DEG;
    const hole = mid => scalePts(ellipsePts(0, 0, ri, ri, mid + phi, mid - phi), w / 2, h / 2).map(([x, y]) => [x + w / 2, y + h / 2]);
    return ellipsePath(w / 2, h / 2, w / 2, h / 2) + polys(hole(-45), hole(135));
  }},
  blockArc: {name: "Block arc", group: "Basic", pptx: "blockArc", adj: 0.25, knob: (w, h) => line(0, h / 2, w / 2, h / 2), path: (w, h, a) => {
    const outer = ellipsePts(w / 2, h / 2, w / 2, h / 2, 180, 360), inner = ellipsePts(w / 2, h / 2, w / 2 * (1 - a), h / 2 * (1 - a), 360, 180);
    return poly([...outer, ...inner]);
  }},
  arc: {name: "Arc", group: "Basic", pptx: "arc", open: true, adj: 0.25, knob: (w, h) => angular(w, h, -90), path: (w, h, a) => {
    const [p, q] = [ellipsePts(w / 2, h / 2, w / 2, h / 2, -90, -90)[0], ellipsePts(w / 2, h / 2, w / 2, h / 2, -90 + a * 360, -90 + a * 360)[0]];
    return `M${round(p[0])} ${round(p[1])}A${round(w / 2)} ${round(h / 2)} 0 ${a > 0.5 ? 1 : 0} 1 ${round(q[0])} ${round(q[1])}`;
  }},
  pie: {name: "Pie", group: "Basic", pptx: "pie", adj: 0.75, knob: (w, h) => angular(w, h, 0),
    path: (w, h, a) => poly([[w / 2, h / 2], ...ellipsePts(w / 2, h / 2, w / 2, h / 2, 0, a * 360)])},
  chord: {name: "Chord", group: "Basic", pptx: "chord", adj: 0.75, knob: (w, h) => angular(w, h, 45),
    path: (w, h, a) => poly(ellipsePts(w / 2, h / 2, w / 2, h / 2, 45, 45 + a * 360))},
  teardrop: {name: "Teardrop", group: "Basic", pptx: "teardrop", adj: 1, textInset: [0.15, 0.15, 0.15, 0.15],
    knob: (w, h) => line(w / 2 + w / 2 * Math.SQRT1_2, h / 2 - h / 2 * Math.SQRT1_2, w, 0), path: (w, h, a) => {
      const k = Math.SQRT1_2 + a * (1 - Math.SQRT1_2), tip = [w / 2 + w / 2 * k, h / 2 - h / 2 * k];
      return poly([...ellipsePts(w / 2, h / 2, w / 2, h / 2, 0, 270), tip]);
    }},
  can: {name: "Cylinder", group: "Basic", pptx: "can", adj: 0.5, knob: (w, h) => line(w / 2, 0, w / 2, h / 2), textInset: [0.25, 0, 0, 0], path: (w, h, a) => {
    const ry = a * h / 4, RY = round(ry);
    return `M0 ${RY}A${round(w / 2)} ${RY} 0 0 1 ${round(w)} ${RY}V${round(h - ry)}A${round(w / 2)} ${RY} 0 0 1 0 ${round(h - ry)}Z`;
  }, details: (w, h, a) => [{d: ellipsePath(w / 2, a * h / 4, w / 2, a * h / 4), shade: 0.25}]},
  cube: {name: "Cube", group: "Basic", pptx: "cube", adj: 0.25, knob: (w, h) => line(0, 0, Math.min(w, h), 0), textInset: [0.25, 0.25, 0, 0],
    path: (w, h, a) => { const d = a * Math.min(w, h); return poly([[0, d], [d, 0], [w, 0], [w, h - d], [w - d, h], [0, h]]); },
    details: (w, h, a) => { const d = a * Math.min(w, h); return [{d: poly([[0, d], [d, 0], [w, 0], [w - d, d]]), shade: 0.22}, {d: poly([[w - d, d], [w, 0], [w, h - d], [w - d, h]]), shade: -0.22}]; }},
  bevel: {name: "Bevel", group: "Basic", pptx: "bevel", adj: 0.25, knob: (w, h) => line(0, 0, Math.min(w, h) / 2, Math.min(w, h) / 2), textInset: [0.13, 0.13, 0.13, 0.13],
    path: (w, h) => poly(rectPts(0, 0, w, h)),
    details: (w, h, a) => {
      const b = a * Math.min(w, h) / 2;
      return [{d: poly([[0, 0], [w, 0], [w - b, b], [b, b]]), shade: 0.3}, {d: poly([[0, 0], [b, b], [b, h - b], [0, h]]), shade: 0.15},
        {d: poly([[w, 0], [w, h], [w - b, h - b], [w - b, b]]), shade: -0.15}, {d: poly([[0, h], [b, h - b], [w - b, h - b], [w, h]]), shade: -0.3}];
    }},
  foldedCorner: {name: "Folded corner", group: "Basic", pptx: "folderCorner", adj: 0.25, knob: (w, h) => line(w, h, w - Math.min(w, h), h),
    path: (w, h, a) => { const f = a * Math.min(w, h); return poly([[0, 0], [w, 0], [w, h - f], [w - f, h], [0, h]]); },
    details: (w, h, a) => { const f = a * Math.min(w, h); return [{d: poly([[w - f, h], [w, h - f], [w - 0.8 * f, h - 0.8 * f]]), shade: -0.25}]; }},
  heart: {name: "Heart", group: "Basic", pptx: "heart", textInset: [0.15, 0.2, 0.3, 0.2], path: (w, h) => {
    const p = (x, y) => `${round(x * w)} ${round(y * h)}`;
    return `M${p(0.5, 0.22)}C${p(0.5, 0.08)} ${p(0.38, 0)} ${p(0.25, 0)}C${p(0.1, 0)} ${p(0, 0.12)} ${p(0, 0.3)}C${p(0, 0.55)} ${p(0.3, 0.75)} ${p(0.5, 1)}` +
      `C${p(0.7, 0.75)} ${p(1, 0.55)} ${p(1, 0.3)}C${p(1, 0.12)} ${p(0.9, 0)} ${p(0.75, 0)}C${p(0.62, 0)} ${p(0.5, 0.08)} ${p(0.5, 0.22)}Z`;
  }},
  lightning: fixed("Lightning bolt", "Basic", "lightningBolt", LIGHTNING),
  sun: {name: "Sun", group: "Basic", pptx: "sun", adj: 0.5, knob: (w, h) => line(w / 2, h / 2, w, h / 2), textInset: [0.3, 0.3, 0.3, 0.3], path: (w, h, a) => {
    const RAYS = 8, HALF = 0.07;  // eight rays; HALF is half a ray's base width in unit-box units
    const rc = Math.max(0.05, Math.min(0.42, a * 0.5)), r1 = rc + 0.05;
    const rays = Array.from({length: RAYS}, (_, i) => {
      const t = i * 360 / RAYS * DEG, n = [-Math.sin(t), Math.cos(t)], b = [0.5 + Math.cos(t) * r1, 0.5 + Math.sin(t) * r1];
      return scalePts([[b[0] - n[0] * HALF, b[1] - n[1] * HALF], [0.5 + Math.cos(t) * 0.5, 0.5 + Math.sin(t) * 0.5], [b[0] + n[0] * HALF, b[1] + n[1] * HALF]], w, h);
    });
    return ellipsePath(w / 2, h / 2, rc * w, rc * h) + polys(...rays);
  }},
  moon: {name: "Moon", group: "Basic", pptx: "moon", adj: 0.5, knob: (w, h) => line(0, h / 2, w, h / 2), path: (w, h, a) => {
    const ix = Math.min(a, 0.95) * w;
    return `M${round(w)} 0A${round(w)} ${round(h / 2)} 0 0 0 ${round(w)} ${round(h)}A${round(w - ix)} ${round(h / 2)} 0 0 1 ${round(w)} 0Z`;
  }},
  cloud: {name: "Cloud", group: "Basic", pptx: "cloud", textInset: [0.2, 0.15, 0.2, 0.15], path: (w, h) => poly(cloudPts(w, h))},
  smiley: {name: "Smiley face", group: "Basic", pptx: "smileyFace", adj: 0.67, knob: (w, h) => line(w / 2, 0.62 * h, w / 2, 0.92 * h),
    path: (w, h) => ellipsePath(w / 2, h / 2, w / 2, h / 2),
    details: (w, h, a) => {
      const my = (0.62 + 0.3 * a) * h, cy = 2 * my - 0.72 * h;
      return [{d: ellipsePath(0.35 * w, 0.38 * h, 0.05 * w, 0.07 * h) + ellipsePath(0.65 * w, 0.38 * h, 0.05 * w, 0.07 * h), shade: -0.5},
        {d: `M${round(0.3 * w)} ${round(0.72 * h)}Q${round(w / 2)} ${round(cy)} ${round(0.7 * w)} ${round(0.72 * h)}`, line: true}];
    }},
  wave: {name: "Wave", group: "Basic", pptx: "wave", path: (w, h) => `M0 ${round(h * 0.35)}C${round(w * 0.25)} ${round(-h * 0.15)} ${round(w * 0.5)} ${round(h * 0.85)} ${round(w)} ${round(h * 0.25)}V${round(h)}H0Z`},
  doubleWave: {name: "Double wave", group: "Basic", pptx: "doubleWave", adj: 0.5, knob: (w, h) => line(0, 0, 0, h / 2), textInset: [0.15, 0, 0.15, 0], path: (w, h, a) => {
    const A = a * h / 4, N = 48;  // N samples along each edge: smooth at any slide size
    const top = Array.from({length: N + 1}, (_, i) => [w * i / N, A - A * Math.sin(2 * Math.PI * i / N)]);
    const bottom = Array.from({length: N + 1}, (_, i) => [w * (N - i) / N, h - A - A * Math.sin(2 * Math.PI * (N - i) / N)]);
    return poly([...top, ...bottom]);
  }},

  // ---- Arrows ----
  arrowRight: blockArrow("right", "Right arrow", "rightArrow"),
  arrowLeft: blockArrow("left", "Left arrow", "leftArrow"),
  arrowUp: blockArrow("up", "Up arrow", "upArrow"),
  arrowDown: blockArrow("down", "Down arrow", "downArrow"),
  arrowLeftRight: doubleArrow("right", "Left-right arrow", "leftRightArrow"),
  arrowUpDown: doubleArrow("up", "Up-down arrow", "upDownArrow"),
  arrowQuad: {name: "Quad arrow", group: "Arrows", pptx: "quadArrow", adj: 0.5, knob: (w, h) => { const m = Math.min(w, h); return line(w / 2, 0.22 * m, w / 2 + 0.18 * m, 0.22 * m); },
    path: (w, h, a) => {
      const m = Math.min(w, h), hl = 0.22 * m, hw = 0.18 * m, t = a * hw, cx = w / 2, cy = h / 2;
      return poly([[cx, 0], [cx + hw, hl], [cx + t, hl], [cx + t, cy - t], [w - hl, cy - t], [w - hl, cy - hw], [w, cy], [w - hl, cy + hw], [w - hl, cy + t], [cx + t, cy + t],
        [cx + t, h - hl], [cx + hw, h - hl], [cx, h], [cx - hw, h - hl], [cx - t, h - hl], [cx - t, cy + t], [hl, cy + t], [hl, cy + hw], [0, cy], [hl, cy - hw], [hl, cy - t],
        [cx - t, cy - t], [cx - t, hl], [cx - hw, hl]]);
    }},
  arrowBent: {name: "Bent arrow", group: "Arrows", pptx: "bentArrow", adj: 0.5, knob: (w, h) => line(0, h, Math.min(w, h) / 2, h), path: (w, h, a) => {
    const t = a * Math.min(w, h) / 2, hh = t, hl = Math.min(w, h) * 0.35;
    return poly([[0, h], [0, hh - t / 2], [w - hl, hh - t / 2], [w - hl, 0], [w, hh], [w - hl, 2 * hh], [w - hl, hh + t / 2], [t, hh + t / 2], [t, h]]);
  }},
  arrowUturn: {name: "U-turn arrow", group: "Arrows", pptx: "uturnArrow", path: (w, h) => {
    const center = [[0, 1.4], [0, 0.5], ...ellipsePts(0.55, 0.5, 0.55, 0.5, 180, 360), [1.1, 0.75]];
    return poly(fitPoints([bandArrow(center, 0.36, 0.3, 0.34)], 0, 0, w, h)[0]);
  }},
  arrowCurvedRight: {name: "Curved arrow", group: "Arrows", pptx: "curvedUpArrow", path: (w, h) => {
    return poly(fitPoints([bandArrow(ellipsePts(1, 1, 1, 0.9, 180, 262), 0.3, 0.32, 0.32)], 0, 0, w, h)[0]);
  }},
  arrowCurvedLeft: {name: "Curved arrow left", group: "Arrows", pptx: "curvedUpArrow", path: (w, h) => {
    return poly(fitPoints([bandArrow(ellipsePts(0, 1, 1, 0.9, 0, -82), 0.3, 0.32, 0.32)], 0, 0, w, h)[0]);
  }},
  arrowCircular: {name: "Circular arrow", group: "Arrows", pptx: "circularArrow", path: (w, h) => {
    return poly(fitPoints([bandArrow(ellipsePts(0, 0, 1, 1, 150, 420), 0.3, 0.38, 0.34)], 0, 0, w, h)[0]);
  }},
  arrowStriped: {name: "Striped arrow", group: "Arrows", pptx: "stripedRightArrow", adj: 0.5, ...oriented("right", (W, H, a) => {
    const hl = Math.min(W * 0.45, H * 0.6), t = H * a / 2, s = W * 0.035;  // s: one stripe's width
    return [rectPts(0, H / 2 - t, s, 2 * t), rectPts(2 * s, H / 2 - t, s, 2 * t),
      [[4 * s, H / 2 - t], [W - hl, H / 2 - t], [W - hl, 0], [W, H / 2], [W - hl, H], [W - hl, H / 2 + t], [4 * s, H / 2 + t]]];
  }, (W, H) => [[W - Math.min(W * 0.45, H * 0.6), H / 2], [W - Math.min(W * 0.45, H * 0.6), 0]])},
  arrowNotched: {name: "Notched arrow", group: "Arrows", pptx: "notchedRightArrow", adj: 0.5, ...oriented("right", (W, H, a) => {
    const hl = Math.min(W * 0.45, H * 0.6), t = H * a / 2;
    return [[[0, H / 2 - t], [W - hl, H / 2 - t], [W - hl, 0], [W, H / 2], [W - hl, H], [W - hl, H / 2 + t], [0, H / 2 + t], [t * 0.9, H / 2]]];
  }, (W, H) => [[W - Math.min(W * 0.45, H * 0.6), H / 2], [W - Math.min(W * 0.45, H * 0.6), 0]])},
  chevron: {name: "Chevron", group: "Arrows", pptx: "chevron", adj: 0.5, knob: (w, h) => line(w, 0, w - Math.min(w, h), 0), textInset: [0, 0.2, 0, 0.2],
    path: (w, h, a) => { const d = a * Math.min(w, h); return poly([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h], [d, h / 2]]); }},
  homePlate: {name: "Pentagon arrow", group: "Arrows", pptx: "homePlate", adj: 0.5, knob: (w, h) => line(w, 0, w - Math.min(w, h), 0), textInset: [0, 0.15, 0, 0],
    path: (w, h, a) => { const d = a * Math.min(w, h); return poly([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h]]); }},

  // ---- Stars & banners ----
  star4: star(4, 0.38),
  star5: star(5, 0.38),
  star6: star(6, 0.58),
  star7: star(7, 0.6),
  star8: star(8, 0.7),
  star10: star(10, 0.75),
  star12: star(12, 0.75),
  star16: star(16, 0.8),
  star24: star(24, 0.82),
  star32: star(32, 0.85),
  explosion1: fixed("Explosion", "Stars & banners", "irregularSeal1", EXPLOSION1, {textInset: [0.3, 0.25, 0.3, 0.25]}),
  explosion2: fixed("Explosion 2", "Stars & banners", "irregularSeal2", EXPLOSION2, {textInset: [0.3, 0.25, 0.3, 0.25]}),
  ribbon: {name: "Ribbon down", group: "Stars & banners", pptx: "ribbon", textInset: [0, 0.2, 0.25, 0.2], path: (w, h) => poly(scalePts(RIBBON, w, h)),
    details: (w, h) => [...RIBBON_ENDS.map(p => ({d: poly(scalePts(p, w, h)), shade: -0.18})), ...RIBBON_FOLDS.map(p => ({d: poly(scalePts(p, w, h)), shade: -0.4}))]},
  ribbonUp: {name: "Ribbon up", group: "Stars & banners", pptx: "ribbon2", textInset: [0.25, 0.2, 0, 0.2],
    path: (w, h) => poly(scalePts(RIBBON.map(([x, y]) => [x, 1 - y]), w, h)),
    details: (w, h) => [...RIBBON_ENDS.map(p => ({d: poly(scalePts(p.map(([x, y]) => [x, 1 - y]), w, h)), shade: -0.18})),
      ...RIBBON_FOLDS.map(p => ({d: poly(scalePts(p.map(([x, y]) => [x, 1 - y]), w, h)), shade: -0.4}))]},
  scrollH: {name: "Horizontal scroll", group: "Stars & banners", pptx: "horizontalScroll", textInset: [0.12, 0.12, 0.12, 0.12], path: (w, h) => {
    const r = Math.min(w, h) * 0.08;  // the rolls' radius
    return roundRectPath(r, r, w - 2 * r, h - 2 * r, 0) + roundRectPath(0, r, 2 * r, h - r, r) + roundRectPath(w - 2 * r, 0, 2 * r, h - r, r);
  }, details: (w, h) => { const r = Math.min(w, h) * 0.08; return [{d: roundRectPath(0, r, 2 * r, h - r, r) + roundRectPath(w - 2 * r, 0, 2 * r, h - r, r), shade: -0.15}]; }},
  scrollV: {name: "Vertical scroll", group: "Stars & banners", pptx: "verticalScroll", textInset: [0.12, 0.12, 0.12, 0.12], path: (w, h) => {
    const r = Math.min(w, h) * 0.08;
    return roundRectPath(r, r, w - 2 * r, h - 2 * r, 0) + roundRectPath(r, 0, w - r, 2 * r, r) + roundRectPath(0, h - 2 * r, w - r, 2 * r, r);
  }, details: (w, h) => { const r = Math.min(w, h) * 0.08; return [{d: roundRectPath(r, 0, w - r, 2 * r, r) + roundRectPath(0, h - 2 * r, w - r, 2 * r, r), shade: -0.15}]; }},

  // ---- Callouts ---- (adj: where the tail's tip sits along the bottom)
  calloutRect: {name: "Speech bubble", group: "Callouts", pptx: "wedgeRectCallout", adj: 0.2, knob: (w, h) => line(0, h, w, h), textInset: TEXT_IN_BODY,
    sites: a => [[0.5, 0], [1, CALLOUT_BODY / 2], [a, 1], [0, CALLOUT_BODY / 2]], path: (w, h, a) => calloutPath(w, h, a, 0)},
  calloutRound: {name: "Rounded speech bubble", group: "Callouts", pptx: "wedgeRoundRectCallout", adj: 0.2, knob: (w, h) => line(0, h, w, h), textInset: TEXT_IN_BODY,
    sites: a => [[0.5, 0], [1, CALLOUT_BODY / 2], [a, 1], [0, CALLOUT_BODY / 2]], path: (w, h, a) => calloutPath(w, h, a, Math.min(w, h * CALLOUT_BODY) * 0.18)},
  calloutOval: {name: "Oval speech bubble", group: "Callouts", pptx: "wedgeEllipseCallout", adj: 0.2, knob: (w, h) => line(0, h, w, h),
    textInset: [0.12, 0.15, 1 - CALLOUT_BODY + 0.1, 0.15], sites: a => [[0.5, 0], [1, CALLOUT_BODY / 2], [a, 1], [0, CALLOUT_BODY / 2]], path: (w, h, a) => {
      const bh = h * CALLOUT_BODY, [g0, g1] = a < 0.5 ? [104, 126] : [54, 76];  // the gap in the outline (degrees) the tail leaves from
      return poly([...ellipsePts(w / 2, bh / 2, w / 2, bh / 2, g1, g0 + 360), [a * w, h]]);
    }},
  calloutCloud: {name: "Thought bubble", group: "Callouts", pptx: "cloudCallout", adj: 0.2, knob: (w, h) => line(0, h, w, h),
    textInset: [0.15, 0.15, 1 - CALLOUT_BODY + 0.1, 0.15], sites: a => [[0.5, 0], [1, CALLOUT_BODY / 2], [a, 1], [0, CALLOUT_BODY / 2]], path: (w, h, a) => {
      const bh = h * CALLOUT_BODY * 0.94, start = [w / 2, bh * 0.95], tip = [a * w, h];
      const dots = [0.35, 0.68, 0.92].map((f, i) => {
        const r = Math.min(w, h) * [0.05, 0.035, 0.022][i];  // shrinking thought dots
        return ellipsePath(start[0] + (tip[0] - start[0]) * f, start[1] + (tip[1] - start[1]) * f - r, r, r);
      });
      return poly(cloudPts(w, bh)) + dots.join("");
    }},
  calloutLine: {name: "Line callout", group: "Callouts", pptx: "borderCallout1", adj: 0.15, knob: (w, h) => line(0, h, w, h), textInset: [0, 0, 0.25, 0],
    sites: a => [[0.5, 0], [1, 0.375], [a, 1], [0, 0.375]], path: (w, h) => poly(rectPts(0, 0, w, h * 0.75)),
    details: (w, h, a) => [{d: `M${round(w * 0.3)} ${round(h * 0.75)}L${round(a * w)} ${round(h)}`, line: true, outside: true}]},

  // ---- Flowchart ----
  fcProcess: {name: "Process", group: "Flowchart", pptx: "flowChartProcess", path: (w, h) => poly(rectPts(0, 0, w, h))},
  fcAlternate: {name: "Alternate process", group: "Flowchart", pptx: "flowChartAlternateProcess", path: (w, h) => roundRectPath(0, 0, w, h, Math.min(w, h) * 0.17)},
  fcDecision: {name: "Decision", group: "Flowchart", pptx: "flowChartDecision", textInset: [0.25, 0.25, 0.25, 0.25], path: (w, h) => poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]])},
  fcData: fixed("Data", "Flowchart", "flowChartInputOutput", [[0.2, 0], [1, 0], [0.8, 1], [0, 1]], {textInset: [0, 0.15, 0, 0.15]}),
  fcPredefined: {name: "Predefined process", group: "Flowchart", pptx: "flowChartPredefinedProcess", textInset: [0, 0.125, 0, 0.125], path: (w, h) => poly(rectPts(0, 0, w, h)),
    details: (w, h) => [{d: `M${round(w / 8)} 0V${round(h)}M${round(w * 7 / 8)} 0V${round(h)}`, line: true}]},
  fcInternal: {name: "Internal storage", group: "Flowchart", pptx: "flowChartInternalStorage", textInset: [0.125, 0, 0, 0.125], path: (w, h) => poly(rectPts(0, 0, w, h)),
    details: (w, h) => [{d: `M${round(w / 8)} 0V${round(h)}M0 ${round(h / 8)}H${round(w)}`, line: true}]},
  fcDocument: {name: "Document", group: "Flowchart", pptx: "flowChartDocument", textInset: [0, 0, 0.18, 0], path: (w, h) => documentPath(0, 0, w, h)},
  fcMultiDocument: {name: "Multi-document", group: "Flowchart", pptx: "flowChartMultidocument", textInset: [0.14, 0.14, 0.18, 0],
    back: (w, h) => [documentPath(0.14 * w, 0, 0.86 * w, 0.86 * h), documentPath(0.07 * w, 0.07 * h, 0.86 * w, 0.86 * h)],
    path: (w, h) => documentPath(0, 0.14 * h, 0.86 * w, 0.86 * h)},
  fcTerminator: {name: "Terminator", group: "Flowchart", pptx: "flowChartTerminator", textInset: [0, 0.1, 0, 0.1], path: (w, h) => roundRectPath(0, 0, w, h, Math.min(w, h) / 2)},
  fcPreparation: fixed("Preparation", "Flowchart", "flowChartPreparation", [[0.2, 0], [0.8, 0], [1, 0.5], [0.8, 1], [0.2, 1], [0, 0.5]], {textInset: [0, 0.15, 0, 0.15]}),
  fcManualInput: fixed("Manual input", "Flowchart", "flowChartManualInput", [[0, 0.2], [1, 0], [1, 1], [0, 1]], {textInset: [0.2, 0, 0, 0]}),
  fcManualOperation: fixed("Manual operation", "Flowchart", "flowChartManualOperation", [[0, 0], [1, 0], [0.8, 1], [0.2, 1]], {textInset: [0, 0.15, 0, 0.15]}),
  fcConnector: {name: "Connector", group: "Flowchart", pptx: "flowChartConnector", textInset: [0.1464, 0.1464, 0.1464, 0.1464], path: (w, h) => ellipsePath(w / 2, h / 2, w / 2, h / 2)},
  fcOffPage: fixed("Off-page connector", "Flowchart", "flowChartOffpageConnector", [[0, 0], [1, 0], [1, 0.8], [0.5, 1], [0, 0.8]], {textInset: [0, 0, 0.2, 0]}),
  fcCard: fixed("Card", "Flowchart", "flowChartPunchedCard", [[0.2, 0], [1, 0], [1, 1], [0, 1], [0, 0.2]]),
  fcMerge: fixed("Merge", "Flowchart", "flowChartMerge", [[0, 0], [1, 0], [0.5, 1]], {textInset: [0, 0.25, 0.5, 0.25], sites: [[0.5, 0], [0.75, 0.5], [0.5, 1], [0.25, 0.5]]}),
  fcExtract: fixed("Extract", "Flowchart", "flowChartExtract", [[0.5, 0], [1, 1], [0, 1]], {textInset: [0.5, 0.25, 0, 0.25], sites: [[0.5, 0], [0.75, 0.5], [0.5, 1], [0.25, 0.5]]}),
  fcSort: {name: "Sort", group: "Flowchart", pptx: "flowChartSort", textInset: [0.25, 0.25, 0.25, 0.25], path: (w, h) => poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]),
    details: (w, h) => [{d: `M0 ${round(h / 2)}H${round(w)}`, line: true}]},
  fcDelay: {name: "Delay", group: "Flowchart", pptx: "flowChartDelay", textInset: [0, 0.15, 0, 0],
    path: (w, h) => `M0 0H${round(w / 2)}A${round(w / 2)} ${round(h / 2)} 0 0 1 ${round(w / 2)} ${round(h)}H0Z`},
  fcDatabase: {name: "Database", group: "Flowchart", pptx: "flowChartMagneticDisk", textInset: [0.25, 0, 0, 0],
    path: (w, h) => `M0 ${round(h / 8)}A${round(w / 2)} ${round(h / 8)} 0 0 1 ${round(w)} ${round(h / 8)}V${round(h * 7 / 8)}A${round(w / 2)} ${round(h / 8)} 0 0 1 0 ${round(h * 7 / 8)}Z`,
    details: (w, h) => [{d: ellipsePath(w / 2, h / 8, w / 2, h / 8), shade: 0.25}]},
  fcDisplay: {name: "Display", group: "Flowchart", pptx: "flowChartDisplay", textInset: [0, 0.17, 0, 0.17],
    path: (w, h) => `M0 ${round(h / 2)}L${round(w / 6)} 0H${round(w * 5 / 6)}A${round(w / 6)} ${round(h / 2)} 0 0 1 ${round(w * 5 / 6)} ${round(h)}H${round(w / 6)}Z`},
  fcStoredData: {name: "Stored data", group: "Flowchart", pptx: "flowChartOnlineStorage", textInset: [0, 0.17, 0, 0.17],
    path: (w, h) => `M${round(w / 6)} 0H${round(w)}A${round(w / 6)} ${round(h / 2)} 0 0 0 ${round(w)} ${round(h)}H${round(w / 6)}A${round(w / 6)} ${round(h / 2)} 0 0 1 ${round(w / 6)} 0Z`},
  fcCollate: {name: "Collate", group: "Flowchart", pptx: "flowChartCollate", path: (w, h) => polys([[0, 0], [w, 0], [w / 2, h / 2]], [[w / 2, h / 2], [w, h], [0, h]])},
  fcSummingJunction: {name: "Summing junction", group: "Flowchart", pptx: "flowChartSummingJunction", path: (w, h) => ellipsePath(w / 2, h / 2, w / 2, h / 2),
    details: (w, h) => { const k = Math.SQRT1_2 / 2; return [{d: `M${round(w * (0.5 - k))} ${round(h * (0.5 - k))}L${round(w * (0.5 + k))} ${round(h * (0.5 + k))}M${round(w * (0.5 + k))} ${round(h * (0.5 - k))}L${round(w * (0.5 - k))} ${round(h * (0.5 + k))}`, line: true}]; }},
  fcOr: {name: "Or", group: "Flowchart", pptx: "flowChartOr", path: (w, h) => ellipsePath(w / 2, h / 2, w / 2, h / 2),
    details: (w, h) => [{d: `M${round(w / 2)} 0V${round(h)}M0 ${round(h / 2)}H${round(w)}`, line: true}]},

  // ---- Math ---- (adj: stroke thickness)
  mathPlus: {name: "Plus", group: "Math", pptx: "mathPlus", adj: 0.24, knob: (w, h) => line(0.12 * Math.min(w, h), h / 2, 0.12 * Math.min(w, h), h / 2 - Math.min(w, h) / 2),
    path: (w, h, a) => poly(plusPts(w, h, a * Math.min(w, h) / 2, 0.12 * Math.min(w, h)))},
  mathMinus: {name: "Minus", group: "Math", pptx: "mathMinus", adj: 0.24, knob: (w, h) => line(0.12 * w, h / 2, 0.12 * w, h / 2 - Math.min(w, h) / 2),
    path: (w, h, a) => { const ht = a * Math.min(w, h) / 2; return poly(rectPts(0.12 * w, h / 2 - ht, 0.76 * w, 2 * ht)); }},
  mathMultiply: {name: "Multiply", group: "Math", pptx: "mathMultiply", adj: 0.24, path: (w, h, a) => {
    const turned = plusPts(2, 2, a, 0).map(([x, y]) => [(x - 1 - (y - 1)) * Math.SQRT1_2, (x - 1 + (y - 1)) * Math.SQRT1_2]);
    const m = 0.1 * Math.min(w, h);
    return poly(fitPoints([turned], m, m, w - m, h - m)[0]);
  }},
  mathDivide: {name: "Divide", group: "Math", pptx: "mathDivide", adj: 0.2, knob: (w, h) => line(0.12 * w, h / 2, 0.12 * w, h / 2 - Math.min(w, h) / 2), path: (w, h, a) => {
    const m = Math.min(w, h), ht = a * m / 2, r = Math.max(ht * 1.2, m * 0.06), gap = m * 0.08;
    return poly(rectPts(0.12 * w, h / 2 - ht, 0.76 * w, 2 * ht)) + ellipsePath(w / 2, h / 2 - ht - gap - r, r, r) + ellipsePath(w / 2, h / 2 + ht + gap + r, r, r);
  }},
  mathEqual: {name: "Equal", group: "Math", pptx: "mathEqual", adj: 0.2, knob: (w, h) => line(0.12 * w, h / 2, 0.12 * w, h / 2 - Math.min(w, h) / 2), path: (w, h, a) => {
    const m = Math.min(w, h), ht = a * m / 2, gap = m * 0.06;
    return polys(rectPts(0.12 * w, h / 2 - gap - 2 * ht, 0.76 * w, 2 * ht), rectPts(0.12 * w, h / 2 + gap, 0.76 * w, 2 * ht));
  }},
  mathNotEqual: {name: "Not equal", group: "Math", pptx: "mathNotEqual", adj: 0.2, knob: (w, h) => line(0.12 * w, h / 2, 0.12 * w, h / 2 - Math.min(w, h) / 2), path: (w, h, a) => {
    const m = Math.min(w, h), ht = a * m / 2, gap = m * 0.06;
    return polys(rectPts(0.12 * w, h / 2 - gap - 2 * ht, 0.76 * w, 2 * ht), rectPts(0.12 * w, h / 2 + gap, 0.76 * w, 2 * ht), barPts([0.62 * w, 0.08 * h], [0.38 * w, 0.92 * h], 2 * ht));
  }},

  // ---- Icons ---- (not in the gallery: the Icons picker inserts them; the path is the element's own iconPath in a 24-unit box)
  icon: {name: "Icon", group: null, pptx: null, viewBox: ICON_BOX, path: () => ""},
};

/** The gallery groups, in order. */
export const GEOM_GROUPS = ["Basic", "Arrows", "Stars & banners", "Callouts", "Flowchart", "Math"];

/**
 * Pure function. The preset of a shape (Rectangle for an unknown key).
 *
 * @param {string} key
 * @returns {object}
 *
 * @example geomOf("ellipse").name // "Ellipse"
 * @example geomOf("nope").name // "Rectangle"
 */
export function geomOf(key) {
  return GEOMS[key] ?? GEOMS.rect;
}

/**
 * Pure function. A shape's adjustment value: its own, else its preset's default.
 *
 * @example adjOf({geom: "roundRect"}) // 0.36
 * @example adjOf({geom: "roundRect", adj: 0.1}) // 0.1
 */
export function adjOf(el) {
  return el.adj ?? geomOf(el.geom).adj ?? 0;
}

/**
 * Pure function. The SVG path of a shape element's geometry (an icon's path is in its 24-unit box).
 *
 * @param {{geom: string, w: number, h: number, adj?: number, iconPath?: string}} el
 * @returns {string}
 *
 * @example geomPath({geom: "rect", w: 10, h: 5}) // "M0 0H10V5H0Z"
 * @example geomPath({geom: "triangle", w: 10, h: 10}) // "M5 0L10 10L0 10Z"
 */
export function geomPath(el) {
  if (el.geom === "icon") return el.iconPath ?? "";
  return geomOf(el.geom).path(el.w, el.h, adjOf(el));
}

/**
 * Pure function. The paths a shape draws behind (`back`) and over (`details`) its outline.
 *
 * @param {object} el
 * @returns {{back: string[], details: {d: string, shade?: number, line?: boolean}[]}}
 *
 * @example geomExtras({geom: "rect", w: 10, h: 10}) // {back: [], details: []}
 * @example geomExtras({geom: "cube", w: 100, h: 100}).details.length // 2
 */
export function geomExtras(el) {
  const g = geomOf(el.geom), a = adjOf(el);
  return {back: g.back?.(el.w, el.h, a) ?? [], details: g.details?.(el.w, el.h, a) ?? []};
}

/**
 * Pure function. A shape's text inset as box fractions [top, right, bottom, left], or null for a plain box.
 *
 * @example geomTextInset({geom: "calloutRect"}) // [0, 0, 0.22, 0]
 * @example geomTextInset({geom: "rect"}) // null
 */
export function geomTextInset(el) {
  return GEOMS[el.geom]?.textInset ?? null;
}

/**
 * Pure function. Where a shape's adjustment handle sits in slide coordinates (flip and rotation included), or null
 * when its preset has no adjustment.
 *
 * @param {object} el - shape with x, y, w, h, rot, flipH, flipV, geom, adj
 * @returns {{x: number, y: number}|null}
 *
 * @example adjHandlePoint({geom: "roundRect", x: 0, y: 0, w: 100, h: 50, rot: 0}) // {x: 9, y: 0}
 * @example adjHandlePoint({geom: "rect", x: 0, y: 0, w: 10, h: 10}) // null
 */
export function adjHandlePoint(el) {
  const g = GEOMS[el.geom];
  if (!g?.knob) return null;
  const p = g.knob(el.w, el.h).at(adjOf(el));
  return boxToSlide(el, el.flipH ? el.w - p.x : p.x, el.flipV ? el.h - p.y : p.y);
}

/**
 * Pure function. The adjustment value for a pointer at slide point p dragging the handle (clamped to 0–1).
 *
 * @param {object} el
 * @param {{x: number, y: number}} p
 * @returns {number}
 *
 * @example adjFromPoint({geom: "roundRect", x: 0, y: 0, w: 100, h: 50, rot: 0}, {x: 12.5, y: 3}) // 0.5
 */
export function adjFromPoint(el, p) {
  const local = slideToBox(el, p);
  const q = {x: el.flipH ? el.w - local.x : local.x, y: el.flipV ? el.h - local.y : local.y};
  const a = GEOMS[el.geom].knob(el.w, el.h).from(q);
  return Math.round(Math.min(1, Math.max(0, a)) * 1000) / 1000;
}

/**
 * Pure function. A point of an element's box (x, y from its top-left, unrotated) in slide coordinates.
 *
 * @example boxToSlide({x: 10, y: 10, w: 20, h: 20, rot: 180}, 0, 0) // {x: 30, y: 30}
 */
function boxToSlide(el, bx, by) {
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2, a = (el.rot ?? 0) * DEG;
  const dx = bx - el.w / 2, dy = by - el.h / 2;
  return {x: round(cx + dx * Math.cos(a) - dy * Math.sin(a)), y: round(cy + dx * Math.sin(a) + dy * Math.cos(a))};
}

/**
 * Pure function. A slide point in an element's box coordinates (x, y from its top-left, unrotated).
 *
 * @example slideToBox({x: 10, y: 10, w: 20, h: 20, rot: 180}, {x: 30, y: 30}) // {x: 0, y: 0}
 */
function slideToBox(el, p) {
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2, a = -(el.rot ?? 0) * DEG;
  const dx = p.x - cx, dy = p.y - cy;
  return {x: round(el.w / 2 + dx * Math.cos(a) - dy * Math.sin(a)), y: round(el.h / 2 + dx * Math.sin(a) + dy * Math.cos(a))};
}

/**
 * Pure function. A shape's connection sites in slide coordinates, rotation included.
 *
 * @param {object} el - shape element with x, y, w, h, rot
 * @returns {{x: number, y: number}[]}
 *
 * @example connectionSites({geom: "rect", x: 0, y: 0, w: 10, h: 10, rot: 0})[1] // {x: 10, y: 5}
 * @example connectionSites({geom: "triangle", x: 0, y: 0, w: 10, h: 10, rot: 0})[0] // {x: 5, y: 0}
 */
export function connectionSites(el) {
  const g = GEOMS[el.geom];
  const sites = typeof g?.sites === "function" ? g.sites(adjOf(el)) : g?.sites ?? SIDES;
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2, a = (el.rot ?? 0) * Math.PI / 180;
  return sites.map(([fx, fy]) => {
    const dx = (el.flipH ? 1 - fx : fx) * el.w - el.w / 2, dy = (el.flipV ? 1 - fy : fy) * el.h - el.h / 2;
    return {x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a)};
  });
}
