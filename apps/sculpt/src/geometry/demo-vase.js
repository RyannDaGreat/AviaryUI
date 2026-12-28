/**
 * Demo sculpt: "Ornate Vase". A lathe profile (foot, belly, shoulder, neck, flared lip with a wavy rim) with a hollow
 * inside, cut with fluting on the lower belly, a relief band of leaves between two gold rings, two rows of overlapping
 * scallops on the shoulder, three rings of beads and two scrolling loop handles. One signed distance field.
 * Paint: blue-and-white glaze (cobalt leaves, flutes, scallops, neck bands and handles on white porcelain), gold
 * rings, beads and rim, gold wear on the ridges, glaze pooling in the creases.
 */

import { meshFromSdf } from './sdf-mesh.js';
import { clamp, mix, smoothstep, smin, smax, sdCapsule } from './sdf.js';
import { noise3, fbm3 } from './noise.js';

// ---- Mesher settings
const CELLS = 150; // grid cells across the largest bounds axis (about 0.0124 units per cell)
const LIPSCHITZ = 1.3;
const BOUNDS = { min: [-0.72, -0.93, -0.6], max: [0.72, 0.93, 0.6] }; // hugs the vase and handles
const TWO_PI = 2 * Math.PI;

// ---- Part ids (distance of each part after a field call; paint picks the nearest part)
const BODY = 0, GOLD = 1, HANDLE = 2, PART_COUNT = 3;
const PART = new Float64Array(PART_COUNT);
const FAR = 10;

// ---- Lathe profile: [y, outer radius] control points, joined by cardinal cubic Hermite interpolation.
const PROFILE = [
  [-0.9, 0.29], [-0.87, 0.325], [-0.81, 0.315], [-0.76, 0.225], [-0.7, 0.2], [-0.62, 0.26], [-0.5, 0.4], [-0.35, 0.505],
  [-0.15, 0.565], [0.05, 0.55], [0.2, 0.47], [0.34, 0.345], [0.45, 0.235], [0.56, 0.18], [0.7, 0.165], [0.8, 0.21], [0.88, 0.3], [0.92, 0.33],
];
const Y_BOTTOM = -0.9, Y_TOP = 0.92;
const TABLE_SIZE = 1024; // samples of the profile; linear interpolation between them
const WALL = 0.058; // wall thickness (about 5 cells)
const FLOOR_Y = -0.62; // inside bottom of the hollow
const BOTTOM_ROUND = 0.03, RIM_ROUND = 0.012;
const RIM_WAVES = 11, RIM_WAVE_HEIGHT = 0.028; // the lip's rim rises and falls around the circumference

// ---- Mouldings: gold rings along the profile [y, tube radius]
const RINGS = [[-0.855, 0.02], [-0.17, 0.02], [0.095, 0.02], [0.46, 0.022], [0.62, 0.016], [0.75, 0.014]];
const RING_BLEND = 0.012;

// ---- Beads: rings of spheres [y, count, radius, phase]
const BEADS = [[-0.8, 40, 0.019, 0], [0.145, 46, 0.017, 0.5], [0.5, 24, 0.017, 0]];
const BEAD_RANGE = 0.06; // beads are only evaluated this close (vertically) to their ring

// ---- Fluting on the lower belly
const FLUTE_COUNT = 20, FLUTE_DEPTH = 0.024;
const FLUTE_Y0 = -0.6, FLUTE_Y1 = -0.2, FLUTE_TIP = 0.1; // flute extent and the length over which it tapers to a point

// ---- Leaf band: vertical leaves tilted alternately, rooted at the bottom of the band
const LEAF_COUNT = 12, LEAF_CENTRE_Y = -0.04, LEAF_HALF_LENGTH = 0.14, LEAF_HALF_WIDTH = 0.07, LEAF_TILT = 0.38, LEAF_RELIEF = 0.022;
const LEAF_RIB = 0.0085; // midrib half width
const LEAF_VEIN_FREQ = 85, LEAF_VEIN_SWEEP = 1.3, LEAF_VEIN_DEPTH = 0.28; // side veins: spacing, sweep toward the tip, depth
const LEAF_Y_RANGE = 0.2; // leaves are only evaluated within this height of LEAF_CENTRE_Y

