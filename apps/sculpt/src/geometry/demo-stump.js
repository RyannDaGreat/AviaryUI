/**
 * Demo sculpt: a mossy tree stump on a patch of forest floor, with flaring bark-covered roots, a sawn top showing
 * growth rings and radial cracks, turkey-tail bracket fungi on its side and a cluster of fly agaric toadstools.
 * Built as one signed distance field, meshed by meshFromSdf, painted per region.
 */

import { meshFromSdf } from './sdf-mesh.js';
import { clamp, mix, smoothstep, smin, smax, sdEllipsoid, sdCapsule, sdCylinderY, sdSphere } from './sdf.js';
import { noise3, fbm3, ridged3, worley3 } from './noise.js';

const CELLS = 172; // grid cells across the bounds -> ~230k triangles
const BOUNDS = { min: [-0.98, -0.76, -0.98], max: [0.98, 0.66, 0.98] };
const LIPSCHITZ = 1.5; // bark grooves and moss displacement steepen the field a little

// Forest floor disc.
const GROUND_TOP = -0.6;
const GROUND_BOTTOM = -0.74;
const GROUND_RADIUS = 0.93;
const GROUND_ROUND = 0.06; // rounded rim radius
const GROUND_BUMP = 0.018; // soil undulation amplitude

// Trunk and roots.
const TRUNK_RADIUS = 0.4;
const TRUNK_TOP = 0.24;
const TRUNK_FLARE = 0.18; // extra radius fraction at the base
const TRUNK_WOBBLE = 0.035; // irregular cross-section amplitude
const TOP_BEVEL = 0.025; // softens the sawn edge
const BARK_THICKNESS = 0.045; // bark rim width on the sawn face
const WOOD_RECESS = 0.012; // the wood sits slightly below the bark rim
const RING_RELIEF = 0.0035; // growth ring relief height
const RING_FREQUENCY = 26; // rings per unit radius
const CRACK_DEPTH = 0.06;
const CRACK_WIDTH = 0.013;
const CRACK_ANGLES = [0.4, 1.9, 2.9, 4.1, 5.3]; // radians, radial checks in the sawn face
const BARK_DEPTH = 0.03; // fissure depth
const ROOT_BLEND = 0.13;
const ROOT_COUNT = 6;
const ROOT_ANGLE_OFFSET = 0.35; // radians, rotates the root crown so no root points straight at the camera
const MOSS_HEIGHT = 0.014;
// Lowest possible sawn-top height (tilt, undulation, recess, rings and cracks all at their minimum): below this the
// top cut cannot affect the field, so it is skipped for speed.
const TOP_LOWEST = TRUNK_TOP - 0.06 - 0.012 - WOOD_RECESS - RING_RELIEF - CRACK_DEPTH;
const ROOT_TOP = 0.28; // roots (radius 0.15 at y -0.05) plus blend radius cannot reach above this

// Fly agaric toadstools: base on the ground, stem bend, height, radii.
const TOADSTOOLS = [
  { base: [0.42, GROUND_TOP, 0.52], lean: [0.12, 1, 0.1], height: 0.44, stemR: 0.045, capR: 0.2, capH: 0.12 },
  { base: [0.66, GROUND_TOP, 0.2], lean: [0.35, 1, -0.05], height: 0.3, stemR: 0.034, capR: 0.14, capH: 0.085 },
  { base: [0.24, GROUND_TOP, 0.74], lean: [-0.1, 1, 0.3], height: 0.15, stemR: 0.032, capR: 0.085, capH: 0.075 },
  { base: [-0.62, GROUND_TOP, 0.45], lean: [-0.25, 1, 0.15], height: 0.22, stemR: 0.03, capR: 0.11, capH: 0.07 },
].map(prepareToadstool);
const CAP_ROUND = 0.03; // underside edge rounding of caps
const WART_SCALE = 30; // wart cells per unit on the caps
const WART_HEIGHT = 0.012;
const SKIRT_HEIGHT = 0.72; // ring position as a fraction of stem height

// Turkey-tail bracket fungi on the trunk: angle around the trunk, height, size.
const BRACKETS = [
  { angle: 2.5, y: -0.05, out: 0.17, wide: 0.2, thick: 0.032 },
  { angle: 2.85, y: 0.06, out: 0.13, wide: 0.15, thick: 0.028 },
  { angle: 2.25, y: -0.17, out: 0.12, wide: 0.14, thick: 0.026 },
  { angle: 3.7, y: -0.02, out: 0.1, wide: 0.12, thick: 0.024 },
].map(prepareBracket);
const BRACKET_BLEND = 0.03;

