/**
 * Demo sculpt: "Old Sea Captain" bust. A big-headed character: heavy brow, bulbous nose, deep-set eyes with lids and
 * bags, cheek bones, walrus moustache with curled tips, white beard, mutton chops, bushy brows, ears, a clay pipe,
 * a weathered peaked cap with a gold cord and anchor badge, and a buttoned coat with a raised collar.
 * Everything is one signed distance field (smooth-blended primitives plus hair and fabric displacement).
 * Paint: ruddy skin with a pale cap line on the forehead, white hair with tobacco stains, faded navy cloth with salt
 * stains, gold trim, dark wood pipe.
 */

import { meshFromSdf } from './sdf-mesh.js';
import { clamp, mix, smoothstep, smin, smax, sdBox, sdCapsule, sdEllipsoid, sdSphere } from './sdf.js';
import { noise3, fbm3, ridged3, worley3 } from './noise.js';

// ---- Mesher settings
const CELLS = 152; // grid cells across the largest bounds axis (about 0.0118 units per cell)
const LIPSCHITZ = 1.3; // hair and fabric displacement steepen the field; pruning safety factor
const BOUNDS = { min: [-0.8, -0.95, -0.5], max: [0.8, 0.9, 0.72] }; // hugs the bust

// ---- Part ids: PART[id] holds each part's distance after a field call; paint picks the nearest part.
const SKIN = 0, HAIR = 1, EYE = 2, CAP = 3, PEAK = 4, GOLD = 5, COAT = 6, PIPE = 7, PART_COUNT = 8;
const PART = new Float64Array(PART_COUNT);
const FAR = 10; // "not computed" distance for culled parts

// ---- Head (sculpt units; Y up, +Z front). Ellipsoids: [cx, cy, cz, rx, ry, rz]; spheres: [cx, cy, cz, r];
// capsules: [ax, ay, az, bx, by, bz, ra, rb]. Features with x > 0 are mirrored to x < 0 through |x|.
const SKULL = [0, 0.30, -0.03, 0.36, 0.42, 0.38];
const FACE = [0, 0.03, 0.12, 0.30, 0.33, 0.30];
const CHEEK = [0.2, 0.10, 0.28, 0.11];
const BROW_RIDGE = [0.03, 0.34, 0.345, 0.31, 0.31, 0.245, 0.07, 0.06];
const GLABELLA = [0, 0.31, 0.36, 0.06];
const NECK = [0, -0.2, -0.04, 0, -0.62, -0.02, 0.2, 0.22];
const NOSE_BRIDGE = [0, 0.26, 0.33, 0, 0.07, 0.42, 0.035, 0.055];
const NOSE_BULB = [0, 0.045, 0.46, 0.09];
const NOSE_WING = [0.062, 0.035, 0.415, 0.05];
const NOSTRIL = [0.036, 0.0, 0.488, 0.022];
const NOSE_BEND = 0.05; // the nose is bent sideways: x shift per unit of height above the tip
const SOCKET = [0.145, 0.24, 0.345, 0.082];
const SOCKET_BLEND = 0.09; // soft edge of the eye socket
const EYEBALL = [0.145, 0.235, 0.272, 0.058];
const UPPER_LID = [0.08, 0.29, 0.32, 0.185, 0.284, 0.268, 0.022, 0.015];
const LOWER_LID = [0.09, 0.192, 0.315, 0.185, 0.204, 0.268, 0.017, 0.012];
const EYE_BAG = [0.15, 0.172, 0.305, 0.045];
const EAR_CENTRE = [0.365, 0.10, -0.02];
const EAR_SIZE = [0.03, 0.085, 0.055];
const EAR_YAW = 0.35; // radians, ears flare out toward the back
const EAR_BOWL = [0.372, 0.10, 0.0, 0.02];
const EAR_LOBE = [0.352, 0.02, 0.0, 0.03];

// ---- Hair: capsule chains (flat arrays of [x, y, z, radius]); all mirrored except where noted.
const MOUTH_SLIT = [0, -0.128, 0.5, 0.1, 0.018, 0.07, 0.012]; // [cx, cy, cz, hx, hy, hz, rounding] box cut under the moustache, open to the front (the pipe goes in)
const LOWER_LIP = [-0.07, -0.128, 0.425, 0.07, -0.128, 0.425, 0.03, 0.03];
const MOUSTACHE_CENTRE = [0, -0.035, 0.44, 0.12, 0.055, 0.07];
const MOUSTACHE = [0.03, -0.06, 0.46, 0.065, 0.15, -0.09, 0.45, 0.075, 0.27, -0.16, 0.4, 0.068, 0.36, -0.245, 0.3, 0.052, 0.41, -0.21, 0.25, 0.038, 0.42, -0.13, 0.24, 0.022];
const MUTTON_CHOP = [0.335, 0.22, 0.02, 0.045, 0.27, -0.05, 0.2, 0.09, 0.19, -0.28, 0.3, 0.125];
const BEARD_MASS = [0, -0.2, 0.2, 0.26, 0.3, 0.27];
const BEARD_TUFT = [0, -0.22, 0.33, 0.16, 0, -0.64, 0.3, 0.05];
const BEARD_SIDE_TUFT = [0.1, -0.3, 0.32, 0.095, 0.17, -0.6, 0.22, 0.03];
const EYEBROW = [0.04, 0.362, 0.395, 0.046, 0.17, 0.362, 0.362, 0.05, 0.31, 0.322, 0.278, 0.036];
const BACK_HAIR = [0, 0.30, -0.03, 0.39, 0.45, 0.41]; // the skull inflated a little: hair under the cap
const HAIRLINE = [-0.02, 0.9]; // hair stops in front of the plane z = a + b x^2 (a hairline that sweeps forward at the temples)
const NAPE_HAIR = [0, -0.02, -0.18, 0.3, 0.2, 0.26];
const EAR_CLEAR = [0.36, 0.075, 0.0, 0.105]; // the hair is parted around the ears
const STRAND_FREQ = 28; // hair strand lines per unit
const STRAND_STRETCH = 0.12; // strands run mostly vertical: sampling stretch along y
const STRAND_DEPTH = 0.012; // displacement of strand grooves

