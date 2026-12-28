/**
 * The listener's acoustic environment: casts a few rays per frame from the head through the voxel grid, collects one sweep of
 * RAY_COUNT results, describes the space (analysis.js), smooths the description over time and turns it into reverb settings.
 * Sweeps rotate by the golden angle so successive sweeps sample different directions.
 */
import {castRay, fibonacciDirections} from "./rays.js";
import {DOWN_MIN, FLAT_MAX, UP_MIN, ambienceFilter, presetWeights, returnCutoff, summarize, wetScale} from "./analysis.js";
import {CLASS, CLASS_NAMES} from "./materials.js";

/** Rays per sweep ("a few dozen"). */
export const RAY_COUNT = 32;
/** Longest ray in blocks; a ray that goes this far without a hit has escaped (open sky, far horizon). */
export const RAY_MAX = 64;
/** Rays cast per call to `step`; a sweep takes RAY_COUNT / RAYS_PER_FRAME frames. */
export const RAYS_PER_FRAME = 4;
/** Time constant in seconds of the smoothing of the description (walking into a cave fades over a few seconds, not in a jump). */
export const SMOOTH_SECONDS = 1.4;
/** A listener who moved further than this (blocks) between sweeps was teleported: the description snaps instead of gliding. */
const TELEPORT_DISTANCE = 24;
/** Golden angle, radians: turn applied to the ray set between sweeps. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** Description fields that are smoothed (all numbers). */
const FIELDS = ["sky", "openness", "meanDist", "nearest", "absorb", "damp", "natural", "leaf", "snow", "water", "walled", "rt60"];
const CLASS_COUNT = CLASS_NAMES.length;
const CLASS_IDS = {leaves: CLASS.leaves, snow: CLASS.snow, water: CLASS.water};

export class Environment {
  /**
   * @param {(x: number, y: number, z: number) => number} getBlock
   * @param {object} tables - from materials.js buildTables
   */
  constructor(getBlock, tables) {
    this.getBlock = getBlock; this.tables = tables;
    this.dirs = fibonacciDirections(RAY_COUNT);
    this.rays = {dist: new Float32Array(RAY_COUNT), cls: new Uint8Array(RAY_COUNT), esc: new Uint8Array(RAY_COUNT), up: new Uint8Array(RAY_COUNT), flat: new Uint8Array(RAY_COUNT), down: new Uint8Array(RAY_COUNT)};
    for (let i = 0; i < RAY_COUNT; i++) { const dy = this.dirs[3 * i + 1]; this.rays.up[i] = dy > UP_MIN ? 1 : 0; this.rays.flat[i] = dy >= 0 && dy < FLAT_MAX ? 1 : 0; this.rays.down[i] = dy < DOWN_MIN ? 1 : 0; }
    this.head = {x: 0, y: 0, z: 0, underwater: false};
    this.cursor = 0; this.sweeps = 0; this.sweepFrom = null;
    this.seen = null; // the latest raw description
    this.smooth = null; // the smoothed description
    this.points = new Float32Array(3 * RAY_COUNT); // where each ray ended (hit point, or the far end when it escaped)
    this.roofClass = 0; // class of the surface most upward rays hit (0 = open sky)
    this.hit = {id: 0, axis: 0};
    this.cost = {rays: 0, ms: 0};
  }

  /** Command. Sets where the listener's head is. */
  setHead(x, y, z, underwater) { const h = this.head; h.x = x; h.y = y; h.z = z; h.underwater = underwater; }

  /** Command. Casts one ray (index i of the current sweep) and stores the result. */
  castOne(i) {
    const {dirs, rays, head, tables} = this, turn = this.sweeps * GOLDEN_ANGLE, cos = Math.cos(turn), sin = Math.sin(turn);
    const bx = dirs[3 * i], dy = dirs[3 * i + 1], bz = dirs[3 * i + 2], dx = bx * cos - bz * sin, dz = bx * sin + bz * cos;
    const d = castRay(this.getBlock, tables.solid, head.underwater ? null : tables.liquid, head.x, head.y, head.z, dx, dy, dz, RAY_MAX, this.hit);
    rays.dist[i] = d;
    this.points[3 * i] = head.x + dx * d; this.points[3 * i + 1] = head.y + dy * d; this.points[3 * i + 2] = head.z + dz * d;
    const escaped = d >= RAY_MAX;
    rays.esc[i] = escaped ? 1 : 0;
    rays.cls[i] = escaped ? 0 : this.hit.id < 0 ? CLASS.stone : tables.cls[this.hit.id];
  }