const PEBBLES = [
  [-0.45, GROUND_TOP, -0.62, 0.07, 0.045, 0.06],
  [-0.72, GROUND_TOP, -0.2, 0.05, 0.035, 0.055],
  [0.7, GROUND_TOP, -0.45, 0.06, 0.04, 0.05],
  [-0.2, GROUND_TOP, 0.78, 0.045, 0.03, 0.04],
];

// Paint (linear rgb).
const BARK_DARK = [0.035, 0.022, 0.014];
const BARK_LIGHT = [0.16, 0.11, 0.07];
const WOOD_LIGHT = [0.62, 0.42, 0.22];
const WOOD_DARK = [0.38, 0.22, 0.1];
const MOSS_DARK = [0.05, 0.16, 0.02];
const MOSS_LIGHT = [0.22, 0.4, 0.05];
const SOIL = [0.07, 0.045, 0.028];
const LEAF_LITTER = [0.32, 0.14, 0.04];
const CAP_RED = [0.62, 0.025, 0.015];
const CAP_ORANGE = [0.85, 0.22, 0.03];
const WART_WHITE = [0.92, 0.88, 0.78];
const STEM_CREAM = [0.82, 0.76, 0.62];
const BRACKET_BANDS = [[0.45, 0.25, 0.1], [0.18, 0.1, 0.05], [0.65, 0.5, 0.3], [0.3, 0.2, 0.12], [0.85, 0.78, 0.62]];
const PEBBLE_GREY = [0.3, 0.3, 0.28];

/**
 * Pure function. Precomputes a toadstool's stem polyline and cap frame (unit up axis u, perpendicular axes a, b).
 *
 * @param {{base: number[], lean: number[], height: number, stemR: number, capR: number, capH: number}} t
 * @returns {object} t plus mid, top (stem points), axis frame and a bounding sphere
 *
 * @example prepareToadstool({base: [0, 0, 0], lean: [0, 1, 0], height: 1, stemR: 0.1, capR: 0.3, capH: 0.2}).top // [0, 1, 0]
 */
function prepareToadstool(t) {
  const l = Math.hypot(t.lean[0], t.lean[1], t.lean[2]);
  const u = [t.lean[0] / l, t.lean[1] / l, t.lean[2] / l];
  const top = [t.base[0] + u[0] * t.height, t.base[1] + u[1] * t.height, t.base[2] + u[2] * t.height];
  // Stem curves: the middle stays closer to vertical than the top.
  const mid = [t.base[0] + u[0] * t.height * 0.35, t.base[1] + t.height * 0.5, t.base[2] + u[2] * t.height * 0.35];
  const a0 = Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
  const d = a0[0] * u[0] + a0[1] * u[1] + a0[2] * u[2];
  const a = [a0[0] - d * u[0], a0[1] - d * u[1], a0[2] - d * u[2]];
  const al = Math.hypot(a[0], a[1], a[2]);
  a[0] /= al; a[1] /= al; a[2] /= al;
  const b = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]];
  const cx = (t.base[0] + top[0]) / 2, cy = (t.base[1] + top[1]) / 2 + t.capH, cz = (t.base[2] + top[2]) / 2;
  const boundR = t.height / 2 + t.capR + t.capH;
  return { ...t, top, mid, u, a, b, boundC: [cx, cy, cz], boundR };
}

/**
 * Pure function. Precomputes a bracket fungus' attachment point and outward direction on the trunk.
 *
 * @param {{angle: number, y: number, out: number, wide: number, thick: number}} b
 * @returns {object} b plus centre [x, y, z] and outward unit direction (dx, dz)
 *
 * @example prepareBracket({angle: 0, y: 0, out: 0.1, wide: 0.1, thick: 0.02}).dx // 1
 */
function prepareBracket(b) {
  const dx = Math.cos(b.angle), dz = Math.sin(b.angle);
  const r = TRUNK_RADIUS * 0.98;
  return { ...b, dx, dz, c: [dx * r, b.y, dz * r] };
}

/**
 * Pure function. Trunk radius at height y and angle direction (cx, cz) = (cos, sin): base flare + irregular wobble.
 *
 * @param {number} cx - cos(angle)
 * @param {number} y
 * @param {number} cz - sin(angle)
 * @returns {number}
 *
 * @example trunkRadius(1, 0.2, 0) > 0.35 // true
 */
