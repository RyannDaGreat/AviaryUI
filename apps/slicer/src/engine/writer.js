/**
 * G-code writer: a state machine (position, Z, retraction, fan, feed rate, extruder) that turns per-layer move lists into text,
 * applies the minimum-layer-time slowdown first, and keeps the time and filament estimate.
 *
 * Extrusion volume per mm of path is `width * height` (a rectangular cross-section, like Cura), so a solid region printed with
 * line spacing = width gets exactly its volume: E = len * width * height / (pi/4 * filamentDiameter^2) * flow/100.
 * Time model: len / speed per move plus MOVE_OVERHEAD_S per move (acceleration), retraction and Z moves at their own speeds.
 */
import {FEATURES, FEATURE_BY_NAME} from "./settings.js";
import {OP_EXTRUDE} from "./ops.js";

/** Z moves (layer change, z-hop) run at this speed, mm/s. Typical safe speed for lead-screw printers. */
const Z_SPEED_MM_S = 10;
/** Seconds added per move for acceleration and look-ahead. */
const MOVE_OVERHEAD_S = 0.005;
const FAN_FULL = 255;
const SECONDS_PER_MIN = 60;
const PERCENT = 100;
/** Bisection steps when solving the slowdown factor: 2^-40 is far below feed-rate rounding (1 mm/min). */
const SLOWDOWN_ITERATIONS = 40;
const FLAVOR_NAMES = {marlin: "Marlin", reprap: "RepRap", klipper: "Klipper"};
const FEATURE_NAME = FEATURES.map(f => f.name);

/**
 * Pure function. Formats a number with at most `digits` decimals and no trailing zeros.
 * @example fmt(1.5000, 3) // "1.5"
 */
export const fmt = (v, digits = 3) => String(+v.toFixed(digits));

/**
 * Pure function. Replaces `{key}` placeholders by settings values; an unknown key is an error.
 * @param {string} text G-code template
 * @param {object} s settings
 * @param {string} where name for the error message
 * @example fillPlaceholders("G1 Y{bedY}", {bedY: 220}, "end") // "G1 Y220"
 */
export function fillPlaceholders(text, s, where) {
  return text.replace(/\{(\w+)\}/g, (_, key) => {
    if (!(key in s)) throw new Error("Unknown placeholder {" + key + "} in " + where + " G-code");
    return String(s[key]);
  });
}

/**
 * Pure function. Feed rate after layer-time slowdown: scaled by `factor` but never below min(speed, minSpeed).
 * @example slowedSpeed(60, 0.5, 10) // 30
 */
export const slowedSpeed = (speed, factor, minSpeed) => (factor >= 1 ? speed : Math.max(speed * factor, Math.min(speed, minSpeed)));

export class GcodeWriter {
  /** @param {object} s flat settings */
  constructor(s) {
    this.s = s;
    this.body = [];
    this.x = NaN; this.y = NaN; this.z = 0;
    this.e = 0;
    this.retracted = false;
    this.fan = -1;
    this.lastF = NaN;
    this.lastFeature = -1;
    this.timeS = 0;
    this.filamentMm = 0;
    this.layerTimes = [];
    this.box = {minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity};
    this.offX = s.originCenter ? s.bedX / 2 : 0;
    this.offY = s.originCenter ? s.bedY / 2 : 0;
    this.filamentArea = Math.PI / 4 * s.filamentDiameter ** 2;
    this.layerCount = 0;
  }

  /** Pure-ish query. Seconds the layer takes at a slowdown factor (travel and retraction unaffected). */
  layerSeconds(ops, factor) {
    const {s} = this;
    let t = 0, px = this.x, py = this.y;
    for (let i = 0; i < ops.n; i++) {
      const len = Number.isNaN(px) ? 0 : Math.hypot(ops.x[i] - px, ops.y[i] - py);
      const speed = ops.kind[i] === OP_EXTRUDE ? slowedSpeed(ops.speed[i], factor, s.minSpeed) : ops.speed[i];
      t += len / speed + MOVE_OVERHEAD_S;
      if (ops.flag[i]) t += 2 * s.retractDistance / s.retractSpeed;
      px = ops.x[i]; py = ops.y[i];
    }
    return t;
  }

