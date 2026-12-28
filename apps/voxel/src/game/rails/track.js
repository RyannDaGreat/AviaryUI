/**
 * Track: one smooth curve a cart rides on. A cell rail piece makes a Track of about one block; a coaster is a few long ones.
 * A Track holds evenly spaced samples (position, unit tangent T, unit up U, curvature vector K = dT/ds) so the physics can read
 * any distance s along it in constant time. Frames: T forward, U up (the seat pushes toward U), S = T x U is the rider's right.
 * No THREE and no world here: this file is pure, so node tests and the world workers can load it.
 */

/** Distance between two samples of a Track (blocks). Curvature is measured over two of them, so it is the smallest curve radius that reads well. */
export const SAMPLE_STEP = 0.25;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const vec = {dot, cross, sub, len, unit, lerp3};

/**
 * Pure function. Resamples a polyline (with an up vector per point) to evenly spaced points.
 *
 * @param {number[][]} pts - [[x, y, z], ...] at least two points
 * @param {number[][]} ups - an up vector per point
 * @param {number} [step] - target spacing; the real spacing is the length divided by a whole number of steps
 * @returns {{P: number[][], U: number[][], length: number}}
 *
 * @example resampleEven([[0, 0, 0], [1, 0, 0]], [[0, 1, 0], [0, 1, 0]], 0.25).P.length // 5
 */
export function resampleEven(pts, ups, step = SAMPLE_STEP) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
  const length = cum[cum.length - 1], n = Math.max(2, Math.ceil(length / step) + 1), P = [], U = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const d = length * i / (n - 1);
    while (j < pts.length - 1 && cum[j] < d) j++;
    const k = cum[j] === cum[j - 1] ? 0 : (d - cum[j - 1]) / (cum[j] - cum[j - 1]);
    P.push(lerp3(pts[j - 1], pts[j], k)); U.push(lerp3(ups[j - 1], ups[j], k));
  }
  return {P, U, length};
}

export class Track {
  /**
   * @param {object} o
   * @param {number[][]} o.pts - points along the curve, first to last; need not be even (they are resampled)
   * @param {number[][]} [o.ups] - up vector per point; default is world up made perpendicular to the tangent
   * @param {string} [o.id] - name for saves, tests and links
   * @param {object[]} [o.zones] - [{from, to, kind: "chain"|"brake"|"boost"|"station"|"detect", ...}] distances along the track
   * @param {object} [o.flags] - free data: {cell: [x, y, z], bank: bool, coaster: bool, circuit: bool, limit: number, maxSpeed: number}
   */
  constructor({pts, ups, id = "", zones = [], flags = {}}) {
    const upList = ups ?? pts.map(() => [0, 1, 0]);
    const {P, U, length} = resampleEven(pts, upList);
    this.id = id; this.zones = zones; this.flags = flags;
    this.n = P.length; this.length = length; this.h = length / (this.n - 1);
    this.P = P;
    this.T = P.map((p, i) => unit(sub(P[Math.min(i + 1, this.n - 1)], P[Math.max(i - 1, 0)])));
    this.U = U.map((u, i) => { const t = this.T[i]; return unit(sub(u, [t[0] * dot(u, t), t[1] * dot(u, t), t[2] * dot(u, t)])); });
    this.K = this.T.map((t, i) => {
      const a = Math.max(i - 1, 0), b = Math.min(i + 1, this.n - 1), ds = (b - a) * this.h || 1;
      return [(this.T[b][0] - this.T[a][0]) / ds, (this.T[b][1] - this.T[a][1]) / ds, (this.T[b][2] - this.T[a][2]) / ds];
    });
    /** Connections of the two ends, filled by the network: [{track, end}, ...] for end 0 and end 1. */
    this.links = [[], []];
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of P) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
    this.box = {lo, hi};
  }

  /**
   * Query. The frame at a distance along the track (clamped to the ends). Fills and returns `out` (no allocation when given).
   *
   * @param {number} s - distance, blocks
   * @param {{p: number[], t: number[], u: number[], k: number[]}} [out]
   * @returns {{p: number[], t: number[], u: number[], k: number[]}} position, unit tangent, unit up, curvature vector
   */
  sample(s, out = {p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], k: [0, 0, 0]}) {
    const f = Math.min(this.n - 1 - 1e-9, Math.max(0, s / this.h)), i = Math.floor(f), k = f - i;
    for (let a = 0; a < 3; a++) {
      out.p[a] = this.P[i][a] + (this.P[i + 1][a] - this.P[i][a]) * k;
      out.t[a] = this.T[i][a] + (this.T[i + 1][a] - this.T[i][a]) * k;
      out.u[a] = this.U[i][a] + (this.U[i + 1][a] - this.U[i][a]) * k;
      out.k[a] = this.K[i][a] + (this.K[i + 1][a] - this.K[i][a]) * k;
    }
    const tl = len(out.t) || 1, ul = len(out.u) || 1;
    for (let a = 0; a < 3; a++) { out.t[a] /= tl; out.u[a] /= ul; }
    return out;
  }

  /** Query. The zone of a kind that covers distance s, or undefined. */
  zoneAt(s, kind) { return this.zones.find(z => (!kind || z.kind === kind) && s >= z.from && s <= z.to); }

  /**
   * Query. Distance along the track nearest to a point, and how far the point is from the track.
   *
   * @param {number[]} point - [x, y, z]
   * @returns {{s: number, dist: number}}
   */
  nearest(point) {
    let best = Infinity, bi = 0;
    for (let i = 0; i < this.n; i++) {
      const d = (this.P[i][0] - point[0]) ** 2 + (this.P[i][1] - point[1]) ** 2 + (this.P[i][2] - point[2]) ** 2;
      if (d < best) { best = d; bi = i; }
    }
    return {s: bi * this.h, dist: Math.sqrt(best)};
  }

  /**
   * Query. The track's force on a rider at a distance, in G, and the forward axes: vertical (into the seat, 1 standing still on level
   * track, negative when the rider would leave the seat) and lateral (to the rider's right).
   *
   * @param {number} s @param {number} v - speed along the track (sign does not matter)
   * @param {number} gravity - blocks per second squared
   * @returns {{vertical: number, lateral: number}}
   *
   * @example new Track({pts: [[0, 0, 0], [0, 0, -10]]}).forces(5, 8, 26) // {vertical: 1, lateral: 0}
   */
  forces(s, v, gravity) {
    const f = this.sample(s), a = [f.k[0] * v * v, f.k[1] * v * v + gravity, f.k[2] * v * v], side = cross(f.t, f.u);
    return {vertical: dot(a, f.u) / gravity, lateral: dot(a, side) / gravity};
  }
}