// ---- Culling: groups beyond these distances from their bounds return the cheap bound instead of the exact distance.
const HEAD_BOUND = 0.7, HEAD_MARGIN = 0.1; // bounding sphere radius (centre 0, 0, 0.05) of head, neck and hair
const FEATURE_REACH = 0.14, FEATURE_MARGIN = 0.06; // face features protrude at most this far beyond the skull and face ellipsoids
const EAR_BOUND = 0.14;
const HAIR_BOUND = 0.8, HAIR_MARGIN = 0.08;
const COAT_TOP = -0.25; // the coat lies below this height
const SKIN_TEXTURE_RANGE = 0.05, STRAND_RANGE = 0.04; // texture noise is only added this close to the surface
const FOREHEAD_Y = 0.36; // forehead wrinkles start here
const PORE_FREQ = 55;

// ---- Skin texture
const LEFT_SQUINT = 0.012; // the left (x < 0) eye is narrowed: lids move together by this much
const CROW_CENTRE = [0.222, 0.238], CROW_RADIUS = 0.11, CROW_LINES = 9, CROW_DEPTH = 0.0055; // crow's feet fan at the outer eye corners
const FROWN = [0.034, 0.011, 0.0075]; // [|x| of the frown grooves, groove half width, depth]
const AGE_SPOT_FREQ = 26; // age-spot cells per unit
const WRINKLE_FREQ = 80; // forehead wrinkle lines per 2pi units
const WRINKLE_DEPTH = 0.009;
const PORE_DEPTH = 0.0035;

// ---- Pipe
const PIPE_STEM = [0.07, -0.1, 0.43, 0.23, -0.17, 0.53, 0.016, 0.021];
const PIPE_BOWL = [0.28, -0.12, 0.545, 0.048, 0.07, 0.048];
const PIPE_HOLLOW = [0.28, -0.05, 0.545, 0.034];

// ---- Cap, in cap-local coordinates (origin at the band's bottom centre; local +y up the cap, +z toward the peak)
const CAP_PIVOT = [0, 0.5, -0.02];
const CAP_PITCH = 0.12; // radians, the front tips down
const CAP_ROLL = 0.05; // radians, cocked a little to one side
const CAP_BOUND_CENTRE = [0, 0.6, 0.1];
const CAP_BOUND = 0.62;
const BAND_RADIUS = 0.405, BAND_HEIGHT = 0.12, BAND_ROUND = 0.02;
const CROWN_RADIUS = 0.475, CROWN_BOTTOM = 0.085, CROWN_TOP = 0.285, CROWN_ROUND = 0.065;
const CROWN_SAG = 0.05; // the top surface is lower at the centre
const CROWN_BLEND = 0.035;
const PEAK_ELLIPSOID = [0, 0.02, 0.43, 0.23, 0.032, 0.21];
const PEAK_DROP = 0.7; // visor bends down at its sides
const PEAK_TILT = 0.2; // visor tilts down toward the front
const CORD_RANGE = 0.08, CORD_TWIST_DEPTH = 0.004, CORD_TWIST_COUNT = 60; // the cord is only evaluated this close; twisted strands
const CORD = [0.408, 0.05, 0.02]; // [ring radius, height, tube radius] of the gold cord
const BADGE = [0, 0.175, 0.466, 0.08, 0.08, 0.02];
const CAP_WRINKLE_FREQ = 5, CAP_WRINKLE_DEPTH = 0.012;

// ---- Coat
const TORSO = [0, -0.80, -0.02, 0.72, 0.36, 0.42];
const TRAPEZIUS = [0, -0.45, -0.04, 0.52, -0.7, 0, 0.17, 0.2];
const EPAULETTE = [0.47, -0.425, 0.0, 0.14, 0.045, 0.1]; // gold shoulder board: [cx, cy, cz, rx, ry, rz] before tilting by EPAULETTE_TILT
const EPAULETTE_TILT = -0.36; // radians, follows the shoulder slope
const EPAULETTE_COS = Math.cos(EPAULETTE_TILT), EPAULETTE_SIN = Math.sin(EPAULETTE_TILT);
const EPAULETTE_STRIPES = 70; // stripe frequency along the board
const BUTTON_MIN_Z = 0.1; // buttons are only on the front
const FLOOR_Y = -0.92; // the bust ends in a flat cut
const COLLAR = [0.29, -0.42, 0.06, 0.14, 0.05]; // stand-up collar: [ring radius, centre y, half width, half height, rounding]
const COLLAR_Z_SQUASH = 0.92;
const BUTTONS = [[0.13, -0.74], [0.13, -0.87]]; // [x, y]; z is found on the torso surface
const BUTTON_RADIUS = 0.034;
const COAT_FOLD_FREQ = 2.4, COAT_FOLD_DEPTH = 0.012; // broad cloth folds
const COAT_WEAVE_FREQ = 30, COAT_WEAVE_DEPTH = 0.0012; // fine wool texture
const LAPEL = [0.21, -0.6, 0.06, 0.085, -0.88, 0.06, 0.036, 0.03]; // x/z of z are replaced by surface z

