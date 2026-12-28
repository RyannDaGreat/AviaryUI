/**
 * Turtle: builds a coaster track the way a person draws one, as a list of moves (straight, hill, banked turn, loop, corkscrew)
 * from a starting pose. Because every move continues from the pose the last one ended in, the curve is smooth where moves meet.
 *
 * Pose: yaw about the world vertical (0 looks toward -z, positive turns LEFT), pitch (positive climbs; a loop is a pitch of a full
 * turn), roll about the direction of travel (positive banks RIGHT, as in a right turn). The ops take "right" turns positive so a bank
 * and a turn of the same sign go together.
 *
 *   T = (-sin yaw cos pitch, sin pitch, -cos yaw cos pitch)            direction of travel
 *   U = U0 cos roll + (T x U0) sin roll,  U0 = (sin yaw sin pitch, cos pitch, cos yaw sin pitch)    the seat's up
 */
import {SAMPLE_STEP, vec} from "./track.js";

const {dot, cross, unit} = vec;

/** Pure function. Direction of travel for a pose. @example tangentOf(0, 0) // [-0, 0, -1] (north) */
export const tangentOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

/** Pure function. Up vector of a pose. @example upOf(0, 0, 0) // [0, 1, 0] */
export function upOf(yaw, pitch, roll) {
  const t = tangentOf(yaw, pitch), u0 = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)], s = cross(t, u0);
  return [0, 1, 2].map(i => u0[i] * Math.cos(roll) + s[i] * Math.sin(roll));
}

/** Pure function. How a quantity that changes by 1 in total is spread over a move: "even" (constant rate) or "ease" (rate 0 at both ends, smooth curvature). Returns the share done at k in 0..1. @example share("ease", 0.5) // 0.5 */
export const share = (profile, k) => profile === "ease" ? k - Math.sin(2 * Math.PI * k) / (2 * Math.PI) : k;

export class Turtle {
  /**
   * @param {number[]} pos - [x, y, z] start of the track
   * @param {{yaw?: number, pitch?: number, roll?: number}} [pose]
   */
  constructor(pos, {yaw = 0, pitch = 0, roll = 0} = {}) {
    this.pos = [...pos]; this.yaw = yaw; this.pitch = pitch; this.roll = roll;
    this.pts = [[...pos]]; this.ups = [upOf(yaw, pitch, roll)];
    this.dist = 0; this.zones = []; this.open = null;
  }

  /**
   * Command. One move of `length` blocks. Each of `right` (turn to the right, radians), `climb` (pitch change) and `roll` (bank change)
   * is the total change over the move; `ease` picks how each is spread ("even" or "ease", default "ease" for roll and climb and "even" for right).
   *
   * @param {number} length
   * @param {{right?: number, climb?: number, roll?: number, rightProfile?: string, climbProfile?: string, rollProfile?: string}} [o]
   * @returns {Turtle} this, to chain
   */
  move(length, {right = 0, climb = 0, roll = 0, rightProfile = "even", climbProfile = "even", rollProfile = "ease"} = {}) {
    const n = Math.max(1, Math.ceil(length / SAMPLE_STEP)), y0 = this.yaw, p0 = this.pitch, r0 = this.roll;
    for (let i = 1; i <= n; i++) {
      const k = i / n, mid = (i - 0.5) / n;
      const yaw = y0 - right * share(rightProfile, k), pitch = p0 + climb * share(climbProfile, k), roll0 = r0 + roll * share(rollProfile, k);
      const yawM = y0 - right * share(rightProfile, mid), pitchM = p0 + climb * share(climbProfile, mid), t = tangentOf(yawM, pitchM), ds = length / n;
      for (let a = 0; a < 3; a++) this.pos[a] += t[a] * ds;
      this.yaw = yaw; this.pitch = pitch; this.roll = roll0;
      this.pts.push([...this.pos]); this.ups.push(upOf(yaw, pitch, roll0));
      this.dist += ds;
    }
    return this;
  }

  /** Command. A straight piece. */
  straight(length) { return this.move(length); }

  /** Command. A climb or a drop that turns the pitch by `angle` radians over `length` (a rounded transition, curvature zero at both ends). */
  pitchBy(length, angle) { return this.move(length, {climb: angle, climbProfile: "ease"}); }