function trunkRadius(cx, y, cz) {
  const flare = 1 + TRUNK_FLARE * smoothstep(-0.15, GROUND_TOP, y);
  return TRUNK_RADIUS * flare + TRUNK_WOBBLE * noise3(cx * 1.6 + 3.1, y * 0.9, cz * 1.6);
}

/**
 * Pure function. Height of the sawn top at (x, z): gentle tilt and undulation, wood recessed inside the bark rim,
 * growth-ring relief and radial cracks.
 *
 * @param {number} x
 * @param {number} z
 * @param {number} r - radial distance hypot(x, z)
 * @param {number} rim - trunk radius at this angle
 * @returns {number}
 *
 * @example topHeight(0.1, 0.1, Math.hypot(0.1, 0.1), 0.4) < 0.3 // true
 */
function topHeight(x, z, r, rim) {
  let h = TRUNK_TOP + 0.04 * x - 0.02 * z + 0.012 * noise3(x * 3, 7.7, z * 3);
  const inWood = smoothstep(rim - BARK_THICKNESS * 0.6, rim - BARK_THICKNESS * 1.2, r);
  h -= WOOD_RECESS * inWood;
  const ringPhase = r * RING_FREQUENCY + 0.9 * noise3(x * 4, 1.3, z * 4);
  h += RING_RELIEF * Math.sin(ringPhase * 2 * Math.PI) * inWood;
  const theta = Math.atan2(z, x);
  const wobble = noise3(x * 5, 2.5, z * 5); // one shared wobble keeps the crack loop cheap
  for (let i = 0; i < CRACK_ANGLES.length; i++) {
    let da = theta - CRACK_ANGLES[i] - 0.25 * wobble * (i % 2 ? 1 : -1);
    da -= 2 * Math.PI * Math.round(da / (2 * Math.PI));
    const w = Math.abs(da) * r;
    const len = smoothstep(0.08 + 0.05 * (i % 3), 0.3, r); // cracks open toward the edge
    h -= CRACK_DEPTH * len * (1 - smoothstep(0, CRACK_WIDTH * (0.5 + len), w));
  }
  return h;
}

/**
 * Pure function. Signed distance to the trunk with roots (before bark texture); writes nothing.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example trunkField(0, 0, 0) < 0 // true (inside the trunk)
 */
function trunkField(x, y, z) {
  const r = Math.hypot(x, z) + 1e-9;
  const cx = x / r, cz = z / r;
  const rim = trunkRadius(cx, y, cz);
  let d = Math.max(r - rim, GROUND_BOTTOM - y);
  if (y > TOP_LOWEST - TOP_BEVEL) d = smax(d, y - topHeight(x, z, r, rim), TOP_BEVEL);
  if (y < ROOT_TOP && r > 0.1) {
    for (let i = 0; i < ROOT_COUNT; i++) {
      const ang = ROOT_ANGLE_OFFSET + (i * 2 * Math.PI) / ROOT_COUNT + 0.3 * Math.sin(i * 2.3);
      const reach = 0.82 + 0.08 * Math.sin(i * 1.7);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const r1 = 0.3, y1 = -0.05, r2 = 0.6, y2 = -0.46, r3 = reach, y3 = GROUND_TOP - 0.02;
      const seg1 = sdCapsule(x, y, z, ca * r1, y1, sa * r1, ca * r2, y2, sa * r2, 0.15, 0.085);
      const seg2 = sdCapsule(x, y, z, ca * r2, y2, sa * r2, ca * r3, y3, sa * r3, 0.085, 0.035);
      d = smin(d, Math.min(seg1, seg2), ROOT_BLEND);
    }
  }
  return d;
}

/**
 * Pure function. Moss coverage in [0, 1] at a point (low on the trunk, on roots and on the floor near the stump).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example mossMask(0, 1, 0) // 0 (no moss high above the stump)
 */
function mossMask(x, y, z) {
  const low = smoothstep(-0.05, -0.45, y) + 0.6 * smoothstep(TRUNK_TOP - 0.04, TRUNK_TOP + 0.02, y);
  if (low <= 0) return 0;
  const n = fbm3(x * 2.6 + 11, y * 2.6, z * 2.6, 3);
  return clamp(smoothstep(-0.05, 0.25, n + 0.35 * low - 0.15) * clamp(low, 0, 1), 0, 1);
}

/**
 * Pure function. Signed distance to one toadstool (stem + skirt + cap with warts).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {object} t - prepared toadstool
 * @returns {number}
 *
 * @example toadstoolField(...TOADSTOOLS[0].top, TOADSTOOLS[0]) < 0 // true
 */