  /**
   * Query. Slowdown factor (0..1) that makes a layer take minLayerTime, or 1 when it is slow enough.
   * @returns {{factor: number, short: boolean}} `short` = the layer is below the minimum time at full speed
   */
  slowdown(ops) {
    const min = this.s.minLayerTime;
    if (!(min > 0) || this.layerSeconds(ops, 1) >= min) return {factor: 1, short: false};
    if (this.layerSeconds(ops, 0) >= min) return {factor: 0, short: true};
    let lo = 0, hi = 1; // time(lo) < min <= time(hi)... searching the largest factor with time >= min
    for (let i = 0; i < SLOWDOWN_ITERATIONS; i++) {
      const mid = (lo + hi) / 2;
      if (this.layerSeconds(ops, mid) >= min) lo = mid; else hi = mid;
    }
    return {factor: lo, short: true};
  }

  /** Command. Appends one line of G-code. */
  line(text) { this.body.push(text); }

  /** Command. Emits a feed rate suffix only when it changed. */
  feed(mmPerS) {
    const f = Math.round(mmPerS * SECONDS_PER_MIN);
    if (f === this.lastF) return "";
    this.lastF = f;
    return " F" + f;
  }

  /** Command. Emits the fan command when the value changed (percent 0..100). */
  setFan(percent) {
    const value = Math.round(percent * FAN_FULL / PERCENT);
    if (value === this.fan) return;
    this.fan = value;
    this.line(value === 0 ? "M107" : "M106 S" + value);
  }

  /** Command. Moves Z (layer change) and accounts its time. */
  moveZ(z) {
    this.line("G0 Z" + fmt(z) + this.feed(Z_SPEED_MM_S));
    this.timeS += Math.abs(z - this.z) / Z_SPEED_MM_S;
    this.z = z;
  }

  /** Command. Emits a retraction (relative or absolute E). */
  retract() {
    const {s} = this;
    this.e -= s.retractDistance;
    this.line("G1 E" + fmt(s.relativeE ? -s.retractDistance : this.e, 5) + this.feed(s.retractSpeed));
    this.timeS += s.retractDistance / s.retractSpeed;
    this.retracted = true;
  }

  /** Command. Emits the unretract matching a retraction. */
  unretract() {
    const {s} = this;
    this.e += s.retractDistance;
    this.line("G1 E" + fmt(s.relativeE ? s.retractDistance : this.e, 5) + this.feed(s.retractSpeed));
    this.timeS += s.retractDistance / s.retractSpeed;
    this.retracted = false;
  }

  /**
   * Command. Writes one layer.
   * @param {object} layer {index, z, height, zStart, continuous, ops (OpList)}; `zStart` is the Z of the layer change move,
   *   `continuous` = a spiral layer that continues the previous one (no Z move, no travel)
   */
  addLayer(layer) {
    const {s} = this;
    const {ops} = layer;
    const {factor, short} = this.slowdown(ops);
    const timeBefore = this.timeS;
    this.layerCount++;
    this.line(";LAYER:" + layer.index);
    this.line(";Z:" + fmt(layer.z));
    this.line(";HEIGHT:" + fmt(layer.height));
    if (layer.index === 1) {
      if (s.tempNozzle !== s.tempNozzleFirst) this.line("M104 S" + s.tempNozzle);
      if (s.tempBed !== s.tempBedFirst) this.line("M140 S" + s.tempBed);
    }
    const layerFan = layer.index < s.fanOffLayers ? 0 : short ? s.fanMax : s.fanMin;
    const bridgeFan = layer.index < s.fanOffLayers ? 0 : s.fanMax;
    this.setFan(layerFan);
    this.lastFeature = -1;
    let pendingZ = layer.continuous || !ops.n ? null : layer.zStart;
    let hopped = false;
    for (let i = 0; i < ops.n; i++) {
      if (ops.kind[i] === OP_EXTRUDE) {
        if (pendingZ !== null) { this.moveZ(pendingZ); pendingZ = null; }
        if (this.retracted) this.unretract();
        this.extrude(layer, i, factor, layerFan, bridgeFan);
        continue;
      }
      const hop = ops.flag[i] && s.zHop > 0;
      if (ops.flag[i] && !this.retracted && s.retractEnabled && s.retractDistance > 0) this.retract();
      if (pendingZ !== null) { this.moveZ(pendingZ); pendingZ = null; }
      else if (hop) { this.line("G0 Z" + fmt(this.z + s.zHop) + this.feed(Z_SPEED_MM_S)); this.timeS += s.zHop / Z_SPEED_MM_S; hopped = true; }
      const len = Number.isNaN(this.x) ? 0 : Math.hypot(ops.x[i] - this.x, ops.y[i] - this.y);
      this.line("G0 X" + fmt(ops.x[i] - this.offX) + " Y" + fmt(ops.y[i] - this.offY) + this.feed(ops.speed[i]));
      this.timeS += len / ops.speed[i] + MOVE_OVERHEAD_S;
      this.x = ops.x[i]; this.y = ops.y[i];
      if (hopped) { this.line("G0 Z" + fmt(this.z) + this.feed(Z_SPEED_MM_S)); this.timeS += s.zHop / Z_SPEED_MM_S; hopped = false; }
    }
    this.layerTimes.push(this.timeS - timeBefore);
  }