// ---- Paint (linear rgb)
const SKIN_BASE = [0.5, 0.2, 0.115];
const SKIN_RED = [0.74, 0.14, 0.085];
const SKIN_PALE = [0.66, 0.34, 0.24];
const SKIN_SHADOW = [0.32, 0.12, 0.1];
const SKIN_SPOT = [0.22, 0.09, 0.05];
const LIP = [0.5, 0.16, 0.13];
const SCLERA = [0.82, 0.78, 0.68];
const IRIS = [0.07, 0.2, 0.34];
const PUPIL = [0.01, 0.01, 0.012];
const EYE_HIGHLIGHT = [1.2, 1.2, 1.2]; // brighter than white: the glint
const HAIR_WHITE = [0.8, 0.79, 0.74];
const HAIR_GREY = [0.46, 0.45, 0.43];
const TOBACCO = [0.66, 0.5, 0.26];
const NAVY = [0.013, 0.026, 0.085];
const NAVY_WORN = [0.06, 0.085, 0.19];
const BAND_BLACK = [0.008, 0.008, 0.012];
const PEAK_BLACK = [0.006, 0.005, 0.005];
const PEAK_WORN = [0.09, 0.06, 0.04];
const SALT = [0.55, 0.57, 0.55];
const GOLD_PAINT = [0.95, 0.6, 0.1];
const GOLD_DARK = [0.5, 0.28, 0.04];
const COAT_NAVY = [0.01, 0.016, 0.04];
const PIPE_WOOD = [0.16, 0.06, 0.025];
const NOSE_TIP = [0, 0.04, 0.46], NOSE_REDNESS_RADIUS = 0.13; // red nose
const BLUSH = [0.2, 0.07, 0.3], BLUSH_RADIUS = 0.14; // weathered cheeks
const EYE_SHADOW = [0.15, 0.2, 0.3], EYE_SHADOW_RADIUS = 0.07; // dark skin under the eye
const CAP_LINE_Y = 0.36; // above this the forehead is paler (the cap shades it)
const LIP_Y = -0.115, LIP_HALF_WIDTH = 0.1;
const TOBACCO_CENTRE = [0.05, -0.08, 0.44], TOBACCO_RADIUS = 0.2; // yellowed moustache hair under the nose
const BROW_Y = 0.3; // hair above this height and in front is eyebrow (darker grey)
const SKIN_WEAR = [1, 0.75, 0.6]; // warm highlight on skin ridges
const PIPE_CHAR = [0.02, 0.01, 0.005], PIPE_WOOD_WORN = [0.4, 0.2, 0.08];
const CAVITY_DARK = 2.4; // cavity -> dirt darkening gain
const RIDGE_LIGHT = 1.8; // negative cavity -> wear highlight gain

/**
 * Pure function. Mixes colour b into out in place by t (t clamped to [0, 1]).
 *
 * @param {Float32Array|number[]} out
 * @param {number[]} b
 * @param {number} t
 * @returns {Float32Array|number[]} out
 *
 * @example blendInto([0, 0, 0], [1, 1, 1], 0.25) // [0.25, 0.25, 0.25]
 */
