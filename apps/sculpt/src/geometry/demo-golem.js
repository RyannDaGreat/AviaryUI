/**
 * Demo sculpt: a hunched moss golem. Stacked, chipped boulders (oriented rounded boxes cut by random chip planes) are
 * smooth-blended into one body; seams between boulders and Worley plate cracks are carved as grooves; ridged noise
 * adds crags. Paint: per-plate stone tints, dark cracks with glowing lava cores, moss on upward faces, lichen
 * speckles, teal crystals on the back and glowing eye slits.
 */

import { meshFromSdf } from './sdf-mesh.js';
import { clamp, mix, smoothstep, smin, smax, sdCapsule } from './sdf.js';
import { noise3, fbm3, ridged3, hash01 } from './noise.js';

// ---- Mesher settings
const CELLS = 210; // grid cells across the widest bounds axis (~0.009 units per cell after scaling)
const LIPSCHITZ = 1.6; // grooves and noise steepen the field beyond 1; pruning safety factor
const BOUNDS = { min: [-1.05, -1.0, -0.8], max: [1.05, 0.8, 0.8] }; // hugs the scaled model (checked by check.mjs)
const MODEL_SCALE = 0.86; // sculpt tables below are authored in "golem units"; this shrinks them into the unit sphere

// ---- Boulder table layout (one Float64Array row per boulder)
const ROW = 32; // floats per boulder row
const R_CX = 0, R_M = 3, R_H = 12, R_ROUND = 15, R_BOUND = 16, R_K = 17, R_NCHIP = 18, R_CHIP = 19;
const MAX_CHIPS = 3; // chip planes per boulder (4 floats each, fits ROW)
const CHIP_K = 0.012; // chip-plane blend radius: crisp but not aliased edges
const CHIP_CUT_MIN = 0.74; // chip plane offset as a fraction of the boulder support (smaller = deeper cut)
const CHIP_CUT_RANGE = 0.14;
const MIRROR_JITTER = 0.018; // positional jitter between left and right boulders (breaks symmetry)
const MIRROR_SIZE_JITTER = 0.07; // relative size jitter between left and right boulders

// Sculpt dimensions in golem units: [cx, cy, cz, hx, hy, hz, round, yawDeg, pitchDeg, rollDeg, blendK, seed]
// Centre boulders (x = 0 plane, not mirrored).
const CENTRE_BOULDERS = [
  [0, 0.10, 0.10, 0.36, 0.25, 0.24, 0.14, 0, 18, 0, 0.06, 11], // chest
  [0, 0.36, -0.14, 0.40, 0.20, 0.26, 0.15, 0, -22, 0, 0.06, 12], // hunched upper back
  [0, -0.20, 0.06, 0.27, 0.17, 0.21, 0.12, 4, 0, 3, 0.05, 13], // belly
  [0, -0.43, -0.06, 0.28, 0.13, 0.20, 0.10, -3, -6, 0, 0.05, 14], // pelvis
  [0.01, 0.29, 0.34, 0.12, 0.11, 0.12, 0.07, 8, 4, 5, 0.04, 15], // head (tilted: curious)
  [0.01, 0.385, 0.43, 0.165, 0.045, 0.08, 0.035, 6, 16, 4, 0.03, 16], // brow ledge
  [0.01, 0.205, 0.41, 0.135, 0.055, 0.10, 0.04, 6, -8, 3, 0.03, 17], // under-bitten jaw
];
// Right-side boulders (x > 0); mirrored to the left with jitter.
const SIDE_BOULDERS = [
  [0.52, 0.36, -0.02, 0.24, 0.19, 0.23, 0.12, 0, 0, -18, 0.05, 21], // shoulder boulder
  [0.66, 0.06, 0.04, 0.13, 0.17, 0.13, 0.08, 0, 0, 10, 0.03, 22], // upper arm
  [0.70, -0.16, 0.07, 0.11, 0.09, 0.11, 0.07, 20, 0, 0, 0.03, 23], // elbow knob
  [0.68, -0.40, 0.18, 0.16, 0.19, 0.16, 0.09, 0, 25, 0, 0.03, 24], // forearm (thicker than upper arm)
  [0.64, -0.70, 0.28, 0.19, 0.13, 0.17, 0.07, -8, 0, 0, 0.04, 25], // fist
  [0.53, -0.69, 0.44, 0.05, 0.06, 0.05, 0.04, 0, 20, 0, 0.02, 26], // knuckle
  [0.645, -0.69, 0.45, 0.055, 0.065, 0.05, 0.04, 0, 20, 0, 0.02, 27], // knuckle
  [0.76, -0.70, 0.43, 0.05, 0.06, 0.05, 0.04, 0, 20, 0, 0.02, 28], // knuckle
  [0.25, -0.52, -0.10, 0.14, 0.15, 0.15, 0.09, 0, 0, 15, 0.04, 31], // thigh
  [0.31, -0.74, -0.02, 0.13, 0.12, 0.14, 0.08, 0, 0, 0, 0.03, 32], // shin
  [0.33, -0.87, 0.05, 0.15, 0.06, 0.19, 0.05, -10, 0, 0, 0.03, 33], // foot slab
];