function toadstoolField(x, y, z, t) {
  const stem = Math.min(
    sdCapsule(x, y, z, t.base[0], t.base[1] - 0.02, t.base[2], t.mid[0], t.mid[1], t.mid[2], t.stemR * 1.5, t.stemR),
    sdCapsule(x, y, z, t.mid[0], t.mid[1], t.mid[2], t.top[0], t.top[1], t.top[2], t.stemR, t.stemR * 0.85),
  );
  // Cap in the local frame (v along the lean axis u, from the stem top).
  const px = x - t.top[0], py = y - t.top[1], pz = z - t.top[2];
  const v = px * t.u[0] + py * t.u[1] + pz * t.u[2];
  const pa = px * t.a[0] + py * t.a[1] + pz * t.a[2];
  const pb = px * t.b[0] + py * t.b[1] + pz * t.b[2];
  let cap = sdEllipsoid(pa, v, pb, 0, t.capH * 0.15, 0, t.capR, t.capH, t.capR);
  cap = smax(cap, -v - t.capH * 0.05, CAP_ROUND); // flat-ish underside
  cap = smax(cap, -sdEllipsoid(pa, v, pb, 0, -t.capH * 0.35, 0, t.capR * 0.82, t.capH * 0.6, t.capR * 0.82), CAP_ROUND * 0.6);
  if (cap < WART_HEIGHT * 3 && v > 0) {
    const s = WART_SCALE * (0.2 / t.capR) ** 0.3;
    const f = worley3(pa * s + t.base[0] * 9, v * s, pb * s);
    cap -= WART_HEIGHT * (1 - smoothstep(0.1, 0.32, f[0])) * smoothstep(0, t.capH * 0.5, v);
  }
  // Skirt (annulus) part way up the stem.
  const sy = t.base[1] + t.height * SKIRT_HEIGHT;
  const skirt = sdEllipsoid(x, y, z, t.base[0] + t.u[0] * t.height * SKIRT_HEIGHT * 0.8, sy, t.base[2] + t.u[2] * t.height * SKIRT_HEIGHT * 0.8, t.stemR * 2.1, t.stemR * 0.55, t.stemR * 2.1);
  return smin(Math.min(stem, skirt), cap, 0.02);
}

/**
 * Pure function. Signed distance to one bracket fungus: a flattened half-disc shelf with concentric ridges.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {object} b - prepared bracket
 * @returns {number}
 *
 * @example bracketField(...prepareBracket({angle: 0, y: 0, out: 0.1, wide: 0.1, thick: 0.02}).c, prepareBracket({angle: 0, y: 0, out: 0.1, wide: 0.1, thick: 0.02})) < 0 // true
 */
function bracketField(x, y, z, b) {
  const px = x - b.c[0], py = y - b.c[1], pz = z - b.c[2];
  const o = px * b.dx + pz * b.dz; // outward
  const s = -px * b.dz + pz * b.dx; // sideways
  const droop = 0.25 * (o / b.out) ** 2 * b.out; // shelf curls down at the rim
  let d = sdEllipsoid(o, py + droop, s, 0, 0, 0, b.out, b.thick, b.wide);
  const rr = Math.hypot(o / b.out, s / b.wide);
  d += 0.004 * Math.sin(rr * 22) * smoothstep(0.2, 0.5, rr);
  return d;
}

/**
 * Pure function. The full sculpt's signed distance field.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example stumpField(0, 0, 0) < 0 // true
 * @example stumpField(0, 0.6, 0) > 0 // true
 */