// ---- Shoulder scallops: two rows of raised discs [y, phase] (phase is a fraction of the pitch)
const SCALLOP_COUNT = 26, SCALLOP_RADIUS = 0.062, SCALLOP_RELIEF = 0.016;
const SCALLOP_ROWS = [[0.215, 0], [0.3, 0.5]];
const SCALLOP_STROKE = 0.011, SCALLOP_WASH = 0.45; // painted arc width and the wash strength
const SCALLOP_Y0 = 0.15, SCALLOP_Y1 = 0.375; // the scallops are evaluated in this height range

// ---- Handles: Catmull-Rom paths in the XY plane [x, y, radius], mirrored to x < 0
const HANDLE_PATH = [
  [0.1, 0.57, 0.05], [0.2, 0.67, 0.05], [0.33, 0.75, 0.047], [0.47, 0.745, 0.045], [0.56, 0.66, 0.045], [0.58, 0.53, 0.048], [0.52, 0.41, 0.05], [0.42, 0.34, 0.055], [0.3, 0.32, 0.06],
];
const HANDLE_CURL = [[0.47, 0.745, 0.042], [0.55, 0.805, 0.038], [0.63, 0.795, 0.034], [0.66, 0.725, 0.032], [0.61, 0.68, 0.03], [0.565, 0.71, 0.028]]; // scroll at the top
const HANDLE_SEGMENTS_PER_SPAN = 7;
const HANDLE_BOUND = { x0: 0.08, x1: 0.72, y0: 0.22, y1: 0.88, z: 0.1 }; // box around the handle
const HANDLE_BLEND = 0.04;
const HANDLE_RIB_COUNT = 56, HANDLE_RIB_DEPTH = 0.0035; // twisted-cord relief along the handle

// ---- Culling and detail ranges
const DETAIL_RANGE = 0.06; // surface details are only evaluated this close to the lathe surface
const CRACKLE_DEPTH = 0.0007;

// ---- Paint (linear rgb)
const PORCELAIN = [0.78, 0.8, 0.84];
const PORCELAIN_SHADE = [0.5, 0.6, 0.72];
const COBALT = [0.012, 0.05, 0.32];
const COBALT_DEEP = [0.004, 0.016, 0.14];
const GOLD_PAINT = [0.95, 0.6, 0.13];
const GOLD_DEEP = [0.45, 0.25, 0.04];
const CAVITY_POOL = 3.0; // cavity -> glaze pooling gain (deeper blue in creases)
const RIDGE_GOLD_START = 0.12; // -cavity above this wears through to gold (only the sharpest ridges)
const NECK_BANDS = [[0.52, 0.55], [0.64, 0.7], [0.775, 0.82]]; // cobalt bands on the neck [y0, y1]
const FOOT_BAND = [-0.8, -0.745];
const INSIDE_OFFSET = 0.045; // below the outer surface by more than this (flute grooves are shallower) is the hollow's inner wall
const INSIDE_PAINT = 0.12; // fraction of the outside decoration that shows inside the hollow
const PAINT_EDGE = 0.006; // softness of painted edges

/**
 * Pure function. Cardinal-spline (finite difference tangents) value at y through control points [y, value].
 * Points must have increasing y; y is clamped to the first and last point.
 *
 * @param {number[][]} pts
 * @param {number} y
 * @returns {number}
 *
 * @example hermiteAt([[0, 0], [1, 1], [2, 4]], 1) // 1
 * @example hermiteAt([[0, 0], [1, 1], [2, 0]], 1.5) // 0.625
 */
