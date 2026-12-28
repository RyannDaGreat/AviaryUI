/**
 * G-code parser. One pass over the text with char codes (no regex, no split) and typed-array output; the preview renders from the
 * result and the app also opens foreign G-code (Cura, PrusaSlicer, OrcaSlicer, Simplify3D layer comments).
 *
 * In files with layer comments (;LAYER:n, ;LAYER_CHANGE) the start G-code (before the first one) and the end G-code (after ;END_GCODE / ;End of Gcode)
 * produce no segments and no bounds/filament/length statistics, but their time counts in `stats.timeS` and their E/position effects carry on.
 * Files without layer comments fall back to the old behaviour: every move is a segment, layers come from Z steps.
 *
 * Positioning semantics (Marlin 1.x): G91 makes X/Y/Z AND E relative; M82/M83 switch E alone. G92 shifts the coordinate system without moving.
 * Moves: extrusion (E>0 beyond what a previous retraction took back, XYZ length>0) -> a segment with a width; XYZ move without extrusion
 * -> a travel segment (feature 0); E-only move (retract / unretract / prime) -> no segment, only time and retraction accounting.
 *
 * Time model: per move `length / feedrate + MOVE_OVERHEAD_S` (a constant standing in for acceleration), E-only moves `|E| / feedrate + overhead`,
 * G4 dwell as given. Heating waits (M109/M190) are not timed (unknown).
 */
import {FEATURES, FEATURE_BY_NAME} from "../engine/settings.js";
import {filamentArea, filamentStats, DEFAULT_DENSITY, DEFAULT_COST_PER_KG, DEFAULT_FILAMENT_DIAMETER} from "./stats.js";

/** Seconds added to every move for acceleration/deceleration (a constant keeps the model simple; real firmware depends on its accel limits). */
export const MOVE_OVERHEAD_S = 0.005;
/** Feedrate in mm/min assumed until the first F word (Marlin's default travel feed is of this order). */
const DEFAULT_FEED_MM_MIN = 3000;
/** Layer thickness in mm when neither ;HEIGHT: nor a Z difference gives a usable one. */
const FALLBACK_LAYER_HEIGHT = 0.2;
/** Feature given to extrusion before the first ;TYPE: comment (the start G-code prime line). */
const PRE_TYPE_FEATURE = FEATURE_BY_NAME["SKIRT"];
/** Feature given to a ;TYPE: name we do not know (also reported in `warnings`). */
const UNKNOWN_TYPE_FEATURE = FEATURE_BY_NAME["FILL"];
/** Without layer comments a new layer starts when an extrusion rises this much (mm) above the current layer Z. */
const Z_LAYER_STEP_EPS = 0.005;
/** Longest arc chord in mm when approximating G2/G3. */
const ARC_MAX_CHORD_MM = 1;
/** Largest arc angle per chord in radians (6 degrees): keeps small circles round. */
const ARC_MAX_ANGLE_RAD = Math.PI / 30;
/** Arc sweeps this close to zero mean a full circle (start == end point). */
const ARC_FULL_CIRCLE_EPS = 1e-6;
/** Smallest retraction in mm that counts as "still retracted" when an extrusion starts. */
const RETRACT_EPS_MM = 1e-3;
/** `layer` is a Uint16Array: more layers cannot be represented. */
const MAX_LAYERS = 65535;
const INITIAL_CAPACITY = 1 << 16;
const FAN_FULL = 255; // M106 without S means full speed

/** Prusa/Cura/Orca ;TYPE: names (lower case) -> feature id. */
const TYPE_ALIASES = new Map([
  ...FEATURES.map(f => [f.name.toLowerCase(), f.id]),
  ["external perimeter", 1], ["outer wall", 1], ["overhang perimeter", 1], ["overhang wall", 1],
  ["perimeter", 2], ["inner wall", 2],
  ["solid infill", 3], ["top solid infill", 3], ["internal solid infill", 3], ["top surface", 3], ["bottom surface", 3],
  ["internal infill", 4], ["sparse infill", 4], ["gap fill", 4], ["gap infill", 4], ["custom", 4], ["prime-tower", 4], ["wipe tower", 4],
  ["support material", 5], ["support", 5],
  ["support material interface", 6], ["support interface", 6],
  ["skirt/brim", 7], ["skirt", 7], ["brim", 7],
  ["bridge infill", 8], ["internal bridge", 8], ["bridge", 8],
]);

// ---- number reading (module state `numEnd` returns the index after the number without allocating) ----
let numEnd = 0;