// ---- Crystals growing out of the back: [baseX, baseY, baseZ, dirX, dirY, dirZ, radius, length, tipLength]
const CRYSTALS = [
  [0.12, 0.40, -0.26, 0.2, 0.8, -0.55, 0.05, 0.38, 0.10],
  [0.24, 0.36, -0.30, 0.55, 0.55, -0.6, 0.034, 0.30, 0.07],
  [0.02, 0.32, -0.34, -0.1, 0.5, -0.86, 0.04, 0.32, 0.08],
  [-0.28, 0.46, -0.16, -0.35, 0.9, -0.3, 0.046, 0.34, 0.09],
  [-0.38, 0.42, -0.20, -0.75, 0.5, -0.4, 0.03, 0.24, 0.06],
  [0.56, 0.50, -0.10, 0.3, 0.95, -0.15, 0.028, 0.20, 0.06],
];
const CRYSTAL_ROW = 16; // floats per crystal row: base(3) frame u(3) v(3) w = axis(3) radius length tip tipNorm
const CRYSTAL_K = 0.015; // blend of crystals into the rock
const HEX_A = 0.5; // cos 60
const HEX_B = Math.sqrt(3) / 2; // sin 60

// ---- Face carving: eye slits (right eye; left is mirrored) and tusks
const EYE = { x: 0.068, y: 0.333, z: 0.455, rx: 0.048, ry: 0.016, rz: 0.06, rollDeg: 14 }; // inner end lower = scowl
const EYE_K = 0.012; // carve blend radius
const TUSK = { x: 0.085, y: 0.24, z: 0.49, tipX: 0.10, tipY: 0.32, tipZ: 0.52, r0: 0.026, r1: 0.007 };

// ---- Surface detail (golem units)
const LUMP_FREQ = 2.4, LUMP_AMP = 0.03; // broad boulder lumpiness
const CRAG_FREQ = 7.5, CRAG_AMP = 0.022; // ridged craggy relief
const GRIT_FREQ = 26, GRIT_AMP = 0.004; // fine pitted grit (tertiary)
const CRACK_FREQ = 4.2; // Worley plates per golem unit
const CRACK_WIDTH = 0.09; // F2 - F1 below this is inside a crack (cell units)
const CRACK_DEPTH = 0.024;
const SEAM_WIDTH = 0.035; // boulder second-nearest minus nearest distance below this is a seam
const SEAM_DEPTH = 0.03;
const DISP_NEG = LUMP_AMP + CRAG_AMP; // most the detail can push the surface outward
const DISP_POS = LUMP_AMP + CRAG_AMP + GRIT_AMP + CRACK_DEPTH + SEAM_DEPTH; // most it can push inward
const NEAR_MARGIN = 0.02; // extra band around the surface where full detail is evaluated
const FAR = 1e9; // "no boulder yet" distance