export function hermiteAt(pts, y) {
  const n = pts.length;
  let i = 0;
  while (i < n - 2 && y > pts[i + 1][0]) i++;
  const [y0, v0] = pts[i], [y1, v1] = pts[i + 1];
  const tangent = (k) => {
    const a = pts[Math.max(k - 1, 0)], b = pts[Math.min(k + 1, n - 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const h = y1 - y0, t = clamp((y - y0) / h, 0, 1), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * h * tangent(i) + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * h * tangent(i + 1);
}

/**
 * Pure function. Samples the lathe profile into tables: radius and the slope correction 1 / sqrt(1 + r'^2), which turns
 * the horizontal distance to the surface into a closer estimate of the true distance.
 *
 * @param {number[][]} pts - [y, radius] control points
 * @param {number} count - samples (>= 2)
 * @returns {{radius: Float64Array, scale: Float64Array}}
 *
 * @example buildProfileTable([[0, 1], [1, 1]], 3).radius // Float64Array [1, 1, 1]
 */
export function buildProfileTable(pts, count) {
  const y0 = pts[0][0], y1 = pts[pts.length - 1][0];
  const radius = new Float64Array(count), scale = new Float64Array(count);
  for (let i = 0; i < count; i++) radius[i] = hermiteAt(pts, y0 + ((y1 - y0) * i) / (count - 1));
  const step = (y1 - y0) / (count - 1);
  for (let i = 0; i < count; i++) {
    const slope = (radius[Math.min(i + 1, count - 1)] - radius[Math.max(i - 1, 0)]) / (step * (Math.min(i + 1, count - 1) - Math.max(i - 1, 0)));
    scale[i] = 1 / Math.sqrt(1 + slope * slope);
  }
  return { radius, scale };
}

const TABLE = buildProfileTable(PROFILE, TABLE_SIZE);
const TABLE_Y0 = PROFILE[0][0], TABLE_STEP = (PROFILE[PROFILE.length - 1][0] - PROFILE[0][0]) / (TABLE_SIZE - 1);

/**
 * Pure function. Profile radius at height y (linear interpolation of the table; clamped at the ends).
 *
 * @param {number} y
 * @returns {number}
 *
 * @example Math.abs(profileRadius(-0.15) - 0.565) < 0.001 // true (belly)
 */
export function profileRadius(y) {
  const f = clamp((y - TABLE_Y0) / TABLE_STEP, 0, TABLE_SIZE - 1.001), i = Math.floor(f), t = f - i;
  return TABLE.radius[i] + (TABLE.radius[i + 1] - TABLE.radius[i]) * t;
}

/**
 * Pure function. Slope correction at height y (see buildProfileTable).
 *
 * @param {number} y
 * @returns {number} in (0, 1]
 *
 * @example profileScale(-0.15) > 0.99 // true (belly is vertical there)
 */
function profileScale(y) {
  const f = clamp((y - TABLE_Y0) / TABLE_STEP, 0, TABLE_SIZE - 1.001), i = Math.floor(f), t = f - i;
  return TABLE.scale[i] + (TABLE.scale[i + 1] - TABLE.scale[i]) * t;
}

/**
 * Pure function. Catmull-Rom points through control points [x, y, radius] -> flat knots [x, y, z=0, radius].
 *
 * @param {number[][]} pts
 * @param {number} perSpan - samples per span
 * @returns {number[]} flat array, 4 numbers per knot
 *
 * @example splineKnots([[0, 0, 1], [1, 0, 1], [2, 0, 1]], 2).length // 20 (5 knots)
 */
export function splineKnots(pts, perSpan) {
  const out = [];
  const at = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let s = 0; s < perSpan + (i === pts.length - 2 ? 1 : 0); s++) {
      const t = s / perSpan, t2 = t * t, t3 = t2 * t;
      const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push(cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1]), 0, cr(p0[2], p1[2], p2[2], p3[2]));
    }
  }
  return out;
}

const HANDLE_MAIN = splineKnots(HANDLE_PATH, HANDLE_SEGMENTS_PER_SPAN);
const HANDLE_SCROLL = splineKnots(HANDLE_CURL, HANDLE_SEGMENTS_PER_SPAN);

/**
 * Pure function. Distance to a chain of round-cone segments; knots are flat [x, y, z, radius].
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number[]} k
 * @returns {number}
 *
 * @example chainDist(0, 1, 0, [0, 0, 0, 0.5, 0, 1, 0, 0.5]) // -0.5
 */
function chainDist(x, y, z, k) {
  let d = Infinity;
  for (let i = 0; i + 7 < k.length; i += 4) {
    d = Math.min(d, sdCapsule(x, y, z, k[i], k[i + 1], k[i + 2], k[i + 4], k[i + 5], k[i + 6], k[i + 3], k[i + 7]));
  }
  return d;
}

/**
 * Near-pure function (writes CELL.index, the sector index). Angle of (x, z) relative to the centre of its nearest
 * sector when the circle is cut into n sectors, in (-pi/n, pi/n].
 *
 * @param {number} theta - atan2(z, x)
 * @param {number} n - sector count
 * @param {number} phase - sector offset as a fraction of a sector
 * @returns {number}
 *
 * @example Math.abs(sectorAngle(0.1, 10, 0) - 0.1) < 1e-12 // true (already near the centre of sector 0)
 * @example Math.abs(sectorAngle(Math.PI / 5, 10, 0)) < 1e-12 // true (a full sector away)
 */