export function blendInto(out, b, t) {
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
 * Pure function. Length of the 2-vector (a, b); faster than Math.hypot in hot loops.
 *
 * @param {number} a
 * @param {number} b
 * @returns {number}
 *
 * @example hyp2(3, 4) // 5
 */
function hyp2(a, b) {
  return Math.sqrt(a * a + b * b);
}

/**
 * Pure function. Length of the 3-vector (a, b, c); faster than Math.hypot in hot loops.
 *
 * @param {number} a
 * @param {number} b
 * @param {number} c
 * @returns {number}
 *
 * @example hyp3(2, 3, 6) // 7
 */
function hyp3(a, b, c) {
  return Math.sqrt(a * a + b * b + c * c);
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
 * Pure function. Distance to a chain of round-cone segments; the chain is a flat array of [x, y, z, radius] knots.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number[]} k - knots, 4 numbers each, at least two knots
 * @returns {number}
 *
 * @example chain(0, 1, 0, [0, 0, 0, 0.5, 0, 1, 0, 0.5]) // -0.5
 */
function chain(x, y, z, k) {
  let d = Infinity;
  for (let i = 0; i + 7 < k.length; i += 4) {
    d = Math.min(d, sdCapsule(x, y, z, k[i], k[i + 1], k[i + 2], k[i + 4], k[i + 5], k[i + 6], k[i + 3], k[i + 7]));
  }
  return d;
}

/**
 * Pure function. Distance to a 2D rounded box in the (rho, h) half plane (box centre (cx, cy), half sizes (hx, hy)).
 *
 * @param {number} px
 * @param {number} py
 * @param {number} cx
 * @param {number} cy
 * @param {number} hx
 * @param {number} hy
 * @param {number} r - corner rounding
 * @returns {number}
 *
 * @example box2(0, 0, 0, 0, 1, 1, 0) // -1
 * @example box2(2, 0, 0, 0, 1, 1, 0) // 1
 */
function box2(px, py, cx, cy, hx, hy, r) {
  const qx = Math.abs(px - cx) - hx + r, qy = Math.abs(py - cy) - hy + r;
  return hyp2(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/**
 * Pure function. Height of the coat's torso surface (front, +z) at (x, y); NaN when (x, y) is outside the ellipsoid.
 *
 * @param {number} x
 * @param {number} y
 * @returns {number}
 *
 * @example Math.round(torsoFrontZ(0, TORSO[1]) * 100) / 100 // 0.4 (centre z plus the z radius)
 */
export function torsoFrontZ(x, y) {
  const u = (x - TORSO[0]) / TORSO[3], v = (y - TORSO[1]) / TORSO[4];
  return TORSO[2] + TORSO[5] * Math.sqrt(1 - u * u - v * v);
}

const BUTTON_CENTRES = BUTTONS.map(([bx, by]) => [bx, by, torsoFrontZ(bx, by)]);
const LAPEL_CHAIN = [LAPEL[0], LAPEL[1], torsoFrontZ(LAPEL[0], LAPEL[1]) - 0.005, LAPEL[6], LAPEL[3], LAPEL[4], torsoFrontZ(LAPEL[3], LAPEL[4]) - 0.005, LAPEL[7]];

/**
 * Pure function. Hair strand displacement in [0, 1]: crest lines running mostly along y.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example strands(0, 0, 0) >= 0 // true
 */
function strands(x, y, z) {
  return ridged3(x * STRAND_FREQ, y * STRAND_FREQ * STRAND_STRETCH, z * STRAND_FREQ, 1);
}

/**
 * Pure function. Wrinkle displacement of the face skin: crow's feet fanning from the outer eye corners and two frown
 * grooves between the brows. Negative values cut grooves.
 *
 * @param {number} ax - |x|
 * @param {number} y
 * @param {number} z
 * @returns {number} distance offset (about -0.01 to +0.005)
 *
 * @example faceWrinkles(0.034, 0.4, 0.4) < 0 // true (inside a frown groove)
 * @example faceWrinkles(0.5, 0.0, 0.0) // 0
 */
function faceWrinkles(ax, y, z) {
  let w = 0;
  const cx = ax - CROW_CENTRE[0], cy = y - CROW_CENTRE[1];
  const r = hyp2(cx, cy);
  if (r < CROW_RADIUS && z > 0.1) {
    const a = Math.atan2(cy, cx);
    w += CROW_DEPTH * Math.sin(a * CROW_LINES) * smoothstep(CROW_RADIUS, CROW_RADIUS * 0.4, r) * smoothstep(0.03, 0.06, r) * smoothstep(1.3, 0.7, Math.abs(a));
  }
  if (ax < 0.08 && y > 0.35 && y < 0.47) {
    const g = (ax - FROWN[0]) / FROWN[1];
    w -= FROWN[2] * Math.exp(-g * g) * smoothstep(0.35, 0.38, y) * smoothstep(0.47, 0.43, y);
  }
  return w;
}

/**
 * Pure function. Skin distance of the head, neck, nose, ears, lids, with the eye sockets carved.
 *
 * @param {number} x
 * @param {number} ax - |x|
 * @param {number} y
 * @param {number} z
 * @returns {number} distance (before skin texture)
 *
 * @example headDist(0, 0, 0.3, 0) < 0 // true (inside the skull)
 */
function headDist(x, ax, y, z) {
  const core = smin(ell(x, y, z, SKULL), ell(x, y, z, FACE), 0.12);
  const neck = cap(x, y, z, NECK);
  if (core > FEATURE_REACH + FEATURE_MARGIN) return Math.min(core - FEATURE_REACH, neck);
  let d = smin(core, neck, 0.1);
  d = smin(d, sph(ax, y, z, CHEEK), 0.08);
  d = smin(d, cap(ax, y, z, BROW_RIDGE), 0.05);
  d = smin(d, sph(x, y, z, GLABELLA), 0.05);
  const nx = x - NOSE_BEND * (y - NOSE_BULB[1]);
  let nose = cap(nx, y, z, NOSE_BRIDGE);
  nose = smin(nose, sph(nx, y, z, NOSE_BULB), 0.045);
  nose = smin(nose, sph(Math.abs(nx), y, z, NOSE_WING), 0.04);
  d = smin(d, nose, 0.05);
  d = smax(d, -sph(Math.abs(nx), y, z, NOSTRIL), 0.012);
  d = smax(d, -sph(ax, y, z, SOCKET), SOCKET_BLEND);
  const squint = x < 0 ? LEFT_SQUINT : 0;
  d = smin(d, cap(ax, y - squint, z, UPPER_LID), 0.02);
  d = smin(d, cap(ax, y + squint, z, LOWER_LID), 0.02);
  d = smin(d, sph(ax, y, z, EYE_BAG), 0.04);
  d = smin(d, cap(x, y, z, LOWER_LIP), 0.02);
  const earBound = hyp3(ax - EAR_CENTRE[0], y - EAR_CENTRE[1], z - EAR_CENTRE[2]) - EAR_BOUND;
  d = smin(d, earBound < FEATURE_MARGIN ? earDist(ax, y, z) : earBound, 0.03);
  return d + faceWrinkles(ax, y, z);
}

/**
 * Pure function. Distance to one ear (helix, bowl and lobe), mirrored through |x|.
 *
 * @param {number} ax - |x|
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example earDist(0.355, 0.1, -0.02) < 0 // true (centre of the ear)
 */
function earDist(ax, y, z) {
  const c = Math.cos(EAR_YAW), s = Math.sin(EAR_YAW);
  const ex = ax - EAR_CENTRE[0], ez = z - EAR_CENTRE[2];
  let d = sdEllipsoid(ex * c + ez * s, y - EAR_CENTRE[1], -ex * s + ez * c, 0, 0, 0, EAR_SIZE[0], EAR_SIZE[1], EAR_SIZE[2]);
  d = smin(d, sph(ax, y, z, EAR_LOBE), 0.03);
  return smax(d, -sph(ax, y, z, EAR_BOWL), 0.02);
}

/**
 * Pure function. Distance to all white hair: moustache, beard, mutton chops, brows and the tufts above the ears
 * (before strand texture).
 *
 * @param {number} x
 * @param {number} ax - |x|
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example hairDist(0, 0, -0.5, 0.3) < 0.1 // true (inside the beard tuft)
 */
function hairDist(x, ax, y, z) {
  let d = FAR;
  const lower = sdBox(x, y, z, 0, -0.22, 0.25, 0.46, 0.5, 0.32, 0);
  if (lower < HAIR_MARGIN) {
    d = ell(x, y, z, MOUSTACHE_CENTRE);
    d = smin(d, chain(ax, y, z, MOUSTACHE), 0.04);
    d = smin(d, chain(ax, y, z, MUTTON_CHOP), 0.06);
    d = smin(d, ell(x, y, z, BEARD_MASS), 0.1);
    d = smin(d, chain(x, y, z, BEARD_TUFT), 0.08);
    d = smin(d, chain(ax, y, z, BEARD_SIDE_TUFT), 0.06);
    d = smax(d, -sdBox(x, y, z, MOUTH_SLIT[0], MOUTH_SLIT[1], MOUTH_SLIT[2], MOUTH_SLIT[3], MOUTH_SLIT[4], MOUTH_SLIT[5], MOUTH_SLIT[6]), 0.012);
  } else d = lower;
  const brows = sdBox(x, y, z, 0, 0.355, 0.31, 0.38, 0.08, 0.13, 0);
  d = smin(d, brows < HAIR_MARGIN ? chain(ax, y, z, EYEBROW) : brows, 0.03);
  const back = sdBox(x, y, z, 0, 0.25, -0.03, 0.4, 0.46, 0.42, 0);
  if (back < HAIR_MARGIN) {
    const shell = smax(ell(x, y, z, BACK_HAIR), z - HAIRLINE[0] - HAIRLINE[1] * ax * ax, 0.05);
    const hairBack = smax(smin(shell, ell(x, y, z, NAPE_HAIR), 0.08), -sph(ax, y, z, EAR_CLEAR), 0.04);
    d = smin(d, hairBack, 0.05);
  } else d = smin(d, back, 0.05);
  return d;
}

/**
 * Pure function. Cap-local coordinates of a world point: translate to the pivot, roll sideways, pitch forward.
 * Writes into out and returns it.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number[]} out - length 3, receives [lx, ly, lz]
 * @returns {number[]} out
 *
 * @example toCapFrame(0, CAP_PIVOT[1], CAP_PIVOT[2], [0, 0, 0]) // [0, 0, 0]
 */
function toCapFrame(x, y, z, out) {
  const dx = x - CAP_PIVOT[0], dy = y - CAP_PIVOT[1], dz = z - CAP_PIVOT[2];
  const cr = Math.cos(CAP_ROLL), sr = Math.sin(CAP_ROLL), cp = Math.cos(CAP_PITCH), sp = Math.sin(CAP_PITCH);
  const rx = dx * cr + dy * sr, ry = dy * cr - dx * sr;
  out[0] = rx;
  out[1] = ry * cp + dz * sp;
  out[2] = dz * cp - ry * sp;
  return out;
}
const CAP_LOCAL = [0, 0, 0];

/**
 * Near-pure function (writes PART[CAP], PART[PEAK], PART[GOLD] and a module scratch buffer). Distance to the cap:
 * band, flared crown with a sagging top, peak, gold cord and badge, with wrinkles. Returns the min of cap parts.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example capDist(0, 0.62, 0) < 0 // true (inside the crown)
 */
function capDist(x, y, z) {
  const p = toCapFrame(x, y, z, CAP_LOCAL);
  const lx = p[0], ly = p[1], lz = p[2];
  const rho = hyp2(lx, lz);
  let band = box2(rho, ly, BAND_RADIUS / 2, BAND_HEIGHT / 2, BAND_RADIUS / 2, BAND_HEIGHT / 2, BAND_ROUND);
  let crown = box2(rho, ly, CROWN_RADIUS / 2, (CROWN_BOTTOM + CROWN_TOP) / 2, CROWN_RADIUS / 2, (CROWN_TOP - CROWN_BOTTOM) / 2, CROWN_ROUND);
  const edge = 1 - (rho * rho) / (CROWN_RADIUS * CROWN_RADIUS);
  const topY = CROWN_TOP - CROWN_SAG * edge * edge;
  crown = smax(crown, (ly - topY) * 0.9, 0.05);
  let body = smin(band, crown, CROWN_BLEND);
  const near = Math.abs(body) < 0.06;
  if (near) {
    const fold = noise3(lx * CAP_WRINKLE_FREQ + 1, ly * CAP_WRINKLE_FREQ, lz * CAP_WRINKLE_FREQ);
    const radial = ridged3(Math.atan2(lz, lx) * 2.2, rho * 3, ly * 2, 1);
    body += CAP_WRINKLE_DEPTH * (fold + (radial - 0.5) * smoothstep(0.1, 0.4, ly) * smoothstep(0.06, 0.2, rho)) * smoothstep(0.08, 0.22, ly);
  }
  const bend = ly + PEAK_DROP * lx * lx - PEAK_TILT * (lz - PEAK_ELLIPSOID[2]);
  const peak = sdEllipsoid(lx, bend, lz, PEAK_ELLIPSOID[0], PEAK_ELLIPSOID[1], PEAK_ELLIPSOID[2], PEAK_ELLIPSOID[3], PEAK_ELLIPSOID[4], PEAK_ELLIPSOID[5]);
  const nearCord = Math.abs(rho - CORD[0]) < CORD_RANGE && Math.abs(ly - CORD[1]) < CORD_RANGE;
  const cord = nearCord ? hyp2(rho - CORD[0], ly - CORD[1]) - CORD[2] - CORD_TWIST_DEPTH * Math.sin(Math.atan2(lz, lx) * CORD_TWIST_COUNT) : CORD_RANGE;
  const badge = ell(lx, ly, lz, BADGE);
  PART[PEAK] = peak;
  PART[GOLD] = Math.min(cord, badge);
  PART[CAP] = body;
  return smin(smin(body, peak, 0.03), PART[GOLD], 0.01);
}

/**
 * Near-pure function (writes PART[COAT], PART[GOLD]). Distance to the coat: torso, trapezius slopes, collar,
 * lapels and buttons, cut flat at the bottom. Returns the coat distance including buttons.
 *
 * @param {number} x
 * @param {number} ax - |x|
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example coatDist(0, 0, -0.8, 0) < 0 // true (inside the torso)
 */
function coatDist(x, ax, y, z) {
  let d = ell(x, y, z, TORSO);
  d = smin(d, cap(ax, y, z, TRAPEZIUS), 0.2);
  const collar = box2(hyp2(x, z / COLLAR_Z_SQUASH + 0.02), y, COLLAR[0], COLLAR[1], COLLAR[2], COLLAR[3], COLLAR[4]);
  d = smin(d, collar, 0.05);
  d = smin(d, chain(ax, y, z, LAPEL_CHAIN), 0.03);
  d = smax(d, FLOOR_Y - y, 0.025);
  if (Math.abs(d) < COAT_FOLD_DEPTH * 3) {
    d += COAT_FOLD_DEPTH * noise3(x * COAT_FOLD_FREQ + y, y * COAT_FOLD_FREQ, z * COAT_FOLD_FREQ) + COAT_WEAVE_DEPTH * noise3(x * COAT_WEAVE_FREQ, y * COAT_WEAVE_FREQ, z * COAT_WEAVE_FREQ);
  }
  const ex = ax - EPAULETTE[0], ey = y - EPAULETTE[1];
  let gold = sdEllipsoid(ex * EPAULETTE_COS + ey * EPAULETTE_SIN, -ex * EPAULETTE_SIN + ey * EPAULETTE_COS, z - EPAULETTE[2], 0, 0, 0, EPAULETTE[3], EPAULETTE[4], EPAULETTE[5]);
  if (z > BUTTON_MIN_Z) {
    for (let i = 0; i < BUTTON_CENTRES.length; i++) {
      const b = BUTTON_CENTRES[i];
      gold = Math.min(gold, sdSphere(ax, y, z, b[0], b[1], b[2] + 0.005, BUTTON_RADIUS));
    }
  }
  PART[COAT] = d;
  PART[GOLD] = Math.min(PART[GOLD], gold);
  return smin(d, gold, 0.008);
}

/**
 * Near-pure function (writes the module PART buffer: per-part distances, used by the paint). Signed distance of the
 * whole captain bust. Far from the surface, groups return cheap bounding-sphere distances.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example captainField(0, 0.2, 0) < 0 // true (inside the head)
 */
export function captainField(x, y, z) {
  PART.fill(FAR);
  const ax = Math.abs(x);
  const headBound = hyp3(x, y, z - 0.05) - HEAD_BOUND;
  let d;
  if (headBound > HEAD_MARGIN) {
    d = headBound;
  } else {
    let skin = headDist(x, ax, y, z);
    if (Math.abs(skin) < SKIN_TEXTURE_RANGE) {
      skin += PORE_DEPTH * noise3(x * PORE_FREQ, y * PORE_FREQ, z * PORE_FREQ);
      if (y > FOREHEAD_Y && z > 0.15) skin += WRINKLE_DEPTH * Math.sin(y * WRINKLE_FREQ + 4 * noise3(x * 5, y * 3, z * 5)) * smoothstep(FOREHEAD_Y, FOREHEAD_Y + 0.04, y);
    }
    PART[SKIN] = skin;
    d = skin;
    if (y > 0.1 && ax < 0.25 && z > 0.15) {
      PART[EYE] = sph(ax, y, z, EYEBALL);
      d = smin(skin, PART[EYE], 0.006);
    }
    const hair0 = hyp3(x, y - 0.1, z - 0.1) - HAIR_BOUND;
    if (hair0 < HAIR_MARGIN) {
      let hair = hairDist(x, ax, y, z);
      if (Math.abs(hair) < STRAND_RANGE) hair += STRAND_DEPTH * (0.5 - strands(x, y, z));
      PART[HAIR] = hair;
      d = smin(d, hair, 0.025);
    }
    if (ax < 0.45 && y < -0.02 && z > 0.2) {
      let bowl = sdEllipsoid(x, y, z, PIPE_BOWL[0], PIPE_BOWL[1], PIPE_BOWL[2], PIPE_BOWL[3], PIPE_BOWL[4], PIPE_BOWL[5]);
      bowl = smax(bowl, -sph(x, y, z, PIPE_HOLLOW), 0.012);
      PART[PIPE] = smin(cap(x, y, z, PIPE_STEM), bowl, 0.02);
      d = smin(d, PART[PIPE], 0.004);
    }
  }
  const capBound = hyp3(x - CAP_BOUND_CENTRE[0], y - CAP_BOUND_CENTRE[1], z - CAP_BOUND_CENTRE[2]) - CAP_BOUND;
  if (capBound < HEAD_MARGIN) d = smin(d, capDist(x, y, z), 0.01);
  else d = Math.min(d, capBound);
  if (y < COAT_TOP) d = smin(d, coatDist(x, ax, y, z), 0.05);
  else d = Math.min(d, y - COAT_TOP);
  return d;
}

/**
 * Pure function. Index of the smallest of the n part distances.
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
 * Near-pure function (writes the module worley scratch). Age-spot mask in [0, 1]: small round blotches.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example ageSpot(0.1, 0.2, 0.3) >= 0 // true
 */
function ageSpot(x, y, z) {
  const f = worley3(x * AGE_SPOT_FREQ, y * AGE_SPOT_FREQ, z * AGE_SPOT_FREQ);
  return smoothstep(0.16, 0.09, f[0]) * smoothstep(0.25, 0.5, noise3(x * 5 + 9, y * 5, z * 5) + 0.3);
}

/**
 * Pure function. Paints the iris, pupil and highlight of an eyeball point by its direction from the eye centre.
 *
 * @param {number} ax - |x|
 * @param {number} y
 * @param {number} z
 * @param {Float32Array|number[]} out - receives rgb
 * @returns {Float32Array|number[]} out
 *
 * @example paintEye(0.1686, 0.235, 0.325, [0, 0, 0])[2] > 0.2 // true (blue iris)
 */
function paintEye(ax, y, z, out) {
  const dx = ax - EYEBALL[0], dy = y - EYEBALL[1], dz = z - EYEBALL[2];
  const l = hyp3(dx, dy, dz) + 1e-9;
  const facing = dz / l; // cos of the angle from straight ahead
  setColor(out, SCLERA);
  const veins = smoothstep(0.7, 0.3, facing) * 0.35 * (0.5 + noise3(ax * 90, y * 90, z * 90));
  blendInto(out, SKIN_RED, veins);
  blendInto(out, IRIS, smoothstep(0.9, 0.93, facing));
  blendInto(out, PUPIL, smoothstep(0.975, 0.985, facing));
  const hx = dx / l + 0.2, hy = dy / l - 0.25; // highlight offset up and toward the nose
  blendInto(out, EYE_HIGHLIGHT, smoothstep(0.1, 0.05, hyp2(hx, hy)) * smoothstep(0.7, 0.9, facing));
  return out;
}

/**
 * Near-pure function (calls ageSpot, which writes a module scratch buffer). Skin paint: ruddy and blotchy, with a
 * red nose and cheeks, shadowed eye bags, a pale forehead where the cap shades it, lips and age spots.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} ax - |x|
 * @param {number} dirt - multiplier in [0.3, 1] from cavity darkening
 * @param {number} wear - ridge highlight amount
 * @param {Float32Array|number[]} out - receives rgb
 * @returns {Float32Array|number[]} out
 *
 * @example paintSkin(0, 0.04, 0.5, 0, 1, 0, [0, 0, 0])[0] > 0.6 // true (red nose tip)
 */
function paintSkin(x, y, z, ax, dirt, wear, out) {
  setColor(out, SKIN_BASE);
  blendInto(out, SKIN_RED, 0.55 * smoothstep(0.35, 0.8, fbm3(x * 7, y * 7, z * 7, 3) + 0.5));
  blendInto(out, SKIN_RED, smoothstep(NOSE_REDNESS_RADIUS, 0.04, hyp3(x - NOSE_TIP[0], y - NOSE_TIP[1], z - NOSE_TIP[2])) * 0.9);
  blendInto(out, SKIN_RED, smoothstep(BLUSH_RADIUS, 0.04, hyp3(ax - BLUSH[0], y - BLUSH[1], z - BLUSH[2])) * 0.5);
  blendInto(out, SKIN_PALE, smoothstep(CAP_LINE_Y, CAP_LINE_Y + 0.08, y) * 0.5 * smoothstep(0.1, 0.3, z));
  blendInto(out, SKIN_SHADOW, smoothstep(EYE_SHADOW_RADIUS, 0, hyp3(ax - EYE_SHADOW[0], y - EYE_SHADOW[1], z - EYE_SHADOW[2])) * 0.6);
  blendInto(out, SKIN_SPOT, ageSpot(x, y, z) * 0.75);
  blendInto(out, LIP, smoothstep(0.03, 0, Math.abs(y - LIP_Y)) * smoothstep(LIP_HALF_WIDTH, 0.05, ax) * 0.6);
  blendInto(out, SKIN_SHADOW, 0.6 * (1 - dirt));
  blendInto(out, SKIN_WEAR, wear * 0.5);
  return out;
}

/**
 * Near-pure function (calls captainField, which writes PART). Linear rgb vertex paint at a surface point.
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
 * @example paintCaptain(0.2, 0.1, 0.33, 0, 0, 1, 0, [0, 0, 0])[0] > 0.3 // true (warm skin on the cheek)
 */
export function paintCaptain(x, y, z, nx, ny, nz, cavity, out) {
  captainField(x, y, z);
  const ax = Math.abs(x);
  const part = nearestPart(PART);
  const dirt = 1 - clamp(cavity * CAVITY_DARK, 0, 0.7);
  const wear = -cavity * RIDGE_LIGHT;
  switch (part) {
    case EYE:
      return paintEye(ax, y, z, out);
    case HAIR: {
      const brow = smoothstep(BROW_Y, BROW_Y + 0.04, y) * smoothstep(0.25, 0.3, z);
      setColor(out, HAIR_WHITE);
      const strand = strands(x, y, z);
      blendInto(out, HAIR_GREY, brow * 0.9 + 0.7 * (0.5 - strand));
      blendInto(out, TOBACCO, smoothstep(TOBACCO_RADIUS, 0.05, hyp3(ax - TOBACCO_CENTRE[0], y - TOBACCO_CENTRE[1], z - TOBACCO_CENTRE[2])) * 0.55);
      break;
    }
    case CAP: {
      setColor(out, NAVY);
      const fade = fbm3(x * 3, y * 3, z * 3, 3);
      blendInto(out, NAVY_WORN, 0.25 + 0.5 * fade + wear);
      blendInto(out, BAND_BLACK, smoothstep(0.08, 0.04, capHeight(x, y, z)));
      const salt = smoothstep(0.35, 0.55, fbm3(x * 9, y * 9 + 3, z * 9, 3)) * smoothstep(0.4, 0.9, ny);
      blendInto(out, SALT, salt * 0.6);
      break;
    }
    case PEAK:
      setColor(out, PEAK_BLACK);
      blendInto(out, PEAK_WORN, wear);
      break;
    case GOLD:
      setColor(out, GOLD_PAINT);
      if (y > -0.7 && ax > 0.3) blendInto(out, GOLD_DARK, smoothstep(0.3, 0.8, Math.sin(((ax - EPAULETTE[0]) * EPAULETTE_COS + (y - EPAULETTE[1]) * EPAULETTE_SIN) * EPAULETTE_STRIPES)));
      blendInto(out, GOLD_DARK, cavity * 2 + 0.25 * noise3(x * 30, y * 30, z * 30));
      break;
    case PIPE:
      setColor(out, PIPE_WOOD);
      blendInto(out, PIPE_CHAR, smoothstep(0.03, 0.0, hyp2(x - PIPE_HOLLOW[0], z - PIPE_HOLLOW[2])) * 2);
      blendInto(out, PIPE_WOOD_WORN, wear);
      break;
    case COAT: {
      setColor(out, COAT_NAVY);
      blendInto(out, NAVY_WORN, 0.05 + 0.2 * fbm3(x * 5, y * 5, z * 5, 2) + wear);
      blendInto(out, SALT, smoothstep(0.4, 0.6, fbm3(x * 11, y * 11, z * 11, 2)) * 0.25 * smoothstep(0.3, 0.9, ny));
      break;
    }
    default:
      return paintSkin(x, y, z, ax, dirt, wear, out);
  }
  out[0] *= dirt; out[1] *= dirt; out[2] *= dirt;
  return out;
}

/**
 * Pure function. Height above the band's bottom edge in cap-local coordinates (used to paint the band).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example capHeight(0, 0.5, -0.02) // 0
 */
function capHeight(x, y, z) {
  return toCapFrame(x, y, z, CAP_LOCAL)[1];
}

/**
 * Near-pure function (deterministic geometry; only timing in stats varies). Builds the captain with mesher stats.
 *
 * @returns {{mesh: {positions: Float32Array, indices: Uint32Array, colors: Float32Array}, stats: object}}
 *
 * @example buildCaptainWithStats().mesh.indices.length / 3 // ~ 200000
 */
export function buildCaptainWithStats() {
  return meshFromSdf({ field: captainField, color: paintCaptain, bounds: BOUNDS, cells: CELLS, lipschitz: LIPSCHITZ });
}

/**
 * Near-pure function (deterministic geometry; only build time varies). The Old Sea Captain demo sculpt as MeshData.
 *
 * @returns {{positions: Float32Array, indices: Uint32Array, colors: Float32Array}}
 *
 * @example buildCaptain().indices.length / 3 // ~ 200000
 */
export function buildCaptain() {
  return buildCaptainWithStats().mesh;
}