// Shared per-call details written by golemField (read back by the paint function at each vertex).
const INFO = new Float64Array(6);
const I_SEAM = 0, I_CRACK = 1, I_PLATE = 2, I_CRYSTAL = 3, I_EYE = 4, I_TUSK = 5;
const CELL = new Float64Array(3); // cellular() output: F1, F2, nearest cell id hash

/**
 * Pure function. Row-major world-to-local rotation (transpose of Ry(yaw) Rx(pitch) Rz(roll)) for degree angles.
 *
 * @param {number} yaw - about Y (degrees)
 * @param {number} pitch - about X (degrees), positive tips the top towards +Z
 * @param {number} roll - about Z (degrees), positive lifts the +X end
 * @returns {number[]} 9 numbers
 *
 * @example eulerToLocal(0, 0, 0) // [1, 0, 0, 0, 1, 0, 0, 0, 1]
 * @example eulerToLocal(0, 0, 90).map(Math.round) // [0, 1, 0, -1, 0, 0, 0, 0, 1]
 */
export function eulerToLocal(yaw, pitch, roll) {
  const rad = Math.PI / 180;
  const cy = Math.cos(yaw * rad), sy = Math.sin(yaw * rad), cp = Math.cos(pitch * rad), sp = Math.sin(pitch * rad);
  const cr = Math.cos(roll * rad), sr = Math.sin(roll * rad);
  // R = Ry * Rx * Rz (local -> world); return R^T.
  const r00 = cy * cr + sy * sp * sr, r01 = -cy * sr + sy * sp * cr, r02 = sy * cp;
  const r10 = cp * sr, r11 = cp * cr, r12 = -sp;
  const r20 = -sy * cr + cy * sp * sr, r21 = sy * sr + cy * sp * cr, r22 = cy * cp;
  return [r00, r10, r20, r01, r11, r21, r02, r12, r22];
}

/**
 * Pure function. Chip planes for a box with half extents (hx, hy, hz) and rounding rr: corner-biased random unit
 * normals (local frame) with offsets that slice a little off the boulder, like knapped stone.
 *
 * @param {number} hx
 * @param {number} hy
 * @param {number} hz
 * @param {number} rr - rounding radius
 * @param {number} seed - integer
 * @returns {number[]} MAX_CHIPS * 4 numbers: nx, ny, nz, offset
 *
 * @example chipPlanes(0.2, 0.2, 0.2, 0.1, 7).length // 12
 * @example chipPlanes(0.2, 0.2, 0.2, 0.1, 7)[3] < 0.3 // true (offset inside the boulder support)
 */
export function chipPlanes(hx, hy, hz, rr, seed) {
  const out = [];
  for (let c = 0; c < MAX_CHIPS; c++) {
    const s = seed * 977 + c * 131;
    const nx = (hash01(s) < 0.5 ? -1 : 1) * (0.3 + hash01(s + 1)), ny = (hash01(s + 2) < 0.5 ? -1 : 1) * (0.3 + hash01(s + 3));
    const nz = (hash01(s + 4) < 0.5 ? -1 : 1) * (0.3 + hash01(s + 5));
    const l = Math.hypot(nx, ny, nz);
    const ux = nx / l, uy = ny / l, uz = nz / l;
    const support = Math.abs(ux) * (hx - rr) + Math.abs(uy) * (hy - rr) + Math.abs(uz) * (hz - rr) + rr;
    out.push(ux, uy, uz, support * (CHIP_CUT_MIN + CHIP_CUT_RANGE * hash01(s + 6)));
  }
  return out;
}

