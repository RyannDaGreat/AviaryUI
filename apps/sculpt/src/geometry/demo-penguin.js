/**
 * Demo sculpt: the Penguin Suite mascot as a figurine. A chubby egg body with a big round head, cheek puffs, a stubby
 * two-part beak, glossy eyes, paddle flippers, flat webbed feet, a tail wedge and a small striped scarf with a knot and
 * two tails, standing on a layered, chipped block of ice with shards and cracks. One signed distance field.
 * Paint: black back and flippers with a blue sheen, white belly and chin, orange beak and feet, pink cheek blush, dark
 * eyes with a cyan glint, red-and-cream scarf, pale blue ice with dark cracks and frosted tops.
 */

import { meshFromSdf } from './sdf-mesh.js';
import { clamp, mix, smoothstep, smin, smax, sdCapsule, sdEllipsoid, sdSphere, sdTorusY } from './sdf.js';
import { noise3, fbm3, worley3 } from './noise.js';

// ---- Mesher settings
const CELLS = 160; // grid cells across the largest bounds axis (about 0.011 units per cell)
const LIPSCHITZ = 1.3;
const BOUNDS = { min: [-0.8, -0.94, -0.74], max: [0.8, 0.82, 0.74] };

// ---- Part ids (distance of each part after a field call; paint picks the nearest)
const FEATHER = 0, BEAK = 1, FEET = 2, EYE = 3, SCARF = 4, ICE = 5, PART_COUNT = 6;
const PART = new Float64Array(PART_COUNT);
const FAR = 10;

// ---- Penguin dimensions. Ellipsoids: [cx, cy, cz, rx, ry, rz]; spheres: [cx, cy, cz, r];
// capsules: [ax, ay, az, bx, by, bz, ra, rb]. Features with x > 0 are mirrored through |x|.
const BODY = [0, -0.12, 0, 0.5, 0.58, 0.46];
const HEAD = [0, 0.4, 0.06, 0.37];
const CHEEK = [0.22, 0.33, 0.17, 0.16];
const BROW = [0.15, 0.5, 0.3, 0.07];
const TAIL = [0, -0.55, -0.4, 0.12, 0.09, 0.18];
const GROUP_BOUND = { centre: [0, -0.02, 0.03], radius: 0.88, margin: 0.08 }; // sphere around the whole penguin

const EYE_SPHERE = [0.17, 0.405, 0.385, 0.054];
const EYE_SOCKET = [0.17, 0.405, 0.425, 0.075]; // shallow dent around the eye, so the eye sits in the face

const BEAK_UPPER = [0, 0.345, 0.38, 0, 0.325, 0.56, 0.1, 0.035];
const BEAK_LOWER = [0, 0.27, 0.38, 0, 0.28, 0.51, 0.078, 0.03];
const BEAK_FLATTEN = 1.6; // beak is squashed vertically: y offset from the beak centre line is multiplied by this
const BEAK_CENTRE_Y = 0.31;
const BEAK_SLIT = [0, 0.3, 0.54, 0.06, 0.006, 0.07]; // [cx, cy, cz, hx, hy, hz] box that splits the two halves at the tip

const FLIPPER = [0.56, -0.02, 0.0, 0.055, 0.3, 0.13]; // [cx, cy, cz, thickness (x), length (along), width (z)]
const FLIPPER_ANGLE = 0.5; // radians the flipper tip swings out from hanging straight down
const FLIPPER_COS = Math.cos(FLIPPER_ANGLE), FLIPPER_SIN = Math.sin(FLIPPER_ANGLE);
const FEATHER_RIB_COUNT = 34, FEATHER_RIB_DEPTH = 0.0045; // fine ridges along the flipper

const FOOT = [0.17, -0.645, 0.3, 0.115, 0.035, 0.17];
const TOES = [[-0.07, 0.17], [0, 0.2], [0.07, 0.17]]; // toe tips relative to the foot centre: [dx, dz]
const TOE_RADIUS = 0.032;
const FOOT_BLEND = 0.035;