/**
 * Pure function (except for the module variable numEnd, which receives the end index). Reads a decimal number at index i:
 * optional sign, digits, optional fraction. No exponent (G-code never uses it).
 * @param {string} text
 * @param {number} i start index
 * @returns {number} the value, or NaN if no digit was found
 * @example readNumber("-12.5 ", 0) // -12.5 (numEnd = 5)
 */
function readNumber(text, i) {
  let c = text.charCodeAt(i);
  let sign = 1;
  if (c === 45) { sign = -1; c = text.charCodeAt(++i); }
  else if (c === 43) c = text.charCodeAt(++i);
  let v = 0, digits = 0, scale = 1;
  while (c >= 48 && c <= 57) { v = v * 10 + (c - 48); digits++; c = text.charCodeAt(++i); }
  if (c === 46) {
    c = text.charCodeAt(++i);
    while (c >= 48 && c <= 57) { v = v * 10 + (c - 48); scale *= 10; digits++; c = text.charCodeAt(++i); }
  }
  numEnd = i;
  return digits === 0 ? NaN : sign * v / scale;
}

/**
 * Pure function. Maps a ;TYPE: name of Penguin Slicer, Cura, PrusaSlicer or OrcaSlicer to a FEATURES id; undefined if unknown.
 * @param {string} name
 * @returns {number|undefined}
 * @example featureIdOfTypeName("External perimeter") // 1
 * @example featureIdOfTypeName("SUPPORT-INTERFACE") // 6
 * @example featureIdOfTypeName("nonsense") // undefined
 */
export function featureIdOfTypeName(name) {
  return TYPE_ALIASES.get(name.trim().toLowerCase());
}

/**
 * Pure function. Seconds in PrusaSlicer's "1d 2h 3m 4s" duration text.
 * @param {string} text
 * @returns {number}
 * @example parseDurationText("1h 3m 20s") // 3800
 */
export function parseDurationText(text) {
  let total = 0;
  for (const m of text.matchAll(/(\d+)\s*([dhms])/g)) total += Number(m[1]) * {d: 86400, h: 3600, m: 60, s: 1}[m[2]];
  return total;
}

/** Growable typed arrays holding the segments. */
class SegmentStore {
  constructor() {
    this.n = 0;
    this.capacity = INITIAL_CAPACITY;
    this.allocate(this.capacity);
  }

  /** Command. Allocates fresh arrays of the given capacity (used once at the start). */
  allocate(capacity) {
    this.pos = new Float32Array(capacity * 6);
    this.feature = new Uint8Array(capacity);
    this.speed = new Float32Array(capacity);
    this.width = new Float32Array(capacity);
    this.height = new Float32Array(capacity);
    this.layer = new Uint16Array(capacity);
    this.tEnd = new Float32Array(capacity);
    this.eEnd = new Float32Array(capacity);
    this.line = new Uint32Array(capacity);
  }

  /** Command. Doubles the capacity, keeping the content. */
  grow() {
    const old = [this.pos, this.feature, this.speed, this.width, this.height, this.layer, this.tEnd, this.eEnd, this.line];
    this.capacity *= 2;
    this.allocate(this.capacity);
    const fresh = [this.pos, this.feature, this.speed, this.width, this.height, this.layer, this.tEnd, this.eEnd, this.line];
    fresh.forEach((arr, k) => arr.set(old[k]));
  }

  /** Command. Appends one segment. */
  push(x0, y0, z0, x1, y1, z1, feature, speed, width, height, layer, tEnd, eEnd, line) {
    if (this.n === this.capacity) this.grow();
    const n = this.n++, p = n * 6;
    const pos = this.pos;
    pos[p] = x0; pos[p + 1] = y0; pos[p + 2] = z0; pos[p + 3] = x1; pos[p + 4] = y1; pos[p + 5] = z1;
    this.feature[n] = feature;
    this.speed[n] = speed;
    this.width[n] = width;
    this.height[n] = height;
    this.layer[n] = layer;
    this.tEnd[n] = tEnd;
    this.eEnd[n] = eEnd;
    this.line[n] = line;
  }
}