export function sectorAngle(theta, n, phase) {
  const pitch = TWO_PI / n;
  const k = Math.round(theta / pitch - phase);
  CELL.index = k;
  return theta - (k + phase) * pitch;
}
const CELL = { index: 0 }; // sector index written by sectorAngle

/**
 * Pure function. Raised-leaf relief height in [0, 1] at arc offset s (from the sector centre), height v above the band
 * centre, for a leaf tilted by `tilt` radians: a pointed oval with a midrib groove.
 *
 * @param {number} s
 * @param {number} v
 * @param {number} tilt - radians (sign alternates between neighbours)
 * @returns {number}
 *
 * @example leafRelief(0, 0, 0) > 0.6 // true (leaf centre; the midrib is a shallow groove)
 * @example leafRelief(0.2, 0, 0) // 0
 */
export function leafRelief(s, v, tilt) {
  const c = Math.cos(tilt), sn = Math.sin(tilt);
  const u = v * c + s * sn, w = s * c - v * sn;
  const q = u / LEAF_HALF_LENGTH;
  if (q > 1 || q < -1) return 0;
  const half = LEAF_HALF_WIDTH * (1 - q * q) + 1e-6;
  const e = Math.abs(w) / half;
  if (e >= 1) return 0;
  const body = smoothstep(1, 0.55, e);
  const vein = 0.5 + 0.5 * Math.sin((u + LEAF_VEIN_SWEEP * Math.abs(w)) * LEAF_VEIN_FREQ);
  return body * (1 - 0.35 * Math.exp(-(w * w) / (LEAF_RIB * LEAF_RIB)) - LEAF_VEIN_DEPTH * vein * smoothstep(0.03, 0.06, Math.abs(w)));
}

/**
 * Pure function. Raised-disc relief height in [0, 1] of one scallop at offset (s, v) from its centre.
 *
 * @param {number} s
 * @param {number} v
 * @returns {number}
 *
 * @example scallopRelief(0, 0) // 1
 * @example scallopRelief(0.1, 0) // 0
 */
export function scallopRelief(s, v) {
  const r = Math.sqrt(s * s + v * v);
  return smoothstep(SCALLOP_RADIUS, SCALLOP_RADIUS * 0.7, r);
}

/**
 * Pure function. Fluting profile in [0, 1] (1 = groove centre) at angle theta and height y; the grooves taper to points.
 *
 * @param {number} theta
 * @param {number} y
 * @returns {number}
 *
 * @example fluteGroove(0, -0.4) > 0.9 // true (groove centre mid-belly)
 * @example fluteGroove(0, 0.5) // 0
 */
export function fluteGroove(theta, y) {
  const mask = smoothstep(FLUTE_Y0, FLUTE_Y0 + FLUTE_TIP, y) * smoothstep(FLUTE_Y1, FLUTE_Y1 - FLUTE_TIP, y);
  if (mask <= 0) return 0;
  const s = 0.5 + 0.5 * Math.cos(theta * FLUTE_COUNT);
  return smoothstep(1 - 0.7 * mask, 1 - 0.7 * mask + 0.3, s) * mask;
}

/**
 * Pure function. Distance to the outer lathe surface: profile with a flat bottom and a wavy flared rim (solid inside).
 *
 * @param {number} rho - distance from the Y axis
 * @param {number} y
 * @param {number} theta - atan2(z, x), used only for the rim waves
 * @returns {number}
 *
 * @example Math.abs(outerDist(0.565, -0.15, 0)) < 0.01 // true (belly surface)
 * @example outerDist(0, 0, 0) < 0 // true (solid inside)
 */
function outerDist(rho, y, theta) {
  let d = (rho - profileRadius(y)) * profileScale(y);
  d = smax(d, Y_BOTTOM - y, BOTTOM_ROUND);
  return smax(d, y - (Y_TOP + RIM_WAVE_HEIGHT * Math.cos(theta * RIM_WAVES)), RIM_ROUND);
}