/**
 * Pure function. Packs boulder specs into the flat Float64Array table read by golemField. Side boulders are added
 * twice: as given (x > 0) and mirrored to x < 0 with small seeded jitter in position, size and chip planes.
 *
 * @param {number[][]} centre - CENTRE_BOULDERS-style rows
 * @param {number[][]} side - SIDE_BOULDERS-style rows
 * @returns {Float64Array} (centre.length + 2 * side.length) * ROW numbers
 *
 * @example buildBoulderTable(CENTRE_BOULDERS, SIDE_BOULDERS).length / ROW // 29
 */
export function buildBoulderTable(centre, side) {
  const specs = [...centre];
  for (const b of side) {
    specs.push(b);
    const [cx, cy, cz, hx, hy, hz, rr, yaw, pitch, roll, k, seed] = b;
    const j = (n) => (hash01(seed * 31 + n) * 2 - 1);
    const sj = (n) => 1 + MIRROR_SIZE_JITTER * j(n);
    specs.push([-cx + MIRROR_JITTER * j(1), cy + MIRROR_JITTER * j(2), cz + MIRROR_JITTER * j(3), hx * sj(4), hy * sj(5), hz * sj(6), rr, -yaw, pitch, -roll, k, seed + 500]);
  }
  const table = new Float64Array(specs.length * ROW);
  specs.forEach(([cx, cy, cz, hx, hy, hz, rr, yaw, pitch, roll, k, seed], i) => {
    const o = i * ROW;
    table.set([cx, cy, cz], o + R_CX);
    table.set(eulerToLocal(yaw, pitch, roll), o + R_M);
    table.set([hx, hy, hz], o + R_H);
    table[o + R_ROUND] = rr;
    table[o + R_BOUND] = Math.hypot(hx, hy, hz);
    table[o + R_K] = k;
    table[o + R_NCHIP] = MAX_CHIPS;
    table.set(chipPlanes(hx, hy, hz, rr, seed), o + R_CHIP);
  });
  return table;
}

/**
 * Pure function. Packs crystal specs into a flat table: base, an orthonormal frame (u, v, axis) and sizes.
 *
 * @param {number[][]} specs - CRYSTALS-style rows
 * @returns {Float64Array} specs.length * CRYSTAL_ROW numbers
 *
 * @example buildCrystalTable(CRYSTALS).length / CRYSTAL_ROW // 6
 */
export function buildCrystalTable(specs) {
  const table = new Float64Array(specs.length * CRYSTAL_ROW);
  specs.forEach(([bx, by, bz, dx, dy, dz, r, len, tip], i) => {
    const l = Math.hypot(dx, dy, dz);
    const wx = dx / l, wy = dy / l, wz = dz / l;
    // u = normalize(axis x helper), v = axis x u
    const hx = Math.abs(wy) < 0.9 ? 0 : 1, hy = Math.abs(wy) < 0.9 ? 1 : 0;
    let ux = wy * 0 - wz * hy, uy = wz * hx - wx * 0, uz = wx * hy - wy * hx;
    const ul = Math.hypot(ux, uy, uz);
    ux /= ul; uy /= ul; uz /= ul;
    const vx = wy * uz - wz * uy, vy = wz * ux - wx * uz, vz = wx * uy - wy * ux;
    table.set([bx, by, bz, ux, uy, uz, vx, vy, vz, wx, wy, wz, r, len, tip, Math.hypot(tip, r)], i * CRYSTAL_ROW);
  });
  return table;
}

const BOULDERS = buildBoulderTable(CENTRE_BOULDERS, SIDE_BOULDERS);
const BOULDER_COUNT = BOULDERS.length / ROW;
const CRYSTAL_TABLE = buildCrystalTable(CRYSTALS);
const CRYSTAL_COUNT = CRYSTALS.length;
const EYE_ROT = eulerToLocal(0, 0, EYE.rollDeg);

/**
 * Near-pure function (writes F1, F2 and the cell id into the module CELL buffer). Cellular (Worley) noise with the
 * nearest cell's hash, so each plate can get its own tint.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {Float64Array} CELL: [F1, F2, id in [0, 1)]
 *
 * @example cellular(0.3, 0.2, 0.9)[0] <= cellular(0.3, 0.2, 0.9)[1] // true
 */