  /** Command. Writes one extrusion move of a layer and updates position, extruder, bounds, time and filament use. */
  extrude(layer, i, factor, layerFan, bridgeFan) {
    const {s} = this;
    const {ops} = layer;
    if (Number.isNaN(this.x)) throw new Error("Extrusion before the first travel move in layer " + layer.index);
    const feature = ops.feature[i];
    if (feature !== this.lastFeature) { this.line(";TYPE:" + FEATURE_NAME[feature]); this.lastFeature = feature; }
    this.setFan(feature === FEATURE_BY_NAME.BRIDGE ? bridgeFan : layerFan);
    const len = Math.hypot(ops.x[i] - this.x, ops.y[i] - this.y);
    const speed = slowedSpeed(ops.speed[i], factor, s.minSpeed);
    const de = len * ops.width[i] * layer.height / this.filamentArea * s.flowPct / PERCENT;
    this.e += de;
    this.filamentMm += de;
    const zPart = Number.isNaN(ops.z[i]) ? "" : " Z" + fmt(ops.z[i]);
    const gx = ops.x[i] - this.offX, gy = ops.y[i] - this.offY;
    this.line("G1 X" + fmt(gx) + " Y" + fmt(gy) + zPart + " E" + fmt(s.relativeE ? de : this.e, 5) + this.feed(speed));
    this.timeS += len / speed + MOVE_OVERHEAD_S;
    this.x = ops.x[i]; this.y = ops.y[i];
    if (!Number.isNaN(ops.z[i])) this.z = ops.z[i];
    const box = this.box;
    box.minX = Math.min(box.minX, gx); box.maxX = Math.max(box.maxX, gx);
    box.minY = Math.min(box.minY, gy); box.maxY = Math.max(box.maxY, gy);
    box.maxZ = Math.max(box.maxZ, Number.isNaN(ops.z[i]) ? layer.z : ops.z[i]);
  }

  /**
   * Query. Assembles the final G-code text and the estimate.
   * @returns {{gcode: string, stats: {timeS: number, filamentMm: number, filamentG: number, cost: number}}}
   */
  finish() {
    const {s, box} = this;
    const volumeMm3 = this.filamentMm * this.filamentArea;
    const filamentG = volumeMm3 / 1000 * s.density;
    const stats = {timeS: this.timeS, filamentMm: this.filamentMm, filamentG, cost: filamentG / 1000 * s.costPerKg};
    const bounds = box.minX === Infinity ? "0,0,0,0,0" : [box.minX, box.minY, box.maxX, box.maxY, box.maxZ].map(v => fmt(v)).join(",");
    const head = [
      ";FLAVOR:" + FLAVOR_NAMES[s.flavor],
      ";Generated by Penguin Slicer",
      ";LAYER_COUNT:" + this.layerCount,
      ";FILAMENT_DIAMETER:" + s.filamentDiameter,
      ";NOZZLE_DIAMETER:" + s.nozzleDiameter,
      ";DENSITY:" + s.density,
      ";COST_PER_KG:" + s.costPerKg,
      ";BOUNDS:" + bounds,
      ";TIME:" + Math.round(stats.timeS),
      ";FILAMENT_USED_MM:" + fmt(stats.filamentMm, 1),
      "M140 S" + s.tempBedFirst,
      "M104 S" + s.tempNozzleFirst,
      "M190 S" + s.tempBedFirst,
      "M109 S" + s.tempNozzleFirst,
      ";START_GCODE",
      fillPlaceholders(s.startGcode, s, "start"),
      ";END_OF_START_GCODE",
      s.relativeE ? "M83" : "M82",
      "G92 E0",
      "G90",
    ];
    const tail = [";END_GCODE", fillPlaceholders(s.endGcode, s, "end")];
    return {gcode: head.concat(this.body, tail).join("\n") + "\n", stats};
  }
}
