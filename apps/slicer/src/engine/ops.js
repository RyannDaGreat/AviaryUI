/**
 * Move list of one layer plus the builder that fills it. The builder owns the nozzle position and decides, for every travel,
 * whether it needs a retraction. Retractions, Z moves, E values and feed rates are turned into text later by the G-code writer,
 * so that layer-time slowdown can rescale feed rates first.
 */
import {travelInside} from "./pathing.js";

export const OP_TRAVEL = 0;
export const OP_EXTRUDE = 1;
/** Moves shorter than this (mm) are dropped: below the 1 micron geometry grid they are rounding noise and would print as zero-length G-code lines. */
const MIN_MOVE_MM = 0.01;
const INITIAL_CAPACITY = 1024;

/** Growable struct-of-arrays list of moves. Columns: kind, x, y, z (NaN = layer Z), feature, speed (mm/s), width (mm), flag (travel: retract). */
export class OpList {
  constructor() {
    this.n = 0;
    this.cap = INITIAL_CAPACITY;
    this.kind = new Uint8Array(this.cap);
    this.x = new Float64Array(this.cap); this.y = new Float64Array(this.cap); this.z = new Float64Array(this.cap);
    this.feature = new Uint8Array(this.cap);
    this.speed = new Float64Array(this.cap); this.width = new Float64Array(this.cap);
    this.flag = new Uint8Array(this.cap);
  }

  /** Command. Appends one move, growing the columns when full. */
  push(kind, x, y, z, feature, speed, width, flag) {
    if (this.n === this.cap) this.grow();
    const i = this.n++;
    this.kind[i] = kind; this.x[i] = x; this.y[i] = y; this.z[i] = z;
    this.feature[i] = feature; this.speed[i] = speed; this.width[i] = width; this.flag[i] = flag;
  }

  /** Command. Doubles the capacity of every column. */
  grow() {
    this.cap *= 2;
    for (const col of ["kind", "x", "y", "z", "feature", "speed", "width", "flag"]) {
      const bigger = new this[col].constructor(this.cap);
      bigger.set(this[col]);
      this[col] = bigger;
    }
  }
}

/** Builds the per-layer move lists while tracking the nozzle position across layers. */
export class OpsBuilder {
  /** @param {object} s flat settings */
  constructor(s) {
    this.s = s;
    this.x = NaN; this.y = NaN;
    this.ops = null;
    this.layerStart = false;
  }

  /**
   * Command. Starts a new layer; the first travel of it retracts (the Z move happens there).
   * @param {object} layer {index, z, height, zStart, continuous, kind} - copied onto the finished layer
   */
  startLayer(layer) {
    this.layer = layer;
    this.ops = new OpList();
    this.layerStart = true;
  }

  /** Command. Ends the layer and returns it: the layer info plus `ops`. */
  finishLayer() {
    const done = {...this.layer, ops: this.ops};
    this.ops = null;
    return done;
  }

  /**
   * Command. Moves the nozzle without extruding. Retracts when the travel is long enough and does not stay inside `region`.
   * @param {number} x mm
   * @param {number} y mm
   * @param {Float64Array[]|null} region boundary loops of the area the travel may hide in (no retraction inside), or null
   */
  travel(x, y, region = null) {
    const first = Number.isNaN(this.x);
    const dist = first ? Infinity : Math.hypot(x - this.x, y - this.y);
    if (!first && dist < MIN_MOVE_MM) return;
    let retract = false;
    if (!first && this.s.retractEnabled) {
      retract = this.layerStart || (dist >= this.s.retractMinTravel && !(region && travelInside(region, this.x, this.y, x, y)));
    }
    this.layerStart = false;
    this.ops.push(OP_TRAVEL, x, y, NaN, 0, this.s.speedTravel, 0, retract ? 1 : 0);
    this.x = x; this.y = y;
  }

  /**
   * Command. Extrudes from the current position to (x, y).
   * @param {number} z nozzle Z (NaN = the layer's Z, a number makes it a spiral move)
   */
  extrude(x, y, z, feature, speed, width) {
    if (!Number.isNaN(this.x) && Math.hypot(x - this.x, y - this.y) < MIN_MOVE_MM && Number.isNaN(z)) return;
    this.layerStart = false;
    this.ops.push(OP_EXTRUDE, x, y, z, feature, speed, width, 0);
    this.x = x; this.y = y;
  }

  /**
   * Command. Prints a polyline: travel to its first point, then extrude along it.
   * @param {Float64Array} xy interleaved xy (mm)
   * @param {boolean} closed also extrude back to the first point
   * @param {Float64Array[]|null} region travel hiding region (see travel)
   */
  polyline(xy, closed, feature, speed, width, region = null) {
    this.travel(xy[0], xy[1], region);
    for (let i = 2; i < xy.length; i += 2) this.extrude(xy[i], xy[i + 1], NaN, feature, speed, width);
    if (closed) this.extrude(xy[0], xy[1], NaN, feature, speed, width);
  }
}
