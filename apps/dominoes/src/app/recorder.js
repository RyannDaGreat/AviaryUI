/**
 * Replay recording. While a run goes, the recorder keeps one frame per 1/REPLAY_HZ simulated second holding only the
 * bodies that moved (index + pose), the tiles that fell, and the running counters. A full pose copy every
 * REPLAY_KEYFRAME frames lets playback jump anywhere without simulating again. Playback interpolates between frames,
 * so slow motion stays smooth.
 */
import {REPLAY_HZ, REPLAY_KEYFRAME} from "./constants.js";

const POSE = 7;  // floats per body: x, y, z, qx, qy, qz, qw

/**
 * Pure function. Writes the blend of two poses into out[at..]: linear position, normalized linear quaternion.
 *
 * @example // halfway between x=0 and x=2, no rotation
 * (() => { const o = new Float32Array(7); lerpPose(new Float32Array([0, 0, 0, 0, 0, 0, 1]), 0, new Float32Array([2, 0, 0, 0, 0, 0, 1]), 0, 0.5, o, 0); return o[0]; })() // 1
 */
export function lerpPose(a, ai, b, bi, t, out, at) {
  for (let c = 0; c < 3; c++) out[at + c] = a[ai + c] + (b[bi + c] - a[ai + c]) * t;
  const dot = a[ai + 3] * b[bi + 3] + a[ai + 4] * b[bi + 4] + a[ai + 5] * b[bi + 5] + a[ai + 6] * b[bi + 6], sign = dot < 0 ? -1 : 1;
  let length = 0;
  for (let c = 3; c < 7; c++) { out[at + c] = a[ai + c] + (sign * b[bi + c] - a[ai + c]) * t; length += out[at + c] ** 2; }
  length = Math.sqrt(length) || 1;
  for (let c = 3; c < 7; c++) out[at + c] /= length;
}

export class Recorder {
  /** Command. Starts a recording from the initial poses (tiles then movers). */
  constructor(initialPoses) {
    this.frames = [{ids: new Uint32Array(0), poses: new Float32Array(0), falls: new Uint32Array(0), rings: [], fallen: 0, chain: 0}];
    this.keys = new Map([[0, Float32Array.from(initialPoses)]]);
    this.pending = new Set();
    this.pendingFalls = [];
    this.pendingRings = [];
    this.cursor = {poses: Float32Array.from(initialPoses), at: 0};  // playback state: full poses at frame `at`
    this.render = Float32Array.from(initialPoses);
    this.lastInterp = [];
  }

  get length() { return this.frames.length; }
  /** Query. Recording length in simulated seconds. */
  get duration() { return (this.frames.length - 1) / REPLAY_HZ; }

  /**
   * Command. Feeds one simulation advance. Emits a frame each time the simulated clock passes a frame boundary.
   *
   * @param {number} time - simulated seconds since the start
   * @param {Float32Array} poses - the sim's full pose array
   * @param {Iterable<number>} dirty - indices written this advance
   * @param {{falls: number[], rings: number[], fallen: number, chain: number}} events
   */
  capture(time, poses, dirty, {falls, rings, fallen, chain}) {
    for (const i of dirty) this.pending.add(i);
    this.pendingFalls.push(...falls);
    this.pendingRings.push(...rings);
    while (time * REPLAY_HZ >= this.frames.length) {
      const ids = Uint32Array.from(this.pending), data = new Float32Array(ids.length * POSE);
      ids.forEach((id, k) => data.set(poses.subarray(id * POSE, id * POSE + POSE), k * POSE));
      this.frames.push({ids, poses: data, falls: Uint32Array.from(this.pendingFalls), rings: this.pendingRings, fallen, chain});
      this.pending.clear(); this.pendingFalls = []; this.pendingRings = [];
      if ((this.frames.length - 1) % REPLAY_KEYFRAME === 0) this.keys.set(this.frames.length - 1, Float32Array.from(poses));
    }
  }

  #apply(f, target) {
    const {ids, poses} = this.frames[f];
    ids.forEach((id, k) => target.set(poses.subarray(k * POSE, k * POSE + POSE), id * POSE));
    return ids;
  }

  /**
   * Command. Moves playback to frame f. Returns the indices that changed, or null when everything may have (a jump).
   */
  seekFrame(f) {
    const cur = this.cursor;
    if (f === cur.at) return [];
    if (f > cur.at && f - cur.at <= REPLAY_KEYFRAME) {
      const changed = new Set();
      for (let g = cur.at + 1; g <= f; g++) for (const id of this.#apply(g, cur.poses)) changed.add(id);
      cur.at = f;
      return changed;
    }
    const key = f - (f % REPLAY_KEYFRAME), base = this.keys.get(key);
    if (cur.poses.length < base.length) cur.poses = new Float32Array(base.length);
    cur.poses.set(base);
    for (let g = key + 1; g <= f; g++) this.#apply(g, cur.poses);
    cur.at = f;
    return null;
  }

  /**
   * Command. Poses to draw at replay time t (simulated seconds), blending the next frame in.
   *
   * @returns {{poses: Float32Array, dirty: number[] | null, frame: number}} dirty null = redraw everything
   */
  sample(t) {
    const frame = Math.min(this.frames.length - 1, Math.max(0, Math.floor(t * REPLAY_HZ))), blend = t * REPLAY_HZ - frame;
    const moved = this.seekFrame(frame), cur = this.cursor.poses;
    if (this.render.length < cur.length) this.render = new Float32Array(cur.length);
    if (moved === null) this.render.set(cur);
    else for (const id of moved) this.render.set(cur.subarray(id * POSE, id * POSE + POSE), id * POSE);
    const dirty = moved === null ? null : new Set(moved);
    for (const id of this.lastInterp) { this.render.set(cur.subarray(id * POSE, id * POSE + POSE), id * POSE); dirty?.add(id); }
    this.lastInterp = [];
    const next = this.frames[frame + 1];
    if (next && blend > 0) {
      next.ids.forEach((id, k) => { lerpPose(cur, id * POSE, next.poses, k * POSE, blend, this.render, id * POSE); this.lastInterp.push(id); dirty?.add(id); });
    }
    return {poses: this.render, dirty: dirty && [...dirty], frame};
  }

  /** Query. Indices of tiles that fell in frames (from, to]. */
  fallsBetween(from, to) {
    const out = [];
    for (let g = Math.max(1, from + 1); g <= Math.min(to, this.frames.length - 1); g++) out.push(...this.frames[g].falls);
    return out;
  }

  /** Query. Bell strikes in frames (from, to]. */
  ringsBetween(from, to) {
    const out = [];
    for (let g = Math.max(1, from + 1); g <= Math.min(to, this.frames.length - 1); g++) out.push(...this.frames[g].rings);
    return out;
  }

  /** Query. Counters at frame f: tiles fallen and chain seconds. */
  statsAt(f) { const {fallen, chain} = this.frames[Math.min(f, this.frames.length - 1)]; return {fallen, chain}; }
}

/**
 * Pure function. Centre of the given bodies' positions, or null when the list is empty.
 *
 * @example centroidOf([0, 1], new Float32Array([0, 0, 0, 0, 0, 0, 1, 2, 4, 6, 0, 0, 0, 1])) // [1, 2, 3]
 */
export function centroidOf(indices, poses) {
  if (!indices.length) return null;
  const sum = [0, 0, 0];
  for (const i of indices) for (let c = 0; c < 3; c++) sum[c] += poses[i * POSE + c];
  return sum.map(v => v / indices.length);
}