/**
 * Pure function. Cuts the hollow inside (a wall of WALL thickness, floor at FLOOR_Y) out of the solid distance d. The
 * hollow shrinks where a flute groove dents the outside, so the wall keeps its thickness.
 *
 * @param {number} d - solid distance
 * @param {number} rho
 * @param {number} y
 * @param {number} groove - fluteGroove at this point, in [0, 1]
 * @returns {number}
 *
 * @example hollowOut(-0.3, 0, 0, 0) > 0 // true (the axis is inside the hollow)
 * @example hollowOut(-0.01, 0.56, -0.15, 0) < 0 // true (inside the wall)
 */
function hollowOut(d, rho, y, groove) {
  const inner = Math.max((rho - (profileRadius(y) - WALL)) * profileScale(y) + FLUTE_DEPTH * groove, FLOOR_Y - y);
  return smax(d, -inner, RIM_ROUND);
}

/**
 * Near-pure function (writes PART[GOLD]). Gold mouldings and bead rings near the vase surface, as one distance.
 *
 * @param {number} rho
 * @param {number} y
 * @param {number} theta
 * @returns {number} distance to the nearest ring or bead
 *
 * @example mouldingDist(0.565 + 0.02, -0.17, 0) < 0.03 // true (near the lower ring of the leaf band)
 */
function mouldingDist(rho, y, theta) {
  let d = FAR;
  for (let i = 0; i < RINGS.length; i++) {
    const ring = RINGS[i];
    if (Math.abs(y - ring[0]) > ring[1] + RING_BLEND * 2) continue;
    d = Math.min(d, Math.sqrt((rho - profileRadius(ring[0])) ** 2 + (y - ring[0]) ** 2) - ring[1]);
  }
  for (let i = 0; i < BEADS.length; i++) {
    const [by, count, br, phase] = BEADS[i];
    if (Math.abs(y - by) > BEAD_RANGE) continue;
    const a = sectorAngle(theta, count, phase);
    const rb = profileRadius(by);
    const u = rho * Math.cos(a) - rb, w = rho * Math.sin(a);
    d = Math.min(d, Math.sqrt(u * u + (y - by) * (y - by) + w * w) - br);
  }
  return d;
}

/**
 * Near-pure function (writes the module PART buffer). Signed distance of the vase. Far from the surface only the
 * smooth lathe is evaluated; reliefs, mouldings and handles are added within their ranges.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example vaseField(0.565, -0.15, 0) < 0.01 // true (on the belly)
 */
export function vaseField(x, y, z) {
  PART.fill(FAR);
  const rho = Math.sqrt(x * x + z * z);
  const ax = Math.abs(x);
  let handle = FAR;
  const bx = Math.max(HANDLE_BOUND.x0 - ax, ax - HANDLE_BOUND.x1, 0), by = Math.max(HANDLE_BOUND.y0 - y, y - HANDLE_BOUND.y1, 0), bz = Math.max(Math.abs(z) - HANDLE_BOUND.z, 0);
  const handleBound = Math.sqrt(bx * bx + by * by + bz * bz);
  if (handleBound < HANDLE_BLEND) {
    handle = Math.min(chainDist(ax, y, z, HANDLE_MAIN), chainDist(ax, y, z, HANDLE_SCROLL));
    if (handle < DETAIL_RANGE) handle += HANDLE_RIB_DEPTH * Math.sin((Math.atan2(y - 0.55, ax - 0.35) * HANDLE_RIB_COUNT) / 4 + (y + ax) * HANDLE_RIB_COUNT);
    PART[HANDLE] = handle;
  } else handle = handleBound;
  const bodyBound = Math.abs(rho - profileRadius(y)) * profileScale(y);
  if (bodyBound > DETAIL_RANGE + 0.05) return Math.min(bodyBound - 0.05, handle);
  const theta = Math.atan2(z, x);
  let d = outerDist(rho, y, theta);
  const groove = y > FLUTE_Y0 - 0.01 && y < FLUTE_Y1 + 0.01 ? fluteGroove(theta, y) : 0;
  if (Math.abs(d) < DETAIL_RANGE) d = addReliefs(d, rho, y, theta, groove);
  d = hollowOut(d, rho, y, groove);
  const gold = mouldingDist(rho, y, theta);
  PART[BODY] = d;
  PART[GOLD] = gold;
  d = smin(d, gold, RING_BLEND);
  return smin(d, handle, HANDLE_BLEND);
}