/** Parser state machine. Use through parseGcode. */
class GcodeParser {
  constructor(options) {
    this.options = options;
    this.store = new SegmentStore();
    // machine state (logical coordinates as written in the file; real = logical + offset)
    this.x = 0; this.y = 0; this.z = 0; this.e = 0;
    this.ox = 0; this.oy = 0; this.oz = 0;
    this.relXYZ = false; // G91
    this.relE = false; // M83
    this.feed = DEFAULT_FEED_MM_MIN;
    this.debt = 0; // filament currently retracted, mm
    this.t = 0; // seconds
    this.eTotal = 0; // net filament extruded, mm
    // material
    this.diameter = options.filamentDiameter ?? DEFAULT_FILAMENT_DIAMETER;
    this.diameterFromOption = options.filamentDiameter !== undefined;
    this.lateDiameter = null;
    // layers
    this.markerMode = false; // true once the file has layer comments
    this.ended = false; // true after the end G-code marker: moves still run (time, E state) but are not segments
    this.endT = null; // time at the end marker
    this.curLayer = 0;
    this.layerStart = [0];
    this.layerStartT = [0];
    this.layerLines = [0]; // line index of each layer's marker line
    this.lineNo = 0; // 0-based index of the line being processed
    this.endLine = null; // line of the end G-code marker
    this.layerZ = [NaN];
    this.zBefore = 0; // Z of the layer before the current one
    this.explicitHeight = NaN;
    this.derivedHeight = NaN;
    this.feature = PRE_TYPE_FEATURE;
    // outputs
    this.temps = [];
    this.fan = [];
    this.header = {layerCount: null, timeS: null, filamentUsedMm: null, bounds: null};
    this.meta = {flavor: null, filamentDiameter: null, nozzleDiameter: null, density: null, costPerKg: null};
    this.bounds = {minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity};
    this.retractions = 0;
    this.travelMm = 0;
    this.extrudeMm = 0;
    this.diag = {extrudeWhileRetracted: 0, retractTotal: 0, unretractTotal: 0, preLayerFilamentMm: 0};
    this.eRelAtLayer0 = null;
    this.preLayerSegments = 0; // segments before the first layer comment (start G-code prime line, homing travel)
    this.eRelAtFirstExtrusion = null;
    this.warned = new Set();
    this.warnings = [];
    // per-line parameters (NaN = not given)
    this.pX = this.pY = this.pZ = this.pE = this.pF = this.pI = this.pJ = this.pR = this.pS = this.pP = NaN;
  }

  /** Command. Records a warning once per distinct message. */
  warn(message) {
    if (this.warned.has(message)) return;
    this.warned.add(message);
    this.warnings.push(message);
  }

  /** Query. True if E is relative right now (M83, or G91 as in Marlin 1.x). */
  get eRelative() { return this.relE || this.relXYZ; }

  // ---- text loop ----

  /** Command. Parses the whole text. */
  run(text) {
    const length = text.length;
    let i = 0;
    while (i < length) {
      let c = text.charCodeAt(i);
      while (c === 32 || c === 9) c = text.charCodeAt(++i);
      if (c === 59) { // ';' comment line
        let end = text.indexOf("\n", i);
        if (end < 0) end = length;
        this.comment(text, i + 1, end);
        i = end + 1;
        this.lineNo++;
      } else if (c === 10) {
        i++;
        this.lineNo++;
      } else if (c === 13) {
        i++;
      } else {
        i = this.command(text, i, length);
        this.lineNo++;
      }
    }
  }

  /**
   * Command. Parses one command line starting at index i (first non-blank char), executes it, returns the index after the line.
   * @returns {number} index of the next line
   */
  command(text, i, length) {
    let c = text.charCodeAt(i);
    if (c === 78 || c === 110) { // N<line number> prefix
      c = text.charCodeAt(++i);
      while (c >= 48 && c <= 57) c = text.charCodeAt(++i);
      while (c === 32 || c === 9) c = text.charCodeAt(++i);
    }
    const letter = c & 0xDF;
    let cmd = NaN;
    if (letter === 71 || letter === 77) { // G or M
      cmd = readNumber(text, i + 1);
      i = numEnd;
    }
    this.pX = this.pY = this.pZ = this.pE = this.pF = this.pI = this.pJ = this.pR = this.pS = this.pP = NaN;
    for (;;) {
      c = text.charCodeAt(i);
      while (c === 32 || c === 9) c = text.charCodeAt(++i);
      if (c === 59 || c === 10 || c === 13 || i >= length) break; // ';' comment, newline, end
      const word = c & 0xDF;
      let value = readNumber(text, i + 1);
      i = numEnd;
      if (value !== value) value = 0; // valueless word such as the X in "G28 X"
      switch (word) {
        case 88: this.pX = value; break;
        case 89: this.pY = value; break;
        case 90: this.pZ = value; break;
        case 69: this.pE = value; break;
        case 70: this.pF = value; break;
        case 73: this.pI = value; break;
        case 74: this.pJ = value; break;
        case 82: this.pR = value; break;
        case 83: this.pS = value; break;
        case 80: this.pP = value; break;
        default: break; // other words (T, checksum *, N ...) do not matter for geometry
      }
    }
    if (cmd === cmd) {
      if (letter === 71) this.g(cmd);
      else this.m(cmd);
    }
    const end = text.indexOf("\n", i);
    return end < 0 ? length : end + 1;
  }