export function cellular(x, y, z) {
  const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
  let f1 = FAR, f2 = FAR, id = 0;
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const h = Math.imul(fx + i, 73856093) ^ Math.imul(fy + j, 19349663) ^ Math.imul(fz + k, 83492791);
    const px = fx + i + hash01(h) - x, py = fy + j + hash01(h + 1013) - y, pz = fz + k + hash01(h + 2027) - z;
    const d = px * px + py * py + pz * pz;
    if (d < f1) { f2 = f1; f1 = d; id = h; } else if (d < f2) f2 = d;
  }
  CELL[0] = Math.sqrt(f1); CELL[1] = Math.sqrt(f2); CELL[2] = hash01(id + 4049);
  return CELL;
}

/**
 * Pure function. Signed distance to a hexagonal crystal (prism with a pyramid tip) in its local frame: axis along
 * +q_w from 0 to length, flat-to-flat radius r.
 *
 * @param {number} qu - local coordinates
 * @param {number} qv
 * @param {number} qw - along the axis
 * @param {number} r - apothem
 * @param {number} len - total length (tip included)
 * @param {number} tip - tip length
 * @param {number} tipNorm - hypot(tip, r)
 * @returns {number}
 *
 * @example sdCrystal(0, 0, 0.1, 0.05, 0.3, 0.1, Math.hypot(0.1, 0.05)) // -0.05
 * @example sdCrystal(0, 0, 0.4, 0.05, 0.3, 0.1, Math.hypot(0.1, 0.05)) > 0 // true
 */
export function sdCrystal(qu, qv, qw, r, len, tip, tipNorm) {
  const au = Math.abs(qu);
  const hexN = Math.max(au, Math.abs(HEX_A * qu + HEX_B * qv), Math.abs(-HEX_A * qu + HEX_B * qv));
  const prism = Math.max(hexN - r, -qw);
  const tipPlane = (hexN * tip + (qw - (len - tip)) * r) / tipNorm;
  return Math.max(prism, tipPlane);
}

/**
 * Near-pure function (writes seam/crack/plate/crystal/eye values into the module INFO buffer for the paint pass).
 * Signed distance of the golem in golem units (negative inside).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example golemField(0, 0, 0) < 0 // true (inside the chest)
 * @example golemField(0, 2, 0) > 0.5 // true
 */