/**
 * Near-pure function (writes the module CELL scratch value). Adds the fluting, leaf relief, scallops and glaze
 * crackle to the lathe distance d.
 *
 * @param {number} d - lathe distance
 * @param {number} rho
 * @param {number} y
 * @param {number} theta
 * @param {number} groove - fluteGroove(theta, y)
 * @returns {number} distance with the surface details
 *
 * @example addReliefs(0, 0.5, 0.9, 0, 0) // 0 (no detail at the lip, apart from a hair of crackle)
 */
function addReliefs(d, rho, y, theta, groove) {
  d += FLUTE_DEPTH * groove;
  if (Math.abs(y - LEAF_CENTRE_Y) < LEAF_Y_RANGE) {
    const a = sectorAngle(theta, LEAF_COUNT, 0);
    d -= LEAF_RELIEF * leafRelief(rho * a, y - LEAF_CENTRE_Y, CELL.index % 2 ? LEAF_TILT : -LEAF_TILT);
  }
  if (y > SCALLOP_Y0 && y < SCALLOP_Y1) {
    let relief = 0;
    for (let i = 0; i < SCALLOP_ROWS.length; i++) {
      const a = sectorAngle(theta, SCALLOP_COUNT, SCALLOP_ROWS[i][1]);
      relief = Math.max(relief, scallopRelief(rho * a, y - SCALLOP_ROWS[i][0]));
    }
    d -= SCALLOP_RELIEF * relief;
  }
  return d + CRACKLE_DEPTH * noise3(rho * 40, y * 40, theta * 8);
}

/**
 * Pure function. Index of the smallest of the part distances.
 *
 * @param {Float64Array} parts
 * @returns {number}
 *
 * @example nearestPart(Float64Array.from([3, 1, 2])) // 1
 */
function nearestPart(parts) {
  let best = 0;
  for (let i = 1; i < parts.length; i++) if (parts[i] < parts[best]) best = i;
  return best;
}

/**
 * Pure function. Blends colour b into out in place by t (clamped to [0, 1]).
 *
 * @param {Float32Array|number[]} out
 * @param {number[]} b
 * @param {number} t
 * @returns {Float32Array|number[]} out
 *
 * @example blendInto([0, 0, 0], [1, 1, 1], 0.5) // [0.5, 0.5, 0.5]
 */
function blendInto(out, b, t) {
  const k = clamp(t, 0, 1);
  out[0] = mix(out[0], b[0], k); out[1] = mix(out[1], b[1], k); out[2] = mix(out[2], b[2], k);
  return out;
}

/**
 * Pure function. 1 inside the height interval [y0, y1] with soft painted edges, 0 outside.
 *
 * @param {number} y
 * @param {number[]} band - [y0, y1]
 * @returns {number}
 *
 * @example paintBand(0.6, [0.5, 0.7]) // 1
 * @example paintBand(0.9, [0.5, 0.7]) // 0
 */
function paintBand(y, band) {
  return smoothstep(band[0] - PAINT_EDGE, band[0] + PAINT_EDGE, y) * smoothstep(band[1] + PAINT_EDGE, band[1] - PAINT_EDGE, y);
}

/**
 * Near-pure function (calls vaseField, which writes PART; and sectorAngle, which writes CELL). Linear rgb paint of the
 * vase at a surface point: porcelain glaze with cobalt decoration and gold trim.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} nx
 * @param {number} ny
 * @param {number} nz
 * @param {number} cavity - > 0 in creases, < 0 on ridges
 * @param {Float32Array|number[]} out - receives rgb
 * @returns {Float32Array|number[]} out
 *
 * @example paintVase(0.565, -0.15, 0, 1, 0, 0, 0, [0, 0, 0])[2] > 0.5 // true (white glaze is bluish white)
 */
