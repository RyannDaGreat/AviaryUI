/**
 * Consistency checks of a generated G-code against the settings (and optionally the objects) that produced it.
 * Each check is independent so a corrupted file fails exactly the matching check. Pure JS, runs in Node and in a Worker.
 */
import {withDefaults} from "../engine/settings.js";
import {parseGcode} from "./parse.js";
import {filamentArea} from "./stats.js";

const START_MARKER = ";START_GCODE";
const START_END_MARKER = ";END_OF_START_GCODE";
const END_MARKER = ";END_GCODE";
/** Positions are written with 3 decimals, so Z comparisons allow a little more than the rounding. */
const Z_TOLERANCE_MM = 0.005;
/** Coordinates may sit exactly on the bed edge; rounding in the file is 1e-3. */
const BED_TOLERANCE_MM = 0.002;
/** Header numbers (bounds) are written rounded. */
const HEADER_TOLERANCE_MM = 0.01;
/** Extrusion totals: relative tolerance and absolute floor in mm of filament (rounding of E values per move). */
const EXTRUSION_REL_TOLERANCE = 0.01;
const EXTRUSION_ABS_TOLERANCE_MM = 1;
/** The engine's own time estimate and the parser's differ in acceleration modelling; only a gross mismatch is a bug. */
const TIME_RATIO_RANGE = [0.4, 2.5];
/** Layer count may differ by this from the height-derived expectation (rounding of the top layer); raft adds one more for the air gap. */
const LAYER_COUNT_SLACK = 1;
const FAN_SCALE = 255 / 100;
const FAN_ROUNDING_SLACK = 1;
/** Floor for the declared time in the ratio, so a zero header cannot divide by zero. */
const SECONDS_TOLERANCE = 1e-6;

/**
 * Pure function. Replaces {key} placeholders in a G-code template by settings values; unknown keys stay as written.
 * @param {string} template
 * @param {Record<string, any>} settings
 * @returns {string}
 * @example substitutePlaceholders("G1 Y{bedY}", {bedY: 220}) // "G1 Y220"
 * @example substitutePlaceholders("G1 {nope}", {}) // "G1 {nope}"
 */
export function substitutePlaceholders(template, settings) {
  return template.replace(/\{(\w+)\}/g, (whole, key) => (key in settings ? String(settings[key]) : whole));
}

/**
 * Pure function. Splits text into lines, drops CR, trailing blanks of each line and trailing empty lines.
 * @param {string} text
 * @returns {string[]}
 * @example normalizeLines("a \r\nb\n\n") // ["a", "b"]
 */