  // ---- G and M commands ----

  /** Command. Executes G<cmd> with the parameters of the current line. */
  g(cmd) {
    switch (cmd) {
      case 0: case 1: this.linear(); break;
      case 2: this.arc(true); break;
      case 3: this.arc(false); break;
      case 4: this.t += this.pP === this.pP ? this.pP / 1000 : (this.pS === this.pS ? this.pS : 0); break;
      case 5: this.warn("G5 (Bezier moves) are not supported and were ignored"); break;
      case 10: case 11: this.retractions += cmd === 10 ? 1 : 0; this.t += MOVE_OVERHEAD_S; break;
      case 18: case 19: this.warn("Arc planes other than XY (G18/G19) are not supported"); break;
      case 20: this.warn("G20 (inches) is not supported: coordinates are read as millimetres"); break;
      case 28: this.home(); break;
      case 90: this.relXYZ = false; break;
      case 91: this.relXYZ = true; break;
      case 92: this.setPosition(); break;
      default: break;
    }
  }

  /** Command. Executes M<cmd> with the parameters of the current line. */
  m(cmd) {
    switch (cmd) {
      case 82: this.relE = false; break;
      case 83: this.relE = true; break;
      case 104: case 109: if (this.pS === this.pS) this.temps.push({nozzle: this.pS, seg: this.store.n}); else if (this.pR === this.pR) this.temps.push({nozzle: this.pR, seg: this.store.n}); break;
      case 140: case 190: if (this.pS === this.pS) this.temps.push({bed: this.pS, seg: this.store.n}); else if (this.pR === this.pR) this.temps.push({bed: this.pR, seg: this.store.n}); break;
      case 106: this.fan.push({value: this.pS === this.pS ? this.pS : FAN_FULL, seg: this.store.n}); break; // raw S, not clamped: verifyGcode wants to see out-of-range values
      case 107: this.fan.push({value: 0, seg: this.store.n}); break;
      default: break;
    }
  }

  /** Command. G28: axes named (or all) go to 0 and lose their G92 offset. */
  home() {
    const all = this.pX !== this.pX && this.pY !== this.pY && this.pZ !== this.pZ;
    if (all || this.pX === this.pX) { this.x = 0; this.ox = 0; }
    if (all || this.pY === this.pY) { this.y = 0; this.oy = 0; }
    if (all || this.pZ === this.pZ) { this.z = 0; this.oz = 0; }
  }

  /** Command. G92: the named axes take the given values as current position (no movement). Without words, everything becomes 0. */
  setPosition() {
    const none = this.pX !== this.pX && this.pY !== this.pY && this.pZ !== this.pZ && this.pE !== this.pE;
    if (none || this.pX === this.pX) { const v = none ? 0 : this.pX; this.ox += this.x - v; this.x = v; }
    if (none || this.pY === this.pY) { const v = none ? 0 : this.pY; this.oy += this.y - v; this.y = v; }
    if (none || this.pZ === this.pZ) { const v = none ? 0 : this.pZ; this.oz += this.z - v; this.z = v; }
    if (none || this.pE === this.pE) { this.e = none ? 0 : this.pE; this.debt = 0; }
  }

  /** Command. Applies a feedrate word if present (F0 or negative is ignored). */
  applyFeed() {
    if (this.pF > 0) this.feed = this.pF;
  }

  /**
   * Command. Filament delta of the current line (mm) and updates the logical E position.
   * @returns {number} E delta in mm (0 when the line has no E word)
   */
  takeEDelta() {
    if (this.pE !== this.pE) return 0;
    let de;
    if (this.eRelative) de = this.pE;
    else de = this.pE - this.e;
    this.e = this.eRelative ? this.e + this.pE : this.pE;
    return de;
  }

  /** Command. G0/G1. */
  linear() {
    this.applyFeed();
    const nx = this.pX === this.pX ? (this.relXYZ ? this.x + this.pX : this.pX) : this.x;
    const ny = this.pY === this.pY ? (this.relXYZ ? this.y + this.pY : this.pY) : this.y;
    const nz = this.pZ === this.pZ ? (this.relXYZ ? this.z + this.pZ : this.pZ) : this.z;
    this.moveTo(nx, ny, nz, this.takeEDelta());
  }

