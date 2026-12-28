/**
 * Raindrop rings on puddles and water, one definition in JS (the reference the tests use) and one in GLSL (the chunk shader), line for line.
 *
 * Every block square (a cell) holds RIPPLE_SLOTS drop sites. A site is its own clock: it has its own period and phase (from the hash of the
 * cell and the site), and every cycle it drops a new raindrop at a new random spot anywhere inside the cell, with its own ring size. So
 * neighbouring puddles never ring together, one spot sees several rings of different ages, and there is no lattice. A ring never reaches further
 * than RIPPLE_RADIUS[1] < half a cell, so a point only needs the 2 x 2 cells nearest to it. The share of cycles that really drop follows the
 * strength of the rain (each cycle draws a number and drops when it is below the strength: light rain is a thin sample of heavy rain).
 *
 * The hash is integer (PCG3D, Jarzynski and Olano 2020): exact at any distance, unlike `fract(sin(..))` whose input loses its fraction far from
 * the origin and whose result differs from GPU to GPU. All the ring maths is done relative to the cell the point is in, so the numbers stay
 * small however far out the point is (the point itself is a float32 in the shader: 1/16 block at 1e6, so only the pixel grid gets coarser).
 */

/** Drop sites per block square. */
export const RIPPLE_SLOTS = 2;
/** Seconds between two drops of one site: the shortest and the longest (each site keeps its own). */
export const RIPPLE_PERIOD = [0.9, 1.5];
/** Largest radius of a ring in blocks (the shortest and the longest; each drop keeps its own). The longest must stay below 0.5: only 2 x 2 cells are searched. */
export const RIPPLE_RADIUS = [0.2, 0.35];
/** Width of the ring's crest in blocks, and the steepness it tilts the normal (the caller scales it). */
export const RIPPLE_BAND = 0.07;

const U24 = 16777216, U16 = 65536;

/**
 * Pure function. PCG3D: three unsigned 32 bit integers mixed into three, the same as `pcg3d` in the GLSL below.
 *
 * @param {number} x @param {number} y @param {number} z - integers (negative ones wrap like uint(int))
 * @returns {number[]} [a, b, c], each in [0, 2^32)
 *
 * @example pcg3d(0, 0, 0).length // 3
 * @example pcg3d(1, 2, 3)[0] !== pcg3d(2, 1, 3)[0] // true: order matters
 */
export function pcg3d(x, y, z) {
  let a = (Math.imul(x, 1664525) + 1013904223) >>> 0, b = (Math.imul(y, 1664525) + 1013904223) >>> 0, c = (Math.imul(z, 1664525) + 1013904223) >>> 0;
  a = (a + Math.imul(b, c)) >>> 0; b = (b + Math.imul(c, a)) >>> 0; c = (c + Math.imul(a, b)) >>> 0;
  a = (a ^ (a >>> 16)) >>> 0; b = (b ^ (b >>> 16)) >>> 0; c = (c ^ (c >>> 16)) >>> 0;
  a = (a + Math.imul(b, c)) >>> 0; b = (b + Math.imul(c, a)) >>> 0; c = (c + Math.imul(a, b)) >>> 0;
  return [a, b, c];
}

/**
 * Pure function. The state of one drop site at time t: where its current ring is and how old it is.
 *
 * @param {number} cx @param {number} cz - integer cell
 * @param {number} slot - 0..RIPPLE_SLOTS-1
 * @param {number} t - seconds
 * @param {number} rain - strength 0..1 (the share of cycles that drop)
 * @returns {{cycle: number, age: number, x: number, z: number, radius: number, on: boolean, period: number}} (x, z) is the drop's spot in blocks relative to the cell's corner, age 0..1 over one cycle
 *
 * @example ripple(0, 0, 0, 0, 1).age >= 0 // true
 * @example ripple(3, 4, 1, 10, 1).x >= 0 && ripple(3, 4, 1, 10, 1).x < 1 // true: inside the cell
 */
export function ripple(cx, cz, slot, t, rain) {
  const h = pcg3d(cx, cz, slot);
  const period = RIPPLE_PERIOD[0] + (RIPPLE_PERIOD[1] - RIPPLE_PERIOD[0]) * ((h[0] >>> 8) / U24);
  const x = t / period + (h[1] >>> 8) / U24, cycle = Math.floor(x);
  const c = pcg3d(h[2], cycle >>> 0, h[0]);
  return {
    cycle, age: x - cycle, period, x: (c[0] >>> 8) / U24, z: (c[1] >>> 8) / U24,
    radius: RIPPLE_RADIUS[0] + (RIPPLE_RADIUS[1] - RIPPLE_RADIUS[0]) * ((c[2] >>> 16) / U16),
    on: ((c[2] & 0xffff) / U16) < rain,
  };
}