export function paintVase(x, y, z, nx, ny, nz, cavity, out) {
  vaseField(x, y, z);
  const part = nearestPart(PART);
  const rho = Math.sqrt(x * x + z * z);
  const theta = Math.atan2(z, x);
  const pool = clamp(cavity * CAVITY_POOL, 0, 1);
  out[0] = PORCELAIN[0]; out[1] = PORCELAIN[1]; out[2] = PORCELAIN[2];
  if (part === GOLD) {
    blendInto(out, GOLD_PAINT, 1);
    blendInto(out, GOLD_DEEP, pool + 0.2 * noise3(x * 25, y * 25, z * 25));
    return out;
  }
  let blue = 0;
  if (part === HANDLE) {
    blue = 0.92 - 0.25 * smoothstep(0.4, 0.8, noise3(x * 30, y * 30, z * 30));
  } else {
    blue = Math.max(
      paintBand(y, FOOT_BAND), NECK_BANDS.reduce((m, b) => Math.max(m, paintBand(y, b)), 0),
      smoothstep(0.35, 0.8, fluteGroove(theta, y)),
      leafPaint(rho, y, theta),
      scallopPaint(rho, y, theta),
    );
    blue = Math.max(blue, smoothstep(Y_TOP - 0.07, Y_TOP - 0.05, y) * (1 - smoothstep(Y_TOP - 0.01, Y_TOP, y)));
    if (rho < profileRadius(y) - INSIDE_OFFSET && y < Y_TOP - 0.05) blue *= INSIDE_PAINT; // the inside is plain glaze
  }
  blendInto(out, COBALT, blue);
  blendInto(out, COBALT_DEEP, blue * (pool + 0.35 * fbm3(x * 9, y * 9, z * 9, 2) + 0.15));
  blendInto(out, PORCELAIN_SHADE, (1 - blue) * pool * 0.7);
  blendInto(out, GOLD_PAINT, smoothstep(RIDGE_GOLD_START, RIDGE_GOLD_START + 0.1, -cavity));
  return out;
}

/**
 * Near-pure function (writes CELL). Painted leaf mask in [0, 1]: the leaf bodies of the relief band, blue; the midrib stays white.
 *
 * @param {number} rho
 * @param {number} y
 * @param {number} theta
 * @returns {number}
 *
 * @example leafPaint(0.56, 0.5, 0) // 0
 */
function leafPaint(rho, y, theta) {
  if (Math.abs(y - LEAF_CENTRE_Y) > LEAF_Y_RANGE) return 0;
  const a = sectorAngle(theta, LEAF_COUNT, 0);
  return smoothstep(0.25, 0.5, leafRelief(rho * a, y - LEAF_CENTRE_Y, CELL.index % 2 ? LEAF_TILT : -LEAF_TILT));
}

/**
 * Near-pure function (writes CELL). Painted scallop mask in [0, 1]: a cobalt arc along the lower edge of each scallop
 * and a light cobalt wash inside every other one.
 *
 * @param {number} rho
 * @param {number} y
 * @param {number} theta
 * @returns {number}
 *
 * @example scallopPaint(0.56, -0.5, 0) // 0
 */
function scallopPaint(rho, y, theta) {
  if (y < SCALLOP_Y0 || y > SCALLOP_Y1) return 0;
  let best = 0;
  for (let i = 0; i < SCALLOP_ROWS.length; i++) {
    const a = sectorAngle(theta, SCALLOP_COUNT, SCALLOP_ROWS[i][1]);
    const s = rho * a, v = y - SCALLOP_ROWS[i][0];
    const r = Math.sqrt(s * s + v * v);
    const arc = (1 - smoothstep(0, SCALLOP_STROKE, Math.abs(r - SCALLOP_RADIUS * 0.8))) * smoothstep(0.1, -0.2, v / SCALLOP_RADIUS);
    const wash = smoothstep(SCALLOP_RADIUS * 0.8, SCALLOP_RADIUS * 0.6, r) * ((CELL.index + i) % 2 ? SCALLOP_WASH : 0);
    best = Math.max(best, arc, wash);
  }
  return best;
}

/**
 * Near-pure function (deterministic geometry; only timing in stats varies). Builds the vase with mesher stats.
 *
 * @returns {{mesh: {positions: Float32Array, indices: Uint32Array, colors: Float32Array}, stats: object}}
 *
 * @example buildVaseWithStats().mesh.indices.length / 3 // ~ 200000
 */
export function buildVaseWithStats() {
  return meshFromSdf({ field: vaseField, color: paintVase, bounds: BOUNDS, cells: CELLS, lipschitz: LIPSCHITZ });
}

/**
 * Near-pure function (deterministic geometry; only build time varies). The Ornate Vase demo sculpt as MeshData.
 *
 * @returns {{positions: Float32Array, indices: Uint32Array, colors: Float32Array}}
 *
 * @example buildVase().indices.length / 3 // ~ 200000
 */
export function buildVase() {
  return buildVaseWithStats().mesh;
}