  /**
   * Command. G2 (clockwise) / G3: an arc in the XY plane approximated by chords, with I J (centre offset) or R (radius). A full circle has
   * the end point equal to the start. Z is interpolated linearly (helix); E is spread evenly over the chords.
   */
  arc(clockwise) {
    this.applyFeed();
    const nx = this.pX === this.pX ? (this.relXYZ ? this.x + this.pX : this.pX) : this.x;
    const ny = this.pY === this.pY ? (this.relXYZ ? this.y + this.pY : this.pY) : this.y;
    const nz = this.pZ === this.pZ ? (this.relXYZ ? this.z + this.pZ : this.pZ) : this.z;
    const de = this.takeEDelta();
    const dx = nx - this.x, dy = ny - this.y;
    let ci, cj; // centre offset from the start point
    if (this.pI === this.pI || this.pJ === this.pJ) {
      ci = this.pI === this.pI ? this.pI : 0;
      cj = this.pJ === this.pJ ? this.pJ : 0;
    } else if (this.pR === this.pR && (dx !== 0 || dy !== 0)) {
      let radius = this.pR;
      const chord = Math.hypot(dx, dy);
      let h = -Math.sqrt(Math.max(0, 4 * radius * radius - chord * chord)) / chord; // Marlin's formulation
      if (!clockwise) h = -h;
      if (radius < 0) h = -h;
      ci = (dx - dy * h) / 2;
      cj = (dy + dx * h) / 2;
    } else {
      this.warn("G2/G3 without I/J/R: drawn as a straight line");
      this.moveTo(nx, ny, nz, de);
      return;
    }
    const cx = this.x + ci, cy = this.y + cj;
    const radius = Math.hypot(ci, cj);
    const a0 = Math.atan2(-cj, -ci);
    let sweep = Math.atan2(ny - cy, nx - cx) - a0;
    if (clockwise) { if (sweep > -ARC_FULL_CIRCLE_EPS) sweep -= 2 * Math.PI; }
    else if (sweep < ARC_FULL_CIRCLE_EPS) sweep += 2 * Math.PI;
    const chords = Math.max(1, Math.ceil(radius * Math.abs(sweep) / ARC_MAX_CHORD_MM), Math.ceil(Math.abs(sweep) / ARC_MAX_ANGLE_RAD));
    const z0 = this.z;
    for (let k = 1; k <= chords; k++) {
      const last = k === chords;
      const a = a0 + sweep * k / chords;
      this.moveTo(last ? nx : cx + radius * Math.cos(a), last ? ny : cy + radius * Math.sin(a), z0 + (nz - z0) * k / chords, de / chords);
    }
  }

  // ---- the core: one straight move ----

  /**
   * Command. Moves to the logical target, accounts time/retraction/filament and appends a segment if the tool travelled.
   * @param {number} nx target X (logical)
   * @param {number} ny target Y (logical)
   * @param {number} nz target Z (logical)
   * @param {number} de filament delta mm (negative = retract)
   */
  moveTo(nx, ny, nz, de) {
    const dx = nx - this.x, dy = ny - this.y, dz = nz - this.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const speed = this.feed / 60;
    let eff = 0; // net new filament in this move after taking back a retraction
    if (de < 0) {
      this.debt -= de;
      if (!this.ended) this.retractions++;
      this.diag.retractTotal -= de;
    } else if (de > 0) {
      const recovered = Math.min(this.debt, de);
      if (len > 0 && this.debt > RETRACT_EPS_MM) this.diag.extrudeWhileRetracted++;
      this.debt -= recovered;
      this.diag.unretractTotal += recovered;
      eff = de - recovered;
    }
    if (len > 0) this.t += len / speed + MOVE_OVERHEAD_S;
    else if (de !== 0) this.t += Math.abs(de) / speed + MOVE_OVERHEAD_S;
    if (len > 0 && !this.ended) {
      const x0 = this.x + this.ox, y0 = this.y + this.oy, z0 = this.z + this.oz;
      const x1 = nx + this.ox, y1 = ny + this.oy, z1 = nz + this.oz;
      if (eff > 0) this.extrudeSegment(x0, y0, z0, x1, y1, z1, len, eff, speed);
      else {
        this.travelMm += len;
        this.store.push(x0, y0, z0, x1, y1, z1, 0, speed, 0, 0, this.curLayer, this.t, this.eTotal, this.lineNo);
      }
    }
    this.x = nx; this.y = ny; this.z = nz;
  }