/**
 * Pure function. Slope (x, z) of the water surface at a point from all the rings around it: each ring tilts outward ahead of its crest and inward behind it.
 *
 * @param {number} px @param {number} pz - world position in blocks
 * @param {number} t - seconds
 * @param {number} rain - strength 0..1 (0: no rings at all)
 * @returns {number[]} [slope_x, slope_z]
 *
 * @example rippleSlope(5.5, 5.5, 3, 0) // [0, 0]: no rain, no rings
 * @example rippleSlope(5.5, 5.5, 3, 1).length // 2
 */
export function rippleSlope(px, pz, t, rain) {
  if (rain <= 0) return [0, 0];
  const bx = Math.floor(px), bz = Math.floor(pz), lx = px - bx, lz = pz - bz;
  const x0 = bx + (lx < 0.5 ? -1 : 0), z0 = bz + (lz < 0.5 ? -1 : 0);
  let sx = 0, sz = 0;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let s = 0; s < RIPPLE_SLOTS; s++) {
    const r = ripple(x0 + i, z0 + j, s, t, rain);
    if (!r.on) continue;
    const dx = lx - (x0 + i - bx + r.x), dz = lz - (z0 + j - bz + r.z), dist = Math.hypot(dx, dz), off = dist - r.age * r.radius;
    const edge = Math.min(Math.max(Math.abs(off) / RIPPLE_BAND, 0), 1), smooth = 1 - edge * edge * (3 - 2 * edge);
    const k = (off / RIPPLE_BAND) * smooth * (1 - r.age) / Math.max(dist, 0.001);
    sx += dx * k; sz += dz * k;
  }
  return [sx, sz];
}

/** GLSL for the chunk shader: `pcg3d(uvec3)` and `rippleSlope(p, t, rain)`, the two functions above. */
export const RIPPLE_GLSL = `
uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
/** One drop site (cell, slot): the slope it adds at lp, a point given relative to the corner of cell \`base\`. */
vec2 rippleSite(vec2 lp, ivec2 cell, ivec2 base, int slot, float t, float rain) {
  uvec3 h = pcg3d(uvec3(uint(cell.x), uint(cell.y), uint(slot)));
  float period = mix(${RIPPLE_PERIOD[0].toFixed(2)}, ${RIPPLE_PERIOD[1].toFixed(2)}, float(h.x >> 8u) / ${U24}.0);
  float x = t / period + float(h.y >> 8u) / ${U24}.0, cycle = floor(x), age = x - cycle;
  uvec3 c = pcg3d(uvec3(h.z, uint(int(cycle)), h.x));
  float radius = mix(${RIPPLE_RADIUS[0].toFixed(2)}, ${RIPPLE_RADIUS[1].toFixed(2)}, float(c.z >> 16u) / ${U16}.0);
  if (float(c.z & 0xffffu) / ${U16}.0 >= rain) return vec2(0.0);
  vec2 d = lp - (vec2(cell - base) + vec2(float(c.x >> 8u), float(c.y >> 8u)) / ${U24}.0);
  float dist = length(d), off = dist - age * radius;
  float band = ${RIPPLE_BAND.toFixed(2)};
  return d / max(dist, 0.001) * (off / band) * (1.0 - smoothstep(0.0, band, abs(off))) * (1.0 - age);
}
/** Slope (x, z) of the rings at p (blocks), from the 2 x 2 cells nearest to it. */
vec2 rippleSlope(vec2 p, float t, float rain) {
  if (rain <= 0.0) return vec2(0.0);
  vec2 f = floor(p), lp = p - f;
  ivec2 base = ivec2(f), first = base - ivec2(lp.x < 0.5 ? 1 : 0, lp.y < 0.5 ? 1 : 0);
  vec2 sum = vec2(0.0);
  for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) for (int s = 0; s < ${RIPPLE_SLOTS}; s++) sum += rippleSite(lp, first + ivec2(i, j), base, s, t, rain);
  return sum;
}`;