  /**
   * Command. Casts RAYS_PER_FRAME rays; when a sweep is complete describes it; smooths the description by dt.
   * Measures its own cost in `this.cost`.
   *
   * @param {number} dt - seconds since the last call
   */
  step(dt) {
    const t0 = performance.now();
    if (this.cursor === 0) this.sweepFrom = {x: this.head.x, y: this.head.y, z: this.head.z};
    for (let k = 0; k < RAYS_PER_FRAME; k++) {
      this.castOne(this.cursor++);
      if (this.cursor === RAY_COUNT) { this.finishSweep(); this.cursor = 0; this.sweeps++; this.sweepFrom = {x: this.head.x, y: this.head.y, z: this.head.z}; }
    }
    this.cost.rays += RAYS_PER_FRAME; this.cost.ms += performance.now() - t0;
    this.glide(dt);
  }

  /** Command. Casts a whole sweep at once and snaps the smoothed description to it (start of a world, teleports, tests). */
  scanNow() {
    for (let i = 0; i < RAY_COUNT; i++) this.castOne(i);
    this.cursor = 0; this.finishSweep(true); this.sweeps++;
  }

  /** Command. Describes the finished sweep. */
  finishSweep(snap = false) {
    this.seen = summarize(this.rays, RAY_COUNT, this.tables, CLASS_IDS);
    const votes = new Uint8Array(CLASS_COUNT);
    for (let i = 0; i < RAY_COUNT; i++) if (this.rays.up[i] && !this.rays.esc[i]) votes[this.rays.cls[i]]++;
    this.roofClass = votes.reduce((best, n, c) => (n > votes[best] ? c : best), 0);
    const from = this.sweepFrom, h = this.head;
    const jumped = from && Math.hypot(h.x - from.x, h.y - from.y, h.z - from.z) > TELEPORT_DISTANCE;
    if (snap || jumped || !this.smooth) this.smooth = {...this.seen};
  }

  /** Command. Moves the smoothed description toward the latest one. */
  glide(dt) {
    if (!this.seen || !this.smooth) return;
    const k = 1 - Math.exp(-dt / SMOOTH_SECONDS);
    for (const f of FIELDS) this.smooth[f] += (this.seen[f] - this.smooth[f]) * k;
  }

  /** Query. Vertical component of ray i's direction (y is up): above 0.3 means it points at the ceiling or sky. */
  dirY(i) { return this.dirs[3 * i + 1]; }

  /** Query. The point where ray i of the latest sweep ended, as {x, y, z}. */
  hitPoint(i) { return {x: this.points[3 * i], y: this.points[3 * i + 1], z: this.points[3 * i + 2]}; }

  /** Query. The description the reverb is driven by (smoothed), or null before the first sweep completes. */
  get description() { return this.smooth; }

  /**
   * Query. Settings for `space.apply`, or null before the first sweep completes.
   *
   * @returns {{weights: Record<string, number>, wetScale: number, returnCutoff: number, ambCutoff: number, ambGain: number, underwater: boolean}|null}
   */
  params() {
    const m = this.smooth;
    if (!m) return null;
    const amb = ambienceFilter(m.sky);
    return {weights: presetWeights(m, this.head.underwater), wetScale: wetScale(m.snow), returnCutoff: returnCutoff(m.damp), ambCutoff: amb.cutoff, ambGain: amb.gain, underwater: this.head.underwater};
  }

  /** Query. Mean cost of one ray in microseconds so far. */
  get microsecondsPerRay() { return this.cost.rays ? (this.cost.ms * 1000) / this.cost.rays : 0; }
}