  /** Command. A turn to the right by `angle` radians (negative turns left) over `length`; the track rolls to `bank` radians (same sign as the turn) and back. */
  turn(length, angle, bank = 0) {
    const roll0 = this.roll;
    this.move(length * 0.3, {right: angle * 0.3, roll: bank - roll0});
    this.move(length * 0.4, {right: angle * 0.4});
    return this.move(length * 0.3, {right: angle * 0.3, roll: roll0 - bank});
  }

  /** Command. Rolls to a bank angle (absolute) over `length` while going straight. */
  rollTo(length, bank) { return this.move(length, {roll: bank - this.roll}); }

  /**
   * Command. A vertical loop of the given radius: the pitch turns a full circle over 2 pi r. `drift` radians of right turn in the
   * first half and the same to the left in the second shift the exit sideways, so the track does not cross itself.
   */
  loop(radius, drift = 0.12) {
    const length = 2 * Math.PI * radius, half = length / 2;
    this.move(half, {climb: Math.PI, right: drift, rightProfile: "even"});
    this.move(half, {climb: Math.PI, right: -drift, rightProfile: "even"});
    this.pitch -= 2 * Math.PI;
    return this;
  }

  /**
   * Command. A corkscrew: the track rolls a full turn while its path winds once round the straight line of travel, `radius` blocks
   * wide at the widest. `dir` 1 rolls right, -1 left. Starts and ends on the straight line with the same direction and up.
   */
  corkscrew(length, radius = 3, dir = 1) {
    const T0 = tangentOf(this.yaw, this.pitch), U0 = upOf(this.yaw, this.pitch, this.roll), S0 = cross(T0, U0);
    const n = Math.max(2, Math.ceil(length / SAMPLE_STEP)), start = [...this.pos], cork = [];
    const offset = s => { const k = s / length, R = radius * Math.sin(Math.PI * k) ** 2, phi = dir * 2 * Math.PI * k; return [0, 1, 2].map(a => start[a] + T0[a] * s + R * (Math.cos(phi) * S0[a] + Math.sin(phi) * U0[a])); };
    for (let i = 1; i <= n; i++) cork.push(offset(length * i / n));
    cork.forEach((p, i) => {
      const s = length * (i + 1) / n, ahead = offset(Math.min(length, s + 0.05)), behind = offset(Math.max(0, s - 0.05)), t = unit([0, 1, 2].map(a => ahead[a] - behind[a]));
      const k = s / length, phi = dir * 2 * Math.PI * k, base = unit([0, 1, 2].map(a => U0[a] - t[a] * dot(U0, t))), side = cross(t, base);
      this.pts.push(p); this.ups.push([0, 1, 2].map(a => base[a] * Math.cos(phi) + side[a] * Math.sin(phi)));
    });
    this.dist += cork.reduce((sum, q, i) => sum + Math.hypot(...[0, 1, 2].map(a => q[a] - (i ? cork[i - 1] : start)[a])), 0); // the true arc, longer than the straight line
    this.pos = [...cork[cork.length - 1]]; // a copy: moves mutate `pos`, and the last point is already in `pts`
    return this;
  }

  /** Command. Starts a zone (chain lift, brake run, booster, station) at the current distance; `end()` closes it. */
  zone(kind, params = {}) { this.open = {kind, from: this.dist, ...params}; return this; }

  /** Command. Ends the zone that `zone` started. */
  end() { this.zones.push({...this.open, to: this.dist}); this.open = null; return this; }

  /**
   * Command. Makes the end meet the start: from `tail` blocks before the end the path is moved by a growing share of the gap, so the
   * track closes without a kink (the pose at the end should already be the start pose, only the position is off).
   * @returns {Turtle} this
   */
  close(tail) {
    const first = this.pts[0], last = this.pts[this.pts.length - 1], gap = [0, 1, 2].map(a => first[a] - last[a]);
    const from = this.dist - tail, along = [0]; // distances along the original line, taken before any point moves
    for (let i = 1; i < this.pts.length; i++) along.push(along[i - 1] + Math.hypot(this.pts[i][0] - this.pts[i - 1][0], this.pts[i][1] - this.pts[i - 1][1], this.pts[i][2] - this.pts[i - 1][2]));
    this.pts.forEach((p, i) => {
      const k = Math.min(1, Math.max(0, (along[i] - from) / tail)), e = k * k * (3 - 2 * k);
      if (k > 0) for (let a = 0; a < 3; a++) p[a] += gap[a] * e;
    });
    return this;
  }
}