// ---- Scarf
const SCARF_RING = [0, 0.2, 0, 0.4, 0.085]; // [cx, cy, cz, ring radius, tube radius]
const SCARF_TILT = 0.12; // the front dips: ring height changes by this per unit of z
const SCARF_KNOT = [0.25, 0.155, 0.345, 0.1];
const SCARF_TAIL_A = [0.25, 0.13, 0.37, 0.31, -0.2, 0.36, 0.06, 0.05];
const SCARF_TAIL_B = [0.25, 0.13, 0.37, 0.42, -0.08, 0.31, 0.055, 0.045];
const SCARF_BLEND = 0.03;
const SCARF_STRIPES = 9; // red-and-cream stripes per turn around the neck
const SCARF_FOLD_DEPTH = 0.007;
const SCARF_TAIL_TOP = 0.1, SCARF_TAIL_STRIPES = 45; // below this height the paint is the hanging tail, striped across

// ---- Ice base: layered, rotated rounded blocks with chip planes, shards and noise
const SLAB_TOP = [0, -0.77, 0, 0.6, 0.11, 0.52, 0.05, 0.22]; // [cx, cy, cz, hx, hy, hz, rounding, yaw]
const SLAB_LOW = [0.06, -0.83, -0.05, 0.52, 0.065, 0.48, 0.04, -0.28];
const ICE_BOUND = { y0: -0.92, y1: -0.28, r: 0.9 }; // cylinder around the ice and its shards
const ICE_CHIPS = [[0.77, 0.25, 0.64, 0.62], [-0.7, 0.2, 0.71, 0.6], [-0.8, 0.2, -0.6, 0.63], [0.6, 0.3, -0.8, 0.58]]; // [nx, ny, nz, offset] corner-cutting planes; the normals are about unit length
const ICE_CHIP_BLEND = 0.012;
const ICE_SHARDS = [[-0.45, -0.72, -0.3, -0.56, -0.32, -0.44, 0.09, 0.035], [0.42, -0.72, -0.36, 0.5, -0.4, -0.5, 0.08, 0.035], [-0.5, -0.72, 0.3, -0.62, -0.4, 0.36, 0.075, 0.035]];
const ICE_BLEND = 0.02;
const ICE_MELT_DEPTH = 0.012; // large soft dents
const ICE_FACET_DEPTH = 0.004;

// ---- Detail ranges
const FEATHER_TEXTURE_RANGE = 0.03;
const FUZZ_DEPTH = 0.0025;

// ---- Paint (linear rgb)
const BLACK = [0.012, 0.013, 0.018];
const BLACK_SHEEN = [0.05, 0.07, 0.12];
const WHITE = [0.75, 0.74, 0.7];
const WHITE_SHADE = [0.5, 0.52, 0.56];
const ORANGE = [0.9, 0.3, 0.03];
const ORANGE_DEEP = [0.5, 0.12, 0.015];
const YELLOW = [1, 0.7, 0.1];
const BLUSH = [0.9, 0.22, 0.22];
const EYE_BLACK = [0.004, 0.004, 0.006];
const EYE_GLINT = [0.55, 1.1, 1.2];
const SCARF_RED = [0.6, 0.015, 0.02];
const SCARF_CREAM = [0.8, 0.7, 0.5];
const ICE_PALE = [0.5, 0.78, 0.95];
const ICE_DEEP = [0.06, 0.28, 0.55];
const ICE_FROST = [0.88, 0.95, 1];
const BELLY = { centre: [0, -0.1], radii: [0.36, 0.62] }; // white belly oval in the (x, y) plane
const CHIN_Y = 0.27; // the white belly reaches up to here at the centre line
const CAVITY_DARK = 2.2;
const RIDGE_LIGHT = 1.4;

/**
 * Pure function. Blends colour b into out in place by t (clamped to [0, 1]).
 *
 * @param {Float32Array|number[]} out
 * @param {number[]} b
 * @param {number} t
 * @returns {Float32Array|number[]} out
 *
 * @example blendInto([0, 0, 0], [1, 1, 1], 0.25) // [0.25, 0.25, 0.25]
 */