export function golemField(x, y, z) {
  // Boulders: smooth union, plus nearest / second-nearest raw distances for seam grooves.
  let d = FAR, m1 = FAR, m2 = FAR;
  const B = BOULDERS;
  for (let i = 0; i < BOULDER_COUNT; i++) {
    const o = i * ROW;
    const px = x - B[o], py = y - B[o + 1], pz = z - B[o + 2];
    const lower = Math.sqrt(px * px + py * py + pz * pz) - B[o + R_BOUND];
    if (lower > m1 + SEAM_WIDTH && lower > d + B[o + R_K]) continue; // cannot change the union or the seam
    const qx = B[o + 3] * px + B[o + 4] * py + B[o + 5] * pz;
    const qy = B[o + 6] * px + B[o + 7] * py + B[o + 8] * pz;
    const qz = B[o + 9] * px + B[o + 10] * py + B[o + 11] * pz;
    const rr = B[o + R_ROUND];
    const bx = Math.abs(qx) - B[o + R_H] + rr, by = Math.abs(qy) - B[o + R_H + 1] + rr, bz = Math.abs(qz) - B[o + R_H + 2] + rr;
    const ex = Math.max(bx, 0), ey = Math.max(by, 0), ez = Math.max(bz, 0);
    let di = Math.sqrt(ex * ex + ey * ey + ez * ez) + Math.min(Math.max(bx, by, bz), 0) - rr;
    for (let c = 0; c < MAX_CHIPS; c++) {
      const p = o + R_CHIP + 4 * c;
      di = smax(di, qx * B[p] + qy * B[p + 1] + qz * B[p + 2] - B[p + 3], CHIP_K);
    }
    d = smin(d, di, B[o + R_K]);
    if (di < m1) { m2 = m1; m1 = di; } else if (di < m2) m2 = di;
  }

  // Crystals (smooth, no rock detail).
  let dc = FAR;
  const C = CRYSTAL_TABLE;
  for (let i = 0; i < CRYSTAL_COUNT; i++) {
    const o = i * CRYSTAL_ROW;
    const px = x - C[o], py = y - C[o + 1], pz = z - C[o + 2];
    const len = C[o + 13];
    const qw = px * C[o + 9] + py * C[o + 10] + pz * C[o + 11];
    const lower = Math.sqrt(px * px + py * py + pz * pz) - len;
    if (lower > dc) continue;
    const qu = px * C[o + 3] + py * C[o + 4] + pz * C[o + 5];
    const qv = px * C[o + 6] + py * C[o + 7] + pz * C[o + 8];
    dc = Math.min(dc, sdCrystal(qu, qv, qw, C[o + 12], len, C[o + 14], C[o + 15]));
  }
  INFO[I_CRYSTAL] = dc;

  // Far from the surface only a bound is needed.
  if (d > DISP_NEG + NEAR_MARGIN) { INFO[I_SEAM] = INFO[I_CRACK] = INFO[I_EYE] = INFO[I_TUSK] = FAR; return Math.min(d - DISP_NEG, dc); }
  if (d < -DISP_POS - NEAR_MARGIN) { INFO[I_SEAM] = INFO[I_CRACK] = INFO[I_EYE] = INFO[I_TUSK] = FAR; return Math.min(d + DISP_POS, dc); }

  // Seams between boulders and Worley plate cracks (grooves), then crags.
  const seam = m2 - m1;
  INFO[I_SEAM] = seam;
  const sg = 1 - smoothstep(0, SEAM_WIDTH, seam);
  d += SEAM_DEPTH * sg * sg;
  const cell = cellular(x * CRACK_FREQ, y * CRACK_FREQ, z * CRACK_FREQ);
  const crack = cell[1] - cell[0];
  INFO[I_CRACK] = crack; INFO[I_PLATE] = cell[2];
  const cg = 1 - smoothstep(0, CRACK_WIDTH, crack);
  d += CRACK_DEPTH * cg * cg;
  d += LUMP_AMP * fbm3(x * LUMP_FREQ, y * LUMP_FREQ, z * LUMP_FREQ, 2);
  d -= CRAG_AMP * (ridged3(x * CRAG_FREQ + 3.1, y * CRAG_FREQ, z * CRAG_FREQ, 2) - 0.5) * 2;
  d += GRIT_AMP * noise3(x * GRIT_FREQ, y * GRIT_FREQ, z * GRIT_FREQ);

  // Eye slits (mirrored, rolled into a scowl) carved under the brow.
  const ex = Math.abs(x) - EYE.x, ey = y - EYE.y, ez = z - EYE.z;
  const sx = EYE_ROT[0] * ex + EYE_ROT[1] * ey, sy = EYE_ROT[3] * ex + EYE_ROT[4] * ey;
  const ek0 = Math.hypot(sx / EYE.rx, sy / EYE.ry, ez / EYE.rz), ek1 = Math.hypot(sx / (EYE.rx * EYE.rx), sy / (EYE.ry * EYE.ry), ez / (EYE.rz * EYE.rz));
  const eye = ek1 > 0 ? (ek0 * (ek0 - 1)) / ek1 : -EYE.ry;
  INFO[I_EYE] = eye;
  d = smax(d, -eye, EYE_K);

  // Stubby tusks pushing up from the under-bite.
  const tusk = sdCapsule(Math.abs(x), y, z, TUSK.x, TUSK.y, TUSK.z, TUSK.tipX, TUSK.tipY, TUSK.tipZ, TUSK.r0, TUSK.r1);
  INFO[I_TUSK] = tusk;
  d = smin(d, tusk, EYE_K);
  return smin(d, dc, CRYSTAL_K);
}