  /** Command. Appends an extruding segment (real coordinates), handling layer detection, height, width and bounds. */
  extrudeSegment(x0, y0, z0, x1, y1, z1, len, eff, speed) {
    if (this.eRelAtFirstExtrusion === null) this.eRelAtFirstExtrusion = this.eRelative;
    if (!this.markerMode) this.layerFromZ(z1);
    if (this.layerZ[this.curLayer] !== this.layerZ[this.curLayer]) this.layerZ[this.curLayer] = z1; // first extrusion fixes the layer Z
    const height = this.currentHeight();
    this.eTotal += eff;
    this.extrudeMm += len;
    const b = this.bounds;
    b.minX = Math.min(b.minX, x0, x1); b.maxX = Math.max(b.maxX, x0, x1);
    b.minY = Math.min(b.minY, y0, y1); b.maxY = Math.max(b.maxY, y0, y1);
    b.minZ = Math.min(b.minZ, z0, z1); b.maxZ = Math.max(b.maxZ, z0, z1);
    const width = eff * filamentArea(this.diameter) / len / height;
    this.store.push(x0, y0, z0, x1, y1, z1, this.feature, speed, width, height, this.curLayer, this.t, this.eTotal, this.lineNo);
  }

  /** Command. Marker-less files: starts a new layer when an extrusion rises above the current layer Z. */
  layerFromZ(z) {
    const known = this.layerZ[this.curLayer];
    if (known === known && z > known + Z_LAYER_STEP_EPS) this.newLayer();
  }

  /** Command. Layer thickness of the current layer: ;HEIGHT: if given, else Z minus the previous layer's Z. */
  currentHeight() {
    if (this.explicitHeight === this.explicitHeight) return this.explicitHeight;
    if (this.derivedHeight !== this.derivedHeight) {
      const h = this.layerZ[this.curLayer] - this.zBefore;
      this.derivedHeight = h > Z_LAYER_STEP_EPS ? h : FALLBACK_LAYER_HEIGHT;
    }
    return this.derivedHeight;
  }

  // ---- layers and comments ----

  /** Command. Opens a new layer at the current segment count and time. */
  newLayer() {
    if (this.curLayer + 1 >= MAX_LAYERS) throw new Error(`G-code has more than ${MAX_LAYERS} layers`);
    const z = this.layerZ[this.curLayer];
    if (z === z) this.zBefore = z;
    this.curLayer++;
    this.layerStart.push(this.store.n);
    this.layerStartT.push(this.t);
    this.layerLines.push(this.lineNo);
    this.layerZ.push(NaN);
    this.explicitHeight = NaN;
    this.derivedHeight = NaN;
  }

  /**
   * Command. A layer comment (;LAYER:n / ;LAYER_CHANGE) was read. The first one names the implicit first layer instead of opening one, and
   * discards everything the start G-code produced (prime line, homing travel): those moves are not part of the print, so they leave no
   * segments and no bounds/filament/length statistics. Time, position, E mode and retraction state carry on.
   */
  layerMarker() {
    if (!this.markerMode) {
      this.markerMode = true;
      this.eRelAtLayer0 = this.eRelative;
      this.preLayerSegments = this.store.n;
      this.diag.preLayerFilamentMm = this.eTotal;
      this.discardStartCode();
    } else this.newLayer();
  }

  /** Command. Forgets segments and print statistics collected so far (see layerMarker); keeps machine state and elapsed time. */
  discardStartCode() {
    this.store.n = 0;
    this.eTotal = 0;
    this.extrudeMm = 0;
    this.travelMm = 0;
    this.retractions = 0;
    this.bounds = {minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity};
    this.curLayer = 0;
    this.layerStart = [0];
    this.layerStartT = [this.t];
    this.layerLines = [this.lineNo];
    this.layerZ = [NaN];
    this.zBefore = 0;
    this.explicitHeight = NaN;
    this.derivedHeight = NaN;
    for (const event of [...this.temps, ...this.fan]) event.seg = 0;
  }

  /** Command. The end G-code starts: later moves still cost time and move the tool but are no longer print segments. Only in files with layer comments. */
  beginEndCode() {
    if (!this.markerMode || this.ended) return;
    this.ended = true;
    this.endT = this.t;
    this.endLine = this.lineNo;
  }