function stumpField(x, y, z) {
  // Ground disc with rounded rim and soil bumps.
  let ground = sdCylinderY(x, y, z, 0, 0, GROUND_RADIUS - GROUND_ROUND, GROUND_BOTTOM + GROUND_ROUND, GROUND_TOP - GROUND_ROUND) - GROUND_ROUND;
  if (Math.abs(ground) < 0.06) ground -= GROUND_BUMP * fbm3(x * 4, 0.3, z * 4, 3);

  let d = trunkField(x, y, z);
  if (d < 0.08 && d > -0.08) {
    // Bark fissures (vertical streaks), fading out on the sawn face.
    const below = smoothstep(TRUNK_TOP + 0.02, TRUNK_TOP - 0.06, y);
    const ridge = ridged3(x * 9, y * 2.4, z * 9, 2);
    d += BARK_DEPTH * ridge * ridge * ridge * below;
  }
  d = smin(d, ground, 0.06);
  // Moss clumps.
  if (Math.abs(d) < 0.05) {
    const m = mossMask(x, y, z);
    if (m > 0) d -= MOSS_HEIGHT * m * (0.55 + 0.45 * noise3(x * 40, y * 40, z * 40));
  }
  for (let i = 0; i < BRACKETS.length; i++) {
    const b = BRACKETS[i];
    if (sdSphere(x, y, z, b.c[0], b.c[1], b.c[2], b.wide + b.out) > d + BRACKET_BLEND) continue;
    d = smin(d, bracketField(x, y, z, b), BRACKET_BLEND);
  }
  for (let i = 0; i < TOADSTOOLS.length; i++) {
    const t = TOADSTOOLS[i];
    if (sdSphere(x, y, z, t.boundC[0], t.boundC[1], t.boundC[2], t.boundR) > d + 0.05) continue;
    d = smin(d, toadstoolField(x, y, z, t), 0.04);
  }
  for (let i = 0; i < PEBBLES.length; i++) {
    const p = PEBBLES[i];
    d = smin(d, sdEllipsoid(x, y, z, p[0], p[1], p[2], p[3], p[4], p[5]), 0.025);
  }
  return d;
}

/**
 * Pure function. Writes c = a + (b - a) t into out (rgb).
 *
 * @param {number[]} a
 * @param {number[]} b
 * @param {number} t
 * @param {Float32Array|number[]} out
 * @returns {Float32Array|number[]} out
 *
 * @example mixRgb([0, 0, 0], [1, 1, 1], 0.5, [0, 0, 0]) // [0.5, 0.5, 0.5]
 */
function mixRgb(a, b, t, out) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  return out;
}

/**
 * Pure function. Vertex paint: picks the nearest region (toadstool cap / stem, bracket, pebble, sawn wood, bark,
 * floor) and paints it, then adds moss, cavity dirt and ridge highlights.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} nx - unit normal
 * @param {number} ny
 * @param {number} nz
 * @param {number} cavity - > 0 in creases
 * @param {Float32Array} out - rgb
 *
 * @example const c = new Float32Array(3); stumpColor(0, TRUNK_TOP, 0, 0, 1, 0, 0, c); c[0] > c[2] // true (wood)
 */