function blendInto(out, b, t) {
  const k = clamp(t, 0, 1);
  out[0] = mix(out[0], b[0], k); out[1] = mix(out[1], b[1], k); out[2] = mix(out[2], b[2], k);
  return out;
}

/**
 * Pure function. Sets out to colour c.
 *
 * @param {Float32Array|number[]} out
 * @param {number[]} c
 * @returns {Float32Array|number[]} out
 *
 * @example setColor([0, 0, 0], [0.1, 0.2, 0.3]) // [0.1, 0.2, 0.3]
 */
function setColor(out, c) {
  out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
  return out;
}

/**
 * Pure function. Ellipsoid distance with the table layout [cx, cy, cz, rx, ry, rz].
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number[]} e
 * @returns {number}
 *
 * @example ell(0, 0, 0, [0, 0, 0, 1, 1, 1]) < 0 // true
 */
function ell(x, y, z, e) {
  return sdEllipsoid(x, y, z, e[0], e[1], e[2], e[3], e[4], e[5]);
}

/**
 * Pure function. Sphere distance with the table layout [cx, cy, cz, r].
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number[]} s
 * @returns {number}
 *
 * @example sph(2, 0, 0, [0, 0, 0, 1]) // 1
 */
function sph(x, y, z, s) {
  return sdSphere(x, y, z, s[0], s[1], s[2], s[3]);
}

/**
 * Pure function. Round-cone distance with the table layout [ax, ay, az, bx, by, bz, ra, rb].
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number[]} c
 * @returns {number}
 *
 * @example cap(0, 2, 0, [0, 0, 0, 0, 1, 0, 0.5, 0.5]) // 0.5
 */
function cap(x, y, z, c) {
  return sdCapsule(x, y, z, c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7]);
}

/**
 * Pure function. Distance to a box with half sizes h centred at c (sharp corners are rounded by r), turned by yaw
 * radians about the Y axis.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number[]} b - [cx, cy, cz, hx, hy, hz, rounding, yaw]
 * @returns {number}
 *
 * @example yawBox(0, 0, 0, [0, 0, 0, 1, 1, 1, 0, 0.5]) // -1
 * @example yawBox(2, 0, 0, [0, 0, 0, 1, 1, 1, 0, 0]) // 1
 */
function yawBox(x, y, z, b) {
  const dx = x - b[0], dz = z - b[2], c = Math.cos(b[7]), s = Math.sin(b[7]);
  const qx = Math.abs(dx * c - dz * s) - b[3] + b[6], qy = Math.abs(y - b[1]) - b[4] + b[6], qz = Math.abs(dx * s + dz * c) - b[5] + b[6];
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - b[6];
}

/**
 * Pure function. Distance to the stubby two-part beak (upper and lower halves, squashed vertically, split by a slit).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example beakDist(0, 0.33, 0.45) < 0 // true (inside the upper beak)
 */
function beakDist(x, y, z) {
  const yy = BEAK_CENTRE_Y + (y - BEAK_CENTRE_Y) * BEAK_FLATTEN;
  const d = smin(cap(x, yy, z, BEAK_UPPER), cap(x, yy, z, BEAK_LOWER), 0.02);
  return smax(d, -Math.max(Math.abs(x) - BEAK_SLIT[3], Math.abs(y - BEAK_SLIT[1]) - BEAK_SLIT[4], Math.abs(z - BEAK_SLIT[2]) - BEAK_SLIT[5]), 0.004);
}

/**
 * Pure function. Distance to a flipper: a thin paddle that hangs from the shoulder, swinging out at the tip, with fine
 * feather ridges.
 *
 * @param {number} ax - |x|
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example flipperDist(0.56, -0.02, 0) < 0 // true (centre of the flipper)
 */