  /** Command. Handles a comment; `s` is the index after the ';' and `end` the end of the line. Only known keys cost anything. */
  comment(text, s, end) {
    if (text.charCodeAt(s) === 32) s++;
    const c = text.charCodeAt(s);
    switch (c) {
      case 84: // T
        if (text.startsWith("TYPE:", s)) this.setType(text.slice(s + 5, end));
        else if (text.startsWith("TIME:", s)) this.header.timeS = readNumber(text, s + 5);
        break;
      case 76: // L
        if (text.startsWith("LAYER:", s) || text.startsWith("LAYER_CHANGE", s)) this.layerMarker();
        else if (text.startsWith("LAYER_COUNT:", s)) this.header.layerCount = readNumber(text, s + 12);
        break;
      case 90: // Z
        if (text.startsWith("Z:", s)) this.setLayerZ(readNumber(text, s + 2));
        break;
      case 72: // H
        if (text.startsWith("HEIGHT:", s)) this.explicitHeight = readNumber(text, s + 7);
        break;
      case 69: // E  (";END_GCODE" of Penguin Slicer, ";End of Gcode" of Cura)
        if (text.startsWith("END_GCODE", s) || /^end (of )?g-?code/i.test(text.slice(s, s + 14))) this.beginEndCode();
        break;
      case 70: // F
        if (text.startsWith("Filament-specific end gcode", s)) this.beginEndCode();
        else if (text.startsWith("FLAVOR:", s)) this.meta.flavor = text.slice(s + 7, end).trim().toLowerCase();
        else if (text.startsWith("FILAMENT_DIAMETER:", s)) this.setDiameter(readNumber(text, s + 18));
        else if (text.startsWith("FILAMENT_USED_MM:", s)) this.header.filamentUsedMm = readNumber(text, s + 17);
        break;
      case 78: // N
        if (text.startsWith("NOZZLE_DIAMETER:", s)) this.meta.nozzleDiameter = readNumber(text, s + 16);
        break;
      case 68: // D
        if (text.startsWith("DENSITY:", s)) this.meta.density = readNumber(text, s + 8);
        break;
      case 67: // C
        if (text.startsWith("COST_PER_KG:", s)) this.meta.costPerKg = readNumber(text, s + 12);
        break;
      case 66: // B
        if (text.startsWith("BOUNDS:", s)) this.header.bounds = text.slice(s + 7, end).trim().split(",").map(Number);
        break;
      case 108: // l  (Simplify3D "; layer 3, Z = 0.8")
        if (text.startsWith("layer ", s) && /\d/.test(text[s + 6])) {
          this.layerMarker();
          const zAt = text.indexOf("Z =", s);
          if (zAt >= 0 && zAt < end) this.setLayerZ(readNumber(text, zAt + 3 + (text[zAt + 3] === " " ? 1 : 0)));
        }
        break;
      case 102: // f  (Prusa config block at the end of the file)
        if (text.startsWith("filament_diameter =", s)) this.setDiameter(readNumber(text, s + 20));
        else if (text.startsWith("filament_density =", s)) this.meta.density = readNumber(text, s + 19);
        else if (text.startsWith("filament_cost =", s)) this.meta.costPerKg = readNumber(text, s + 16);
        break;
      case 110: // n
        if (text.startsWith("nozzle_diameter =", s)) this.meta.nozzleDiameter = readNumber(text, s + 18);
        break;
      case 101: // e
        if (text.startsWith("estimated printing time (normal mode) =", s)) this.header.timeS = parseDurationText(text.slice(s + 39, end));
        break;
      default: break;
    }
  }

  /** Command. ;TYPE: comment. */
  setType(name) {
    const id = featureIdOfTypeName(name);
    if (id === undefined) {
      this.warn(`Unknown ;TYPE: "${name.trim()}" drawn as infill`);
      this.feature = UNKNOWN_TYPE_FEATURE;
    } else this.feature = id;
  }

  /** Command. ;Z: comment for the current layer. */
  setLayerZ(z) {
    if (z === z) this.layerZ[this.curLayer] = z;
  }

  /** Command. A filament diameter comment: it applies at once if no extrusion happened yet, otherwise at the end (widths are rescaled). */
  setDiameter(d) {
    if (!(d > 0)) return;
    this.meta.filamentDiameter = d;
    if (this.diameterFromOption) return;
    if (this.eTotal === 0) this.diameter = d;
    else this.lateDiameter = d;
  }

  // ---- result ----

