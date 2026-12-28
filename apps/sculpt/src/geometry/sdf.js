/**
 * Signed distance function (SDF) building blocks for procedural sculpts. Negative = inside.
 * All take plain numbers (no vector objects) so the hot loops stay allocation free and fast.
 */

/**
 * Pure function. Clamps x to [lo, hi].
 *
 * @param {number} x
 * @param {number} lo
 * @param {number} hi
 * @returns {number}
 *
 * @example clamp(1.5, 0, 1) // 1
 * @example clamp(-2, -1, 1) // -1
 */
export function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

/**
 * Pure function. Linear interpolation a + (b - a) t.
 *
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 *
 * @example mix(2, 4, 0.25) // 2.5
 */
export function mix(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Pure function. Hermite smoothstep of x between edges e0 and e1 (0 below e0, 1 above e1).
 *
 * @param {number} e0
 * @param {number} e1
 * @param {number} x
 * @returns {number}
 *
 * @example smoothstep(0, 1, 0.5) // 0.5
 * @example smoothstep(0, 2, 3) // 1
 */
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Pure function. Polynomial smooth minimum (smooth union) with blend radius k.
 *
 * @param {number} a
 * @param {number} b
 * @param {number} k - blend radius (> 0)
 * @returns {number}
 *
 * @example smin(1, 2, 0.1) // 1 (far apart: plain min)
 * @example smin(0, 0, 0.4) // -0.1
 */
export function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/**
 * Pure function. Polynomial smooth maximum (smooth intersection / subtraction when b is negated).
 *
 * @param {number} a
 * @param {number} b
 * @param {number} k - blend radius (> 0)
 * @returns {number}
 *
 * @example smax(1, 2, 0.1) // 2
 * @example smax(0, 0, 0.4) // 0.1
 */
export function smax(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

/**
 * Pure function. Distance from point to sphere.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} cx - centre
 * @param {number} cy
 * @param {number} cz
 * @param {number} r - radius
 * @returns {number}
 *
 * @example sdSphere(2, 0, 0, 0, 0, 0, 1) // 1
 */
export function sdSphere(x, y, z, cx, cy, cz, r) {
  const dx = x - cx, dy = y - cy, dz = z - cz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

/**
 * Pure function. Approximate (bound-preserving) distance to an axis-aligned ellipsoid (Quilez' k0*(k0-1)/k1 form).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} cx - centre
 * @param {number} cy
 * @param {number} cz
 * @param {number} rx - semi-axes
 * @param {number} ry
 * @param {number} rz
 * @returns {number}
 *
 * @example sdEllipsoid(2, 0, 0, 0, 0, 0, 1, 1, 1) // 1
 * @example sdEllipsoid(0, 0, 0, 0, 0, 0, 2, 1, 1) < 0 // true
 */
export function sdEllipsoid(x, y, z, cx, cy, cz, rx, ry, rz) {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  const k0 = Math.sqrt(px * px + py * py + pz * pz);
  if (k0 < 1e-9) return -Math.min(rx, ry, rz);
  const qx = px / rx, qy = py / ry, qz = pz / rz;
  const k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
  return (k0 * (k0 - 1)) / k1;
}

/**
 * Pure function. Distance to a capsule with linearly varying radius (round cone) from point a (radius ra) to b (rb).
 * Uses the simple projected-radius approximation, which is exact when ra === rb and a close bound otherwise.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} ax - segment start
 * @param {number} ay
 * @param {number} az
 * @param {number} bx - segment end
 * @param {number} by
 * @param {number} bz
 * @param {number} ra - radius at a
 * @param {number} rb - radius at b
 * @returns {number}
 *
 * @example sdCapsule(0, 2, 0, 0, 0, 0, 0, 1, 0, 0.5, 0.5) // 0.5
 * @example sdCapsule(1, 0.5, 0, 0, 0, 0, 0, 1, 0, 0.5, 0.5) // 0.5
 */
export function sdCapsule(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const pax = x - ax, pay = y - ay, paz = z - az;
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
  const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
}

/**
 * Pure function. Distance to a torus in the XZ plane (axis Y) centred at c with major radius R and tube radius r.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} cx
 * @param {number} cy
 * @param {number} cz
 * @param {number} R - major radius
 * @param {number} r - tube radius
 * @returns {number}
 *
 * @example sdTorusY(1, 0, 0, 0, 0, 0, 1, 0.25) // -0.25
 * @example sdTorusY(0, 0, 0, 0, 0, 0, 1, 0.25) // 0.75
 */
export function sdTorusY(x, y, z, cx, cy, cz, R, r) {
  const dx = x - cx, dy = y - cy, dz = z - cz;
  const q = Math.sqrt(dx * dx + dz * dz) - R;
  return Math.sqrt(q * q + dy * dy) - r;
}

/**
 * Pure function. Distance to an axis-aligned box with half-extents (hx, hy, hz) and corner rounding radius rr.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} cx
 * @param {number} cy
 * @param {number} cz
 * @param {number} hx
 * @param {number} hy
 * @param {number} hz
 * @param {number} rr - rounding radius (0 = sharp)
 * @returns {number}
 *
 * @example sdBox(2, 0, 0, 0, 0, 0, 1, 1, 1, 0) // 1
 * @example sdBox(0, 0, 0, 0, 0, 0, 1, 1, 1, 0) // -1
 */
export function sdBox(x, y, z, cx, cy, cz, hx, hy, hz, rr) {
  const qx = Math.abs(x - cx) - hx + rr, qy = Math.abs(y - cy) - hy + rr, qz = Math.abs(z - cz) - hz + rr;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - rr;
}

/**
 * Pure function. Distance to a capped vertical cylinder (axis Y) of radius r spanning y in [y0, y1].
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} cx - axis position
 * @param {number} cz
 * @param {number} r
 * @param {number} y0
 * @param {number} y1
 * @returns {number}
 *
 * @example sdCylinderY(2, 0.5, 0, 0, 0, 1, 0, 1) // 1
 * @example sdCylinderY(0, 0.5, 0, 0, 0, 1, 0, 1) // -0.5
 */
export function sdCylinderY(x, y, z, cx, cz, r, y0, y1) {
  const dx = x - cx, dz = z - cz;
  const dr = Math.sqrt(dx * dx + dz * dz) - r;
  const dy = Math.max(y0 - y, y - y1);
  const ox = Math.max(dr, 0), oy = Math.max(dy, 0);
  return Math.min(Math.max(dr, dy), 0) + Math.sqrt(ox * ox + oy * oy);
}