function stumpColor(x, y, z, nx, ny, nz, cavity, out) {
  const r = Math.hypot(x, z);
  let best = Infinity, region = 'floor', index = -1;
  for (let i = 0; i < TOADSTOOLS.length; i++) {
    const t = TOADSTOOLS[i];
    if (sdSphere(x, y, z, t.boundC[0], t.boundC[1], t.boundC[2], t.boundR) > 0.03) continue;
    const dt = Math.abs(toadstoolField(x, y, z, t));
    if (dt < best) { best = dt; region = 'toadstool'; index = i; }
  }
  for (let i = 0; i < BRACKETS.length; i++) {
    const b = BRACKETS[i];
    if (sdSphere(x, y, z, b.c[0], b.c[1], b.c[2], b.wide + b.out) > 0.02) continue;
    const db = Math.abs(bracketField(x, y, z, b)) - 0.006;
    if (db < best) { best = db; region = 'bracket'; index = i; }
  }
  for (let i = 0; i < PEBBLES.length; i++) {
    const p = PEBBLES[i];
    const dp = Math.abs(sdEllipsoid(x, y, z, p[0], p[1], p[2], p[3], p[4], p[5]));
    if (dp < best) { best = dp; region = 'pebble'; }
  }
  const dTrunk = Math.abs(trunkField(x, y, z)) - 0.01;
  if (dTrunk < best && y > GROUND_TOP + 0.015) { best = dTrunk; region = 'trunk'; }

  if (region === 'toadstool') {
    const t = TOADSTOOLS[index];
    const px = x - t.top[0], py = y - t.top[1], pz = z - t.top[2];
    const v = px * t.u[0] + py * t.u[1] + pz * t.u[2];
    const pa = px * t.a[0] + py * t.a[1] + pz * t.a[2];
    const pb = px * t.b[0] + py * t.b[1] + pz * t.b[2];
    const onTop = v > t.capH * 0.02 && Math.hypot(pa, pb) > t.stemR * 1.3;
    if (onTop) {
      const rim = Math.hypot(pa, pb) / t.capR;
      mixRgb(CAP_RED, CAP_ORANGE, smoothstep(0.35, 1.0, rim) * 0.8 + 0.15 * noise3(x * 20, y * 20, z * 20), out);
      const s = WART_SCALE * (0.2 / t.capR) ** 0.3;
      const f = worley3(pa * s + t.base[0] * 9, v * s, pb * s);
      const wart = (1 - smoothstep(0.12, 0.3, f[0])) * smoothstep(0, t.capH * 0.5, v);
      mixRgb(out, WART_WHITE, wart, out);
    } else {
      mixRgb(STEM_CREAM, [0.6, 0.5, 0.36], smoothstep(t.base[1] + t.height * 0.4, t.base[1], y) * 0.7, out);
    }
  } else if (region === 'bracket') {
    const b = BRACKETS[index];
    const o = (x - b.c[0]) * b.dx + (z - b.c[2]) * b.dz, s = -(x - b.c[0]) * b.dz + (z - b.c[2]) * b.dx;
    const rr = Math.hypot(o / b.out, s / b.wide);
    const band = Math.floor(clamp(rr * 4.6 + 0.3 * noise3(x * 30, y * 30, z * 30), 0, BRACKET_BANDS.length - 1));
    const c = BRACKET_BANDS[ny < -0.3 ? BRACKET_BANDS.length - 1 : band];
    out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
  } else if (region === 'pebble') {
    const g = 0.8 + 0.3 * fbm3(x * 25, y * 25, z * 25, 2);
    out[0] = PEBBLE_GREY[0] * g; out[1] = PEBBLE_GREY[1] * g; out[2] = PEBBLE_GREY[2] * g;
  } else if (region === 'trunk') {
    const rim = trunkRadius(x / (r + 1e-9), y, z / (r + 1e-9));
    const onTop = ny > 0.55 && y > TRUNK_TOP - 0.12 && r < rim - BARK_THICKNESS * 0.7;
    if (onTop) {
      const phase = r * RING_FREQUENCY + 0.9 * noise3(x * 4, 1.3, z * 4);
      const ring = 0.5 + 0.5 * Math.sin(phase * 2 * Math.PI);
      mixRgb(WOOD_LIGHT, WOOD_DARK, ring * ring * 0.8, out);
      const heart = smoothstep(0.12, 0.0, r); // darker heartwood / pith
      mixRgb(out, WOOD_DARK, heart * 0.6, out);
      const weather = smoothstep(rim - BARK_THICKNESS * 2.5, rim - BARK_THICKNESS, r); // grey weathered outer wood
      mixRgb(out, [0.35, 0.3, 0.24], weather * 0.5, out);
    } else {
      mixRgb(BARK_LIGHT, BARK_DARK, smoothstep(-0.15, 0.25, cavity * 3 + 0.2 * noise3(x * 12, y * 4, z * 12)), out);
    }
  } else {
    const litter = smoothstep(0.15, 0.5, fbm3(x * 9, 0.7, z * 9, 3));
    mixRgb(SOIL, LEAF_LITTER, litter * 0.8, out);
  }

  // Moss over bark, floor and pebbles (prefers upward faces).
  if (region === 'trunk' || region === 'floor' || region === 'pebble') {
    const m = mossMask(x, y, z) * smoothstep(-0.3, 0.4, ny);
    if (m > 0) {
      const tone = 0.5 + 0.5 * noise3(x * 30, y * 30, z * 30);
      const mr = mix(MOSS_DARK[0], MOSS_LIGHT[0], tone), mg = mix(MOSS_DARK[1], MOSS_LIGHT[1], tone), mb = mix(MOSS_DARK[2], MOSS_LIGHT[2], tone);
      const k = smoothstep(0.1, 0.5, m);
      out[0] = mix(out[0], mr, k); out[1] = mix(out[1], mg, k); out[2] = mix(out[2], mb, k);
    }
  }
  // Cavity dirt and ridge highlights.
  const dirt = 1 - 0.55 * smoothstep(0.0, 0.25, cavity);
  const lift = 1 + 0.35 * smoothstep(0.0, 0.2, -cavity);
  out[0] *= dirt * lift; out[1] *= dirt * lift; out[2] *= dirt * lift;
}

/**
 * Pure function. Builds the mushroom stump demo sculpt.
 *
 * @returns {{positions: Float32Array, indices: Uint32Array, colors: Float32Array}}
 *
 * @example buildStump().indices.length / 3 // ~ 200000
 */
export function buildStump() {
  return meshFromSdf({ field: stumpField, color: stumpColor, bounds: BOUNDS, cells: CELLS, lipschitz: LIPSCHITZ }).mesh;
}