  /** Query. Builds the result object from the collected state. */
  finish() {
    const store = this.store, n = store.n;
    const layerCount = n === 0 ? 0 : this.layerStart.length;
    const layerFirstSeg = Uint32Array.from([...this.layerStart.slice(0, layerCount), n]);
    const layerZ = fillMissingZ(this.layerZ.slice(0, layerCount));
    const layerLine = Uint32Array.from([...this.layerLines.slice(0, layerCount), this.endLine ?? this.lineNo]);
    const layerTime = Float32Array.from({length: layerCount}, (_, l) => (l + 1 < layerCount ? this.layerStartT[l + 1] : this.endT ?? this.t) - this.layerStartT[l]);
    const width = store.width.slice(0, n);
    if (this.lateDiameter !== null && this.lateDiameter !== this.diameter) {
      const ratio = (this.lateDiameter / this.diameter) ** 2;
      for (let i = 0; i < n; i++) width[i] *= ratio;
      this.diameter = this.lateDiameter;
    }
    const meta = {
      flavor: this.meta.flavor,
      filamentDiameter: this.diameter,
      nozzleDiameter: this.meta.nozzleDiameter,
      density: this.options.density ?? this.meta.density ?? DEFAULT_DENSITY,
      costPerKg: this.options.costPerKg ?? this.meta.costPerKg ?? DEFAULT_COST_PER_KG,
    };
    const b = this.bounds;
    const noExtrusion = b.minX === Infinity;
    return {
      n,
      pos: store.pos.slice(0, n * 6),
      feature: store.feature.slice(0, n),
      speed: store.speed.slice(0, n),
      width,
      height: store.height.slice(0, n),
      layer: store.layer.slice(0, n),
      tEnd: store.tEnd.slice(0, n),
      eEnd: store.eEnd.slice(0, n),
      line: store.line.slice(0, n),
      layerCount,
      layerFirstSeg,
      layerLine,
      layerZ,
      layerTime,
      stats: {
        timeS: this.t,
        ...filamentStats(this.eTotal, {filamentDiameter: this.diameter, density: meta.density, costPerKg: meta.costPerKg}),
        bounds: noExtrusion ? {minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0} : b,
        layerCount,
        retractions: this.retractions,
        travelMm: this.travelMm,
        extrudeMm: this.extrudeMm,
      },
      temps: this.temps,
      fan: this.fan,
      meta,
      header: this.header,
      diag: {...this.diag, relativeE: this.eRelAtLayer0 ?? this.eRelAtFirstExtrusion, preLayerSegments: this.preLayerSegments},
      warnings: this.warnings,
    };
  }
}

/**
 * Pure function. Replaces NaN layer Z values by the previous known one (or the next known one at the start, or 0).
 * @param {number[]} zs
 * @returns {Float32Array}
 * @example fillMissingZ([NaN, 0.2, NaN, 0.6]) // Float32Array [0.2, 0.2, 0.2, 0.6]
 */
export function fillMissingZ(zs) {
  const out = Float32Array.from(zs);
  let last = out.find(z => z === z) ?? 0;
  for (let i = 0; i < out.length; i++) {
    if (out[i] !== out[i]) out[i] = last;
    else last = out[i];
  }
  return out;
}

/**
 * Pure function. Parses G-code text into typed arrays (see the module comment for semantics).
 *
 * @param {string} text the whole G-code file
 * @param {{filamentDiameter?: number, density?: number, costPerKg?: number}} [options] override the values found in the header
 * @returns {{
 *   n: number,
 *   pos: Float32Array, feature: Uint8Array, speed: Float32Array, width: Float32Array, height: Float32Array,
 *   layer: Uint16Array, tEnd: Float32Array, eEnd: Float32Array, line: Uint32Array,
 *   layerCount: number, layerFirstSeg: Uint32Array, layerLine: Uint32Array, layerZ: Float32Array, layerTime: Float32Array,
 *   stats: object, temps: object[], fan: object[], meta: object, header: object, diag: object, warnings: string[]
 * }}
 *   pos is 6 floats per segment (x0 y0 z0 x1 y1 z1, raw G-code coordinates, mm); the other per-segment arrays have n entries;
 *   speed in mm/s; width/height mm; tEnd seconds; eEnd cumulative filament mm; line = 0-based index of the source line (text split by "\n") that
 *   produced the segment; layerLine[l] = line of layer l's comment, layerLine[layerCount] = line of ;END_GCODE (or the total line count). Segments of layer l are layerFirstSeg[l] .. layerFirstSeg[l+1].
 *   header holds what the file declares (layerCount, timeS, filamentUsedMm, bounds); diag holds retraction bookkeeping for verifyGcode.
 * @example
 * const g = parseGcode("G1 X10 Y0 F6000\nG1 X20 Y0 E0.5\n");
 * // g.n === 2, g.feature[0] === 0 (travel), g.feature[1] !== 0 (extrusion), g.speed[1] === 100
 */
export function parseGcode(text, options = {}) {
  const parser = new GcodeParser(options);
  parser.run(text);
  return parser.finish();
}