export function normalizeLines(text) {
  const lines = text.split("\n").map(l => l.replace(/\r$/, "").trimEnd());
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/**
 * Pure function. Lines between two marker lines (exclusive), or from a marker to the end when `endMarker` is null.
 * Returns null if the start marker is missing.
 * @param {string} text
 * @param {string} startMarker
 * @param {string|null} endMarker
 * @returns {string[]|null}
 * @example blockBetween(";A\nx\ny\n;B\nz", ";A", ";B") // ["x", "y"]
 */
export function blockBetween(text, startMarker, endMarker) {
  const lines = text.split("\n").map(l => l.replace(/\r$/, ""));
  const from = lines.findIndex(l => l.trim() === startMarker);
  if (from < 0) return null;
  if (endMarker === null) return normalizeLines(lines.slice(from + 1).join("\n"));
  const to = lines.findIndex((l, i) => i > from && l.trim() === endMarker);
  if (to < 0) return null;
  return normalizeLines(lines.slice(from + 1, to).join("\n"));
}

/**
 * Pure function. Layer count expected for the objects: layers needed to reach their top, plus raft layers.
 * @param {{triangles: Float32Array}[]} objects in bed coordinates
 * @param {object} s full settings
 * @returns {number}
 * @example expectedLayerCount([{triangles: cube20}], {firstLayerHeight: 0.2, layerHeight: 0.2, adhesion: "skirt"}) // 100
 */
export function expectedLayerCount(objects, s) {
  let top = 0;
  for (const o of objects) for (let i = 2; i < o.triangles.length; i += 3) if (o.triangles[i] > top) top = o.triangles[i];
  const modelLayers = Math.max(1, Math.round((top - s.firstLayerHeight) / s.layerHeight) + 1);
  return modelLayers + (s.adhesion === "raft" ? s.raftLayers : 0);
}

/** Pure function. One check record. */
const check = (name, ok, detail) => ({name, ok: Boolean(ok), detail});

/**
 * Pure function. Compares a G-code block with its template after placeholder substitution.
 * @returns {object} check record
 */
function checkBlock(name, actual, template, settings) {
  const expected = normalizeLines(substitutePlaceholders(template, settings));
  if (actual === null) return check(name, false, "marker lines are missing");
  const same = actual.length === expected.length && actual.every((l, i) => l === expected[i]);
  if (same) return check(name, true, `${expected.length} lines match`);
  const firstDiff = actual.findIndex((l, i) => l !== expected[i]);
  const at = firstDiff < 0 ? Math.min(actual.length, expected.length) : firstDiff;
  return check(name, false, `differs at line ${at + 1}: got ${JSON.stringify(actual[at])}, expected ${JSON.stringify(expected[at])} (${actual.length} vs ${expected.length} lines)`);
}

/**
 * Pure function. Layer Z checks: strictly rising; regular steps of layerHeight (not in vase mode, not inside a raft); extruding segments
 * stay in their layer's plane (not in vase mode).
 */
function checkLayerZ(g, s) {
  const problems = [];
  const zs = g.layerZ;
  for (let l = 1; l < g.layerCount; l++) if (!(zs[l] > zs[l - 1])) problems.push(`layer ${l} Z ${zs[l]} does not rise above ${zs[l - 1]}`);
  if (!s.vaseMode) {
    const firstRegular = s.adhesion === "raft" ? s.raftLayers + 1 : 1;
    if (s.adhesion !== "raft" && g.layerCount > 0 && Math.abs(zs[0] - s.firstLayerHeight) > Z_TOLERANCE_MM) problems.push(`layer 0 Z ${zs[0]} != first layer height ${s.firstLayerHeight}`);
    for (let l = firstRegular; l < g.layerCount; l++) {
      const step = zs[l] - zs[l - 1];
      if (Math.abs(step - s.layerHeight) > Z_TOLERANCE_MM) problems.push(`layer ${l} step ${step.toFixed(4)} != layer height ${s.layerHeight}`);
    }
    for (let i = 0; i < g.n && problems.length < 5; i++) {
      if (g.feature[i] === 0) continue;
      const z = zs[g.layer[i]];
      if (Math.abs(g.pos[i * 6 + 2] - z) > Z_TOLERANCE_MM || Math.abs(g.pos[i * 6 + 5] - z) > Z_TOLERANCE_MM) problems.push(`extrusion segment ${i} at Z ${g.pos[i * 6 + 5]} inside layer ${g.layer[i]} (Z ${z})`);
    }
  }
  return check("layer-z", problems.length === 0, problems.length ? problems.slice(0, 5).join("; ") : `${g.layerCount} layers, steps ${s.vaseMode ? "rise" : "regular"}`);
}

/** Pure function. Bed limits in G-code coordinates: [minX, maxX, minY, maxY]. */
function bedLimits(s) {
  return s.originCenter ? [-s.bedX / 2, s.bedX / 2, -s.bedY / 2, s.bedY / 2] : [0, s.bedX, 0, s.bedY];
}

/** Pure function. Extruded bounds are inside the bed and below the build height. */
function checkExtrudedBounds(g, s) {
  const [x0, x1, y0, y1] = bedLimits(s);
  const b = g.stats.bounds, e = BED_TOLERANCE_MM;
  const ok = b.minX >= x0 - e && b.maxX <= x1 + e && b.minY >= y0 - e && b.maxY <= y1 + e && b.maxZ <= s.maxZ + e;
  return check("bounds-in-bed", ok, `extruded X ${b.minX.toFixed(2)}..${b.maxX.toFixed(2)}, Y ${b.minY.toFixed(2)}..${b.maxY.toFixed(2)}, Z max ${b.maxZ.toFixed(2)}; bed X ${x0}..${x1}, Y ${y0}..${y1}, Z ${s.maxZ}`);
}

/** Pure function. No segment (including travel) leaves the bed rectangle. */
function checkNoMovesOutside(g, s) {
  const [x0, x1, y0, y1] = bedLimits(s), e = BED_TOLERANCE_MM;
  let bad = -1;
  for (let i = 0; i < g.n && bad < 0; i++) {
    for (const k of [0, 3]) {
      const x = g.pos[i * 6 + k], y = g.pos[i * 6 + k + 1];
      if (x < x0 - e || x > x1 + e || y < y0 - e || y > y1 + e) bad = i;
    }
  }
  return check("moves-in-bed", bad < 0, bad < 0 ? `${g.n} moves inside the bed` : `segment ${bad} goes to (${g.pos[bad * 6 + 3].toFixed(2)}, ${g.pos[bad * 6 + 4].toFixed(2)}) outside the bed`);
}

/** Pure function. Nothing extrudes at or below Z 0. */
function checkNoExtrusionAtZero(g) {
  let bad = -1;
  for (let i = 0; i < g.n && bad < 0; i++) if (g.feature[i] !== 0 && (g.pos[i * 6 + 2] <= 0 || g.pos[i * 6 + 5] <= 0)) bad = i;
  return check("no-extrusion-at-z0", bad < 0, bad < 0 ? "all extrusion above Z 0" : `segment ${bad} extrudes at Z <= 0`);
}

/**
 * Pure function. Filament total from the header and from the segment volumes agree with the parsed total (the parser already excludes the
 * start G-code prime line and the end G-code, as the header does).
 */
function checkExtrusion(g, s) {
  const out = [];
  const total = g.stats.filamentMm;
  const declared = g.header.filamentUsedMm;
  const tolerance = Math.max(EXTRUSION_ABS_TOLERANCE_MM, total * EXTRUSION_REL_TOLERANCE);
  const headerOk = declared !== null && Number.isFinite(declared) && Math.abs(declared - total) <= tolerance;
  out.push(check("extrusion-header", headerOk, declared === null ? "no ;FILAMENT_USED_MM header" : `header ${declared} mm vs ${total.toFixed(2)} mm from the moves`));
  let volume = 0;
  for (let i = 0; i < g.n; i++) {
    const dx = g.pos[i * 6 + 3] - g.pos[i * 6], dy = g.pos[i * 6 + 4] - g.pos[i * 6 + 1], dz = g.pos[i * 6 + 5] - g.pos[i * 6 + 2];
    volume += g.width[i] * g.height[i] * Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  const fromSegments = volume / filamentArea(s.filamentDiameter);
  out.push(check("extrusion-segments", Math.abs(fromSegments - total) <= tolerance, `${fromSegments.toFixed(2)} mm from segment volumes vs ${total.toFixed(2)} mm`));
  return out;
}

/** Pure function. Nozzle and bed temperature commands use only the configured values and start with the first-layer ones. */
function checkTemperatures(g, s) {
  const nozzle = g.temps.filter(t => "nozzle" in t).map(t => t.nozzle);
  const bed = g.temps.filter(t => "bed" in t).map(t => t.bed);
  const problems = [];
  const allowedNozzle = new Set([s.tempNozzleFirst, s.tempNozzle, 0]), allowedBed = new Set([s.tempBedFirst, s.tempBed, 0]);
  if (nozzle.length === 0 || nozzle[0] !== s.tempNozzleFirst) problems.push(`first nozzle temperature ${nozzle[0]} != ${s.tempNozzleFirst}`);
  if (bed.length === 0 || bed[0] !== s.tempBedFirst) problems.push(`first bed temperature ${bed[0]} != ${s.tempBedFirst}`);
  for (const t of nozzle) if (!allowedNozzle.has(t)) problems.push(`unexpected nozzle temperature ${t}`);
  for (const t of bed) if (!allowedBed.has(t)) problems.push(`unexpected bed temperature ${t}`);
  if (g.layerCount > 2 && s.tempNozzle !== s.tempNozzleFirst && !nozzle.includes(s.tempNozzle)) problems.push(`never switches to ${s.tempNozzle} after the first layer`);
  if (g.layerCount > 2 && s.tempBed !== s.tempBedFirst && !bed.includes(s.tempBed)) problems.push(`bed never switches to ${s.tempBed}`);
  return check("temperatures", problems.length === 0, problems.length ? [...new Set(problems)].slice(0, 5).join("; ") : `nozzle ${nozzle.join(",")}, bed ${bed.join(",")}`);
}

/** Query-free helper: fan value in effect at segment `seg` (events sorted by seg, last one at or before it wins). */
function fanAt(fan, seg) {
  let value = 0;
  for (const f of fan) { if (f.seg <= seg) value = f.value; else break; }
  return value;
}

/** Pure function. Fan commands exist when configured, stay within the configured maximum, and the fan is off for the first layers. */
function checkFan(g, s) {
  const problems = [];
  const wanted = Math.max(s.fanMin, s.fanMax);
  const highest = Math.max(0, ...g.fan.map(f => f.value));
  if (wanted > 0 && g.layerCount > s.fanOffLayers && highest === 0) problems.push("no M106 with a speed above 0");
  if (highest > Math.ceil(wanted * FAN_SCALE) + FAN_ROUNDING_SLACK) problems.push(`fan value ${highest} above the configured maximum ${Math.round(wanted * FAN_SCALE)}`);
  for (let l = 0; l < Math.min(s.fanOffLayers, g.layerCount); l++) {
    const first = g.layerFirstSeg[l], last = g.layerFirstSeg[l + 1] - 1;
    if (last < first) continue;
    if (fanAt(g.fan, first) !== 0 || fanAt(g.fan, last) !== 0) problems.push(`fan is on during layer ${l}`);
  }
  return check("fan", problems.length === 0, problems.length ? problems.join("; ") : `${g.fan.length} fan commands, max ${highest}`);
}

/** Pure function. Layer counts: parsed vs header, and vs the expectation from the objects when given. */
function checkLayerCounts(g, s, objects) {
  const out = [];
  const header = g.header.layerCount;
  out.push(check("layer-count-header", header !== null && header === g.layerCount, `header ${header}, found ${g.layerCount} layers`));
  if (objects) {
    const expected = expectedLayerCount(objects, s);
    const slack = LAYER_COUNT_SLACK + (s.adhesion === "raft" ? 1 : 0);
    out.push(check("layer-count-expected", Math.abs(g.layerCount - expected) <= slack, `found ${g.layerCount}, expected ${expected} (+-${slack}) from the object height`));
  }
  return out;
}

/** Pure function. Header lines agree with the settings (flavour, filament and nozzle diameter, bounds, time). */
function checkHeader(g, s) {
  const problems = [];
  if (g.meta.flavor !== s.flavor) problems.push(`;FLAVOR ${g.meta.flavor} != ${s.flavor}`);
  if (g.meta.filamentDiameter !== s.filamentDiameter) problems.push(`;FILAMENT_DIAMETER ${g.meta.filamentDiameter} != ${s.filamentDiameter}`);
  if (g.meta.nozzleDiameter !== s.nozzleDiameter) problems.push(`;NOZZLE_DIAMETER ${g.meta.nozzleDiameter} != ${s.nozzleDiameter}`);
  const hb = g.header.bounds, b = g.stats.bounds;
  if (!hb || hb.length !== 5) problems.push("no valid ;BOUNDS header");
  else {
    const actual = [b.minX, b.minY, b.maxX, b.maxY, b.maxZ];
    hb.forEach((v, k) => { if (!(Math.abs(v - actual[k]) <= HEADER_TOLERANCE_MM)) problems.push(`;BOUNDS[${k}] ${v} != ${actual[k].toFixed(3)} from the moves`); });
  }
  return check("header", problems.length === 0, problems.length ? problems.slice(0, 5).join("; ") : "flavour, diameters and bounds agree");
}

/** Pure function. The engine's own time estimate is within a factor of the parser's. */
function checkTime(g) {
  const declared = g.header.timeS;
  if (declared === null) return check("time-estimate", false, "no ;TIME header");
  const ratio = g.stats.timeS / Math.max(declared, SECONDS_TOLERANCE);
  const ok = ratio >= TIME_RATIO_RANGE[0] && ratio <= TIME_RATIO_RANGE[1];
  return check("time-estimate", ok, `header ${declared} s, parser ${g.stats.timeS.toFixed(0)} s (ratio ${ratio.toFixed(2)}, allowed ${TIME_RATIO_RANGE.join("..")})`);
}

/**
 * Pure function. Verifies a generated G-code against its settings. Checks (each named): start-code, end-code, header, layer-count-header,
 * layer-count-expected (needs `objects`), layer-z, bounds-in-bed, moves-in-bed, no-extrusion-at-z0, extrusion-header, extrusion-segments,
 * temperatures, fan, retraction-pairing, e-mode, feature-types, time-estimate.
 *
 * @param {string} text the G-code
 * @param {object} settings flat settings (missing keys take defaults)
 * @param {{objects?: {triangles: Float32Array}[], parsed?: object}} [options] objects in bed coordinates enable the layer-count expectation;
 *   `parsed` reuses an existing parseGcode result
 * @returns {{ok: boolean, checks: {name: string, ok: boolean, detail: string}[]}}
 * @example verifyGcode(result.gcode, settings, {objects}).ok // true
 */
export function verifyGcode(text, settings, {objects, parsed} = {}) {
  const s = withDefaults(settings);
  const g = parsed || parseGcode(text, {filamentDiameter: s.filamentDiameter});
  const checks = [
    checkBlock("start-code", blockBetween(text, START_MARKER, START_END_MARKER), s.startGcode, s),
    checkBlock("end-code", blockBetween(text, END_MARKER, null), s.endGcode, s),
    checkHeader(g, s),
    ...checkLayerCounts(g, s, objects),
    checkLayerZ(g, s),
    checkExtrudedBounds(g, s),
    checkNoMovesOutside(g, s),
    checkNoExtrusionAtZero(g),
    ...checkExtrusion(g, s),
    checkTemperatures(g, s),
    checkFan(g, s),
    check("retraction-pairing", g.diag.extrudeWhileRetracted === 0, g.diag.extrudeWhileRetracted === 0 ? `${g.stats.retractions} retractions, none left unrecovered before extruding` : `${g.diag.extrudeWhileRetracted} extruding moves while the filament was still retracted`),
    check("e-mode", g.diag.relativeE === s.relativeE, `file uses ${g.diag.relativeE ? "relative" : "absolute"} E, settings say ${s.relativeE ? "relative" : "absolute"}`),
    check("feature-types", !g.warnings.some(w => w.startsWith("Unknown ;TYPE")), g.warnings.length ? g.warnings.join("; ") : "all ;TYPE names known"),
    checkTime(g),
  ];
  return {ok: checks.every(c => c.ok), checks};
}