function flipperDist(ax, y, z) {
  const ex = ax - FLIPPER[0], ey = y - FLIPPER[1];
  const along = ex * FLIPPER_SIN - ey * FLIPPER_COS, across = ex * FLIPPER_COS + ey * FLIPPER_SIN;
  let d = sdEllipsoid(across, along, z - FLIPPER[2], 0, 0, 0, FLIPPER[3], FLIPPER[4], FLIPPER[5]);
  if (Math.abs(d) < FEATHER_TEXTURE_RANGE) d += FEATHER_RIB_DEPTH * Math.sin(z * FEATHER_RIB_COUNT + along * 6);
  return d;
}

/**
 * Pure function. Distance to one webbed foot: a flat pad with three round toes.
 *
 * @param {number} ax - |x|
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example footDist(0.17, -0.645, 0.3) < 0 // true (centre of the pad)
 */
function footDist(ax, y, z) {
  let d = ell(ax, y, z, FOOT);
  for (let i = 0; i < TOES.length; i++) {
    d = smin(d, sdCapsule(ax, y, z, FOOT[0], FOOT[1], FOOT[2], FOOT[0] + TOES[i][0], FOOT[1], FOOT[2] + TOES[i][1], TOE_RADIUS, TOE_RADIUS * 0.8), FOOT_BLEND);
  }
  return d;
}

/**
 * Pure function. Distance to the scarf: a tilted ring around the neck, a knot and two hanging tails.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example scarfDist(0, 0.2, 0.4) < 0 // true (on the ring, in front)
 */
function scarfDist(x, y, z) {
  let d = sdTorusY(x, y + SCARF_TILT * z, z, SCARF_RING[0], SCARF_RING[1], SCARF_RING[2], SCARF_RING[3], SCARF_RING[4]);
  const ax = Math.abs(x);
  d = smin(d, sph(ax, y, z, SCARF_KNOT), SCARF_BLEND);
  d = smin(d, cap(ax, y, z, SCARF_TAIL_A), SCARF_BLEND);
  d = smin(d, cap(ax, y, z, SCARF_TAIL_B), SCARF_BLEND);
  if (Math.abs(d) < FEATHER_TEXTURE_RANGE) d += SCARF_FOLD_DEPTH * noise3(x * 14, y * 14, z * 14);
  return d;
}

/**
 * Near-pure function (writes the module PART buffer: BEAK, FEET, EYE, SCARF, FEATHER). Distance to the penguin
 * (everything except the ice).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example penguinDist(0, 0, 0) < 0 // true (inside the body)
 */
function penguinDist(x, y, z) {
  const ax = Math.abs(x);
  let d = smin(ell(x, y, z, BODY), sph(x, y, z, HEAD), 0.15);
  d = smin(d, sph(ax, y, z, CHEEK), 0.1);
  d = smin(d, sph(ax, y, z, BROW), 0.05);
  d = smin(d, ell(x, y, z, TAIL), 0.1);
  d = smin(d, flipperDist(ax, y, z), 0.07);
  d = smax(d, -sph(ax, y, z, EYE_SOCKET), 0.03);
  if (d < FEATHER_TEXTURE_RANGE && d > -FEATHER_TEXTURE_RANGE) d += FUZZ_DEPTH * noise3(x * 30, y * 30, z * 30);
  PART[FEATHER] = d;
  const eye = sph(ax, y, z, EYE_SPHERE);
  PART[EYE] = eye;
  d = smin(d, eye, 0.004);
  const beak = beakDist(x, y, z);
  PART[BEAK] = beak;
  d = smin(d, beak, 0.015);
  const feet = footDist(ax, y, z);
  PART[FEET] = feet;
  d = smin(d, feet, 0.025);
  const scarf = scarfDist(x, y, z);
  PART[SCARF] = scarf;
  return smin(d, scarf, SCARF_BLEND);
}

/**
 * Pure function. Distance to the ice base: two layered rotated blocks, chipped corners, ice shards, soft melt dents
 * and fine facets.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example iceDist(0, -0.77, 0) < 0 // true (inside the block)
 */