// ---- Paint (linear rgb)
const STONE_GREY = [0.20, 0.195, 0.185];
const STONE_OCHRE = [0.32, 0.23, 0.13];
const STONE_COOL = [0.15, 0.16, 0.175];
const STONE_PALE = [0.42, 0.40, 0.36]; // worn ridge highlight
const CRACK_DARK = [0.025, 0.02, 0.018];
const LAVA = [1.0, 0.30, 0.035];
const LAVA_CORE = [1.0, 0.72, 0.22];
const MOSS_DARK = [0.05, 0.11, 0.02];
const MOSS_LIGHT = [0.16, 0.27, 0.04];
const LICHEN = [0.52, 0.50, 0.30];
const LICHEN_ORANGE = [0.55, 0.24, 0.05];
const CRYSTAL_DEEP = [0.02, 0.32, 0.36];
const CRYSTAL_TIP = [0.45, 1.0, 0.92];
const EYE_GLOW = [1.0, 0.62, 0.12];
const TUSK_BONE = [0.55, 0.50, 0.40];
const TINT_FREQ = 1.3; // low-frequency stone tint variation per golem unit
const MOSS_FREQ = 3.2, MOSS_FACING = 0.3; // moss noise frequency; normal y where moss starts
const LICHEN_FREQ = 22; // lichen spot cells per golem unit
const GLOW_FREQ = 1.6; // which cracks glow (low-frequency mask)
const CAVITY_DARK = 2.6; // cavity -> dirt darkening gain
const RIDGE_LIGHT = 2.2; // negative cavity -> wear highlight gain

/**
 * Pure function. Blends colour b into out by t (in place on a 3-array; t clamped to [0, 1]).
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
 * Near-pure function (calls golemField, which writes the module INFO buffer). Linear rgb vertex paint of the golem at
 * a surface point (golem units) with unit normal n and mesher cavity value.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} nx
 * @param {number} ny
 * @param {number} nz
 * @param {number} cavity - > 0 in creases, < 0 on ridges
 * @param {Float32Array} out - receives rgb
 * @returns {void}
 *
 * @example const c = new Float32Array(3); paintGolem(0, 0.1, 0.4, 0, 0, 1, 0, c); c[0] < 0.6 // true (grey stone)
 */