function iceDist(x, y, z) {
  let d = smin(yawBox(x, y, z, SLAB_TOP), yawBox(x, y, z, SLAB_LOW), ICE_BLEND);
  for (let i = 0; i < ICE_CHIPS.length; i++) {
    const c = ICE_CHIPS[i];
    d = smax(d, x * c[0] + (y - SLAB_TOP[1]) * c[1] + z * c[2] - c[3], ICE_CHIP_BLEND);
  }
  for (let i = 0; i < ICE_SHARDS.length; i++) d = smin(d, cap(x, y, z, ICE_SHARDS[i]), ICE_BLEND);
  if (Math.abs(d) < FEATHER_TEXTURE_RANGE * 2) d += ICE_MELT_DEPTH * noise3(x * 4 + 3, y * 4, z * 4) + ICE_FACET_DEPTH * noise3(x * 17, y * 17, z * 17);
  return d;
}

/**
 * Near-pure function (writes the module PART buffer). Signed distance of the whole figurine.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example penguinField(0, 0, 0) < 0 // true (inside the body)
 */
export function penguinField(x, y, z) {
  PART.fill(FAR);
  const c = GROUP_BOUND.centre;
  const dx = x - c[0], dy = y - c[1], dz = z - c[2];
  const groupBound = Math.sqrt(dx * dx + dy * dy + dz * dz) - GROUP_BOUND.radius;
  const body = groupBound > GROUP_BOUND.margin ? groupBound : penguinDist(x, y, z);
  const iceBound = Math.max(y - ICE_BOUND.y1, ICE_BOUND.y0 - y, Math.sqrt(x * x + z * z) - ICE_BOUND.r);
  let ice;
  if (iceBound > GROUP_BOUND.margin) ice = iceBound;
  else {
    ice = iceDist(x, y, z);
    PART[ICE] = ice;
  }
  return smin(body, ice, ICE_BLEND);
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
 * Pure function. White-belly mask in [0, 1]: an oval on the front that reaches up to the chin, black behind.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example bellyMask(0, -0.2, 0.45) > 0.9 // true (middle of the belly)
 * @example bellyMask(0, -0.2, -0.45) // 0
 */
function bellyMask(x, y, z) {
  const u = (x - BELLY.centre[0]) / BELLY.radii[0], v = (y - BELLY.centre[1]) / BELLY.radii[1];
  const oval = smoothstep(1.0, 0.8, Math.sqrt(u * u + v * v));
  const chinCut = smoothstep(CHIN_Y + 0.04, CHIN_Y - 0.02, y - 0.1 * Math.abs(x) / 0.2);
  return oval * smoothstep(-0.02, 0.12, z) * (y < CHIN_Y ? 1 : chinCut);
}

/**
 * Near-pure function (calls penguinField, which writes PART; and worley3). Linear rgb paint of the figurine at a
 * surface point.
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
 * @example paintPenguin(0, -0.2, 0.46, 0, 0, 1, 0, [0, 0, 0])[0] > 0.5 // true (white belly)
 */
export function paintPenguin(x, y, z, nx, ny, nz, cavity, out) {
  penguinField(x, y, z);
  const part = nearestPart(PART);
  const ax = Math.abs(x);
  const dirt = 1 - clamp(cavity * CAVITY_DARK, 0, 0.65);
  const wear = -cavity * RIDGE_LIGHT;
  switch (part) {
    case ICE:
      return paintIce(x, y, z, ny, cavity, out);
    case EYE: {
      setColor(out, EYE_BLACK);
      const gx = (ax - EYE_SPHERE[0]) / EYE_SPHERE[3] + 0.4, gy = (y - EYE_SPHERE[1]) / EYE_SPHERE[3] - 0.45; // glint offset up and toward the nose
      blendInto(out, EYE_GLINT, smoothstep(0.4, 0.25, Math.sqrt(gx * gx + gy * gy)) * smoothstep(0.2, 0.5, (z - EYE_SPHERE[2]) / EYE_SPHERE[3]));
      return out;
    }
    case BEAK:
      setColor(out, ORANGE);
      blendInto(out, YELLOW, smoothstep(0.38, 0.55, z) * 0.7);
      blendInto(out, ORANGE_DEEP, smoothstep(0.43, 0.37, z) * 0.6 + (1 - dirt));
      blendInto(out, YELLOW, wear * 0.8);
      return out;
    case FEET:
      setColor(out, ORANGE);
      blendInto(out, YELLOW, smoothstep(0.3, 0.45, z) * 0.4 + wear);
      blendInto(out, ORANGE_DEEP, (1 - dirt) + 0.25 * noise3(x * 20, y * 20, z * 20));
      return out;
    case SCARF: {
      const stripe = smoothstep(-0.15, 0.15, Math.sin(Math.atan2(z, x) * SCARF_STRIPES + y * 12));
      setColor(out, SCARF_RED);
      blendInto(out, SCARF_CREAM, y < SCARF_TAIL_TOP ? smoothstep(-0.15, 0.15, Math.sin(y * SCARF_TAIL_STRIPES)) : stripe);
      out[0] *= dirt; out[1] *= dirt; out[2] *= dirt;
      return out;
    }
    default: {
      setColor(out, BLACK);
      blendInto(out, BLACK_SHEEN, smoothstep(0.3, 0.9, ny) * 0.6 + wear * 0.8);
      const belly = bellyMask(x, y, z);
      blendInto(out, WHITE, belly);
      blendInto(out, WHITE_SHADE, belly * (1 - dirt) * 1.2 + belly * 0.35 * smoothstep(-0.2, -0.6, y));
      blendInto(out, BLUSH, smoothstep(0.09, 0.02, Math.sqrt((ax - 0.25) ** 2 + (y - 0.3) ** 2 + (z - 0.33) ** 2)) * 0.8 * smoothstep(0.1, 0.25, z));
      if (belly < 0.5) { out[0] *= dirt; out[1] *= dirt; out[2] *= dirt; }
      return out;
    }
  }
}

/**
 * Near-pure function (writes the worley scratch). Ice paint: pale blue, deeper blue in dents and cracks, frosted tops.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} ny - surface normal y
 * @param {number} cavity
 * @param {Float32Array|number[]} out
 * @returns {Float32Array|number[]} out
 *
 * @example paintIce(0, -0.66, 0, 1, 0, [0, 0, 0])[2] > 0.8 // true (frosted top is bright)
 */
function paintIce(x, y, z, ny, cavity, out) {
  setColor(out, ICE_PALE);
  const depth = fbm3(x * 3 + 1, y * 3, z * 3, 3);
  blendInto(out, ICE_DEEP, 0.45 + 0.8 * depth + cavity * 2.5);
  const cell = worley3(x * 7, y * 7, z * 7);
  blendInto(out, ICE_DEEP, smoothstep(0.07, 0.0, cell[1] - cell[0]) * 0.8);
  blendInto(out, ICE_FROST, smoothstep(0.55, 0.95, ny) * 0.75 + smoothstep(0.1, 0.4, -cavity));
  return out;
}

/**
 * Near-pure function (deterministic geometry; only timing in stats varies). Builds the penguin with mesher stats.
 *
 * @returns {{mesh: {positions: Float32Array, indices: Uint32Array, colors: Float32Array}, stats: object}}
 *
 * @example buildPenguinWithStats().mesh.indices.length / 3 // ~ 200000
 */
export function buildPenguinWithStats() {
  return meshFromSdf({ field: penguinField, color: paintPenguin, bounds: BOUNDS, cells: CELLS, lipschitz: LIPSCHITZ });
}

/**
 * Near-pure function (deterministic geometry; only build time varies). The Penguin Figurine demo sculpt as MeshData.
 *
 * @returns {{positions: Float32Array, indices: Uint32Array, colors: Float32Array}}
 *
 * @example buildPenguin().indices.length / 3 // ~ 200000
 */
export function buildPenguin() {
  return buildPenguinWithStats().mesh;
}