export function paintGolem(x, y, z, nx, ny, nz, cavity, out) {
  golemField(x, y, z);
  const seam = INFO[I_SEAM], crack = INFO[I_CRACK], plate = INFO[I_PLATE];
  const crystal = INFO[I_CRYSTAL], eye = INFO[I_EYE], tusk = INFO[I_TUSK];

  // Crystals: deep teal at the root, glowing pale tips.
  if (crystal < 0.012) {
    const t = smoothstep(0.42, 0.6, y + 0.15 * noise3(x * 9, y * 9, z * 9));
    out[0] = CRYSTAL_DEEP[0]; out[1] = CRYSTAL_DEEP[1]; out[2] = CRYSTAL_DEEP[2];
    blendInto(out, CRYSTAL_TIP, t + 0.25 * (1 - Math.abs(nx * nx + nz * nz - 0.5)));
    return;
  }

  // Stone base: per-plate tint, low-frequency ochre/cool drift, fine mottling.
  out[0] = STONE_GREY[0]; out[1] = STONE_GREY[1]; out[2] = STONE_GREY[2];
  const drift = fbm3(x * TINT_FREQ + 7, y * TINT_FREQ, z * TINT_FREQ, 2);
  blendInto(out, STONE_OCHRE, 0.5 * plate + 0.6 * drift);
  blendInto(out, STONE_COOL, 0.6 * (1 - plate) - 0.6 * drift - 0.2);
  const mottle = 1 + 0.18 * fbm3(x * 14, y * 14, z * 14, 2);
  out[0] *= mottle; out[1] *= mottle; out[2] *= mottle;

  // Tusks are old bone.
  if (tusk < 0.01) blendInto(out, TUSK_BONE, 1 - tusk / 0.01);

  // Wear on ridges, dirt in creases.
  blendInto(out, STONE_PALE, -cavity * RIDGE_LIGHT);
  const dirt = 1 - clamp(cavity * CAVITY_DARK, 0, 0.75);
  out[0] *= dirt; out[1] *= dirt; out[2] *= dirt;

  // Moss on upward faces, lichen speckles.
  const mossNoise = fbm3(x * MOSS_FREQ, y * MOSS_FREQ + 4, z * MOSS_FREQ, 3);
  const moss = smoothstep(MOSS_FACING, MOSS_FACING + 0.3, ny + 0.6 * mossNoise) * smoothstep(-0.2, 0.25, y);
  if (moss > 0) {
    const tmp = [MOSS_DARK[0], MOSS_DARK[1], MOSS_DARK[2]];
    blendInto(tmp, MOSS_LIGHT, 0.5 + 0.8 * noise3(x * 18, y * 18, z * 18));
    blendInto(out, tmp, moss);
  }
  const lich = cellular(x * LICHEN_FREQ, y * LICHEN_FREQ, z * LICHEN_FREQ);
  if (lich[0] < 0.22 && lich[2] < 0.35) blendInto(out, lich[2] < 0.12 ? LICHEN_ORANGE : LICHEN, (1 - moss) * 0.8);

  // Cracks and seams: dark, with glowing lava in the deepest parts of some of them.
  const crackT = Math.max(1 - smoothstep(0, CRACK_WIDTH, crack), 1 - smoothstep(0, SEAM_WIDTH, seam));
  blendInto(out, CRACK_DARK, crackT * 1.2);
  const glowMask = smoothstep(-0.1, 0.25, fbm3(x * GLOW_FREQ + 2, y * GLOW_FREQ, z * GLOW_FREQ - 5, 2));
  const glow = smoothstep(0.55, 0.95, crackT) * glowMask * smoothstep(0, 0.06, cavity);
  if (glow > 0) {
    blendInto(out, LAVA, glow);
    blendInto(out, LAVA_CORE, smoothstep(0.5, 1, glow) * smoothstep(0.85, 1, crackT));
  }

  // Eyes glow from inside the slits.
  if (eye < 0.015) {
    blendInto(out, EYE_GLOW, 1 - eye / 0.015);
  }
}

/**
 * Near-pure function (deterministic geometry; only timing in stats varies). Builds the golem with mesher stats.
 *
 * @returns {{mesh: {positions: Float32Array, indices: Uint32Array, colors: Float32Array}, stats: object}}
 *
 * @example buildGolemWithStats().mesh.indices.length / 3 // ~ 200000
 */
export function buildGolemWithStats() {
  const inv = 1 / MODEL_SCALE;
  return meshFromSdf({
    field: (x, y, z) => golemField(x * inv, y * inv, z * inv) * MODEL_SCALE,
    color: (x, y, z, nx, ny, nz, cavity, out) => paintGolem(x * inv, y * inv, z * inv, nx, ny, nz, cavity, out),
    bounds: BOUNDS,
    cells: CELLS,
    lipschitz: LIPSCHITZ,
  });
}

/**
 * Near-pure function (deterministic geometry; only build time varies). The Moss Golem demo sculpt as MeshData.
 *
 * @returns {{positions: Float32Array, indices: Uint32Array, colors: Float32Array}}
 *
 * @example buildGolem().indices.length / 3 // ~ 200000
 */
export function buildGolem() {
  return buildGolemWithStats().mesh;
}
