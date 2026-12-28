import test from "node:test";
import assert from "node:assert/strict";
import {parseGcode, featureIdOfTypeName, parseDurationText, MOVE_OVERHEAD_S} from "../src/gcode/parse.js";
import {verifyGcode, substitutePlaceholders, blockBetween, expectedLayerCount} from "../src/gcode/verify.js";
import {filamentStats, filamentArea, formatDuration, estimate} from "../src/gcode/stats.js";
import {withDefaults, FEATURE_BY_NAME} from "../src/engine/settings.js";
import {extrudePolygonWithHoles, rectPolygon} from "../src/demos/solids.js";

const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b} (eps ${eps})`);
const AREA = filamentArea(1.75);
const F = FEATURE_BY_NAME;

// ---- parser: movement semantics ----

test("absolute E with retraction: travel, retract and unretract are not extrusion", () => {
  const g = parseGcode([
    "M82", "G92 E0", "G90",
    "G1 X10 Y0 F6000", // travel (no E)
    "G1 X20 Y0 E0.5 F1800", // extrusion 10 mm
    "G1 E-4.5 F2700", // retract: E 0.5 -> -4.5 (4.5 mm)... written as absolute E value
    "G0 X50 Y50 F9000", // travel
    "G1 E0.5 F2700", // unretract
    "G1 X60 Y50 E1.5 F1800", // extrusion 10 mm
  ].join("\n"));
  assert.equal(g.n, 4);
  assert.deepEqual([...g.feature].map(f => f === 0), [true, false, true, false]);
  assert.equal(g.stats.retractions, 1);
  near(g.stats.filamentMm, 1.5);
  near(g.stats.extrudeMm, 20);
  assert.equal(g.diag.extrudeWhileRetracted, 0);
  near(g.diag.retractTotal, 5);
  near(g.diag.unretractTotal, 5);
  assert.equal(g.diag.relativeE, false);
});

test("relative E (M83) gives the same result", () => {
  const g = parseGcode(["M83", "G1 X10 F6000", "G1 X20 E0.5 F1800", "G1 E-5 F2700", "G0 X50 Y50 F9000", "G1 E5 F2700", "G1 X60 Y50 E1 F1800"].join("\n"));
  assert.equal(g.n, 4);
  near(g.stats.filamentMm, 1.5);
  assert.equal(g.stats.retractions, 1);
  assert.equal(g.diag.extrudeWhileRetracted, 0);
  assert.equal(g.diag.relativeE, true);
});

test("extruding while still retracted is detected", () => {
  const g = parseGcode(["M83", "G1 X10 E0.5", "G1 E-5", "G0 X50", "G1 X60 E1"].join("\n"));
  assert.equal(g.diag.extrudeWhileRetracted, 1);
});

test("G92 E0 in absolute mode resets the reference; filament is not counted twice", () => {
  const g = parseGcode(["M82", "G92 E0", "G1 X10 E1", "G92 E0", "G1 X20 E1", "G92 E0", "G1 X30 E1"].join("\n"));
  near(g.stats.filamentMm, 3);
  assert.equal(g.stats.retractions, 0);
  near(g.eEnd[2], 3);
});

test("G91 relative positioning and G92 axis offsets", () => {
  const g = parseGcode(["G90", "G1 X10 Y10", "G91", "G1 X5 Y-2", "G1 X5 Y-2 Z1", "G90", "G92 X0 Y0", "G1 X10 Y0"].join("\n"));
  assert.equal(g.n, 4);
  assert.deepEqual([...g.pos.slice(6, 12)], [10, 10, 0, 15, 8, 0]); // first relative move
  assert.deepEqual([...g.pos.slice(12, 18)], [15, 8, 0, 20, 6, 1]);
  // after G92 X0 Y0 the point (20, 6) is called (0, 0); moving to (10, 0) lands at (30, 6)
  assert.deepEqual([...g.pos.slice(18, 24)], [20, 6, 1, 30, 6, 1]);
});

test("G91 makes E relative too (Marlin 1.x), G90 restores the M82/M83 mode", () => {
  const g = parseGcode(["M82", "G92 E0", "G1 X10 E1", "G91", "G1 X10 E1", "G90", "G1 X30 E3"].join("\n"));
  // absolute 0->1 (1 mm), relative +1 (1 mm), absolute 3 - 2 = +1... the logical E after the relative move is 2, so absolute 3 extrudes 1 mm
  near(g.stats.filamentMm, 3);
});

test("G28 homes to the origin and clears offsets", () => {
  const g = parseGcode(["G92 X100 Y100", "G1 X110 Y110", "G28", "G1 X5 Y5"].join("\n"));
  assert.deepEqual([...g.pos.slice(6, 12)], [0, 0, 0, 5, 5, 0]);
});

test("arcs: full circle G2, quarter G3 with R, and helix; E spread over the arc", () => {
  const circle = parseGcode(["M83", "G90", "G1 X20 Y10 F3000", "G2 X20 Y10 I-10 J0 E5 F1200"].join("\n"));
  const length = circle.stats.extrudeMm;
  assert.ok(length > 62.3 && length < 62.9, `circle length ${length}`);
  near(circle.stats.filamentMm, 5);
  assert.ok(circle.n > 60);
  // every point of the circle is 10 mm from (10, 10)
  for (let i = 1; i < circle.n; i++) near(Math.hypot(circle.pos[i * 6 + 3] - 10, circle.pos[i * 6 + 4] - 10), 10, 1e-3);
  // G3 (counter-clockwise) quarter from (10, 0) to (0, 10) around the origin
  const quarter = parseGcode(["M83", "G1 X10 Y0", "G3 X0 Y10 R10 E1"].join("\n"));
  near(quarter.pos[quarter.n * 6 - 3], 0, 1e-3);
  near(quarter.pos[quarter.n * 6 - 2], 10, 1e-3);
  const midIdx = Math.floor(quarter.n / 2) * 6 + 3;
  assert.ok(quarter.pos[midIdx] > 5 && quarter.pos[midIdx + 1] > 5, "counter-clockwise arc passes through the first quadrant");
  near(quarter.stats.extrudeMm, Math.PI * 10 / 2, 0.05);
    const short = parseGcode(["M83", "G1 X10 Y0", "G2 X0 Y10 R10 E1"].join("\n")); // positive R: the arc of at most 180 degrees (Marlin)
  near(short.stats.extrudeMm, Math.PI * 10 / 2, 0.1);
  const long = parseGcode(["M83", "G1 X10 Y0", "G2 X0 Y10 R-10 E1"].join("\n")); // negative R: the long way round
  near(long.stats.extrudeMm, Math.PI * 10 * 1.5, 0.1);
  const helix = parseGcode(["M83", "G1 X10 Y0 Z0", "G3 X-10 Y0 Z2 I-10 J0 E1"].join("\n"));
  near(helix.pos[helix.n * 6 - 1], 2, 1e-4);
  assert.ok(helix.warnings.length === 0);
  assert.ok(parseGcode("G2 X5 Y5 E1").warnings.some(w => w.includes("G2/G3")));
});

test("units and unsupported commands raise warnings instead of being silently wrong", () => {
  const g = parseGcode("G20\nG1 X1 Y1 E1\nG18\nG5 X1");
  assert.equal(g.warnings.length, 3);
  assert.ok(g.warnings.some(w => w.includes("inches")));
});

// ---- parser: geometry of the output ----

test("extrusion width = volume / length / height; speed in mm/s; time model", () => {
  const g = parseGcode(["M83", ";LAYER:0", ";Z:0.2", ";HEIGHT:0.2", ";TYPE:WALL-OUTER", "G1 X10 Y0 E0.3 F6000"].join("\n"));
  assert.equal(g.n, 1);
  near(g.width[0], 0.3 * AREA / 10 / 0.2, 1e-4);
  near(g.height[0], 0.2, 1e-6);
  near(g.speed[0], 100, 1e-4);
  near(g.tEnd[0], 10 / 100 + MOVE_OVERHEAD_S, 1e-5);
  near(g.stats.timeS, 0.105, 1e-5);
  assert.equal(g.feature[0], F["WALL-OUTER"]);
  near(g.eEnd[0], 0.3);
});

test("retraction time and dwell are part of the time", () => {
  const g = parseGcode(["M83", "G1 E-5 F3000", "G4 P500", "G4 S2"].join("\n"));
  near(g.stats.timeS, 5 / 50 + MOVE_OVERHEAD_S + 0.5 + 2, 1e-5);
  assert.equal(g.n, 0);
  assert.equal(g.layerCount, 0);
});

test("height without ;HEIGHT: comes from the Z difference of the layers", () => {
  const g = parseGcode(["M83", ";LAYER:0", "G1 Z0.3 F600", "G1 X10 E0.4 F1800", ";LAYER:1", "G1 Z0.5", "G1 X0 E0.4", ";LAYER:2", "G1 Z0.7", "G1 X10 E0.4"].join("\n"));
  assert.equal(g.layerCount, 3);
  near(g.height[1], 0.3, 1e-5); // first extruding segment: layer 0 at Z 0.3
  near(g.height[3], 0.2, 1e-5);
  near(g.height[5], 0.2, 1e-5);
  assert.deepEqual([...g.layerZ].map(z => +z.toFixed(3)), [0.3, 0.5, 0.7]);
});

test("layers: Penguin/Cura ;LAYER:, ;Z:, per-layer segment ranges and times; start and end G-code are not print segments", () => {
  const g = parseGcode([
    "M83", "G1 X5 Y5 F6000", "G1 X5 Y20 E1", // start-code prime line before any layer comment
    ";LAYER:0", ";Z:0.2", ";HEIGHT:0.2", "G1 Z0.2", "G0 X10 Y10 F6000", ";TYPE:WALL-OUTER", "G1 X15 Y10 E0.2 F3000", "G1 X20 Y10 E0.2",
    ";LAYER:1", ";Z:0.4", ";HEIGHT:0.2", "G1 Z0.4", ";TYPE:FILL", "G1 X10 Y10 E0.2", ";TYPE:SKIN", "G1 X20 Y10 E0.2",
    ";LAYER:2", ";Z:0.6", ";HEIGHT:0.2", "G1 Z0.6", "G1 X10 Y10 E0.2",
    ";END_GCODE", "G1 E-2 F2700", "G1 Z5 F3000", "G1 X0 Y200 F6000", "G1 X100 Y200 E3", // an end-code move that extrudes must not count
  ].join("\n"));
  assert.equal(g.layerCount, 3);
  assert.deepEqual([...g.layerFirstSeg], [0, 4, 7, 9]);
  assert.equal(g.n, 9);
  assert.equal(g.diag.preLayerSegments, 2);
  near(g.diag.preLayerFilamentMm, 1);
  near(g.stats.filamentMm, 1); // five 0.2 mm extrusions; neither the prime line (1) nor the end-code extrusion (3) count
  near(g.eEnd[g.n - 1], 1);
  // layer of every segment matches the ranges
  for (let l = 0; l < g.layerCount; l++) for (let i = g.layerFirstSeg[l]; i < g.layerFirstSeg[l + 1]; i++) assert.equal(g.layer[i], l);
  assert.deepEqual([...g.layerZ].map(z => +z.toFixed(3)), [0.2, 0.4, 0.6]);
  assert.ok(g.layerTime.every(t => t > 0));
  const layersSeconds = g.layerTime.reduce((a, b) => a + b, 0);
  assert.ok(layersSeconds < g.stats.timeS - 1, "start and end G-code time counts in timeS but not in the layer times");
  // features by comment
  const types = new Set([...g.feature]);
  assert.ok(types.has(F["WALL-OUTER"]) && types.has(F["FILL"]) && types.has(F["SKIN"]));
  // bounds exclude the start-code prime line at x = 5 and the end-code moves
  assert.deepEqual([g.stats.bounds.minX, g.stats.bounds.maxX, g.stats.bounds.maxY], [10, 20, 10]);
  assert.equal(g.stats.retractions, 0);
  assert.ok(g.stats.extrudeMm < 60);
});

test("source line numbers: every segment knows its line, every layer its comment line", () => {
  const lines = [
    "; header", "M83", "G1 X5 Y5 E1", "", ";LAYER:0", ";Z:0.2", "G1 Z0.2", "G1 X10 Y10 E0.2 ; comment", "  G1 X20 Y10 E0.2", ";LAYER:1", ";Z:0.4",
    "G0 X10 Y10", "G1 X20 Y10 E0.2", "G2 X20 Y10 I-5 J0 E1", ";END_GCODE", "G1 X0 Y0", "M84",
  ];
  for (const eol of ["\n", "\r\n"]) {
    const text = lines.join(eol) + eol;
    const g = parseGcode(text);
    assert.equal(g.line.length, g.n);
    assert.equal(g.layerLine.length, g.layerCount + 1);
    assert.deepEqual([...g.layerLine], [4, 9, 14]); // ;LAYER:0, ;LAYER:1, ;END_GCODE
    const source = text.split("\n");
    // each segment line is a G0/G1/G2 command in the source
    for (let i = 0; i < g.n; i++) assert.match(source[g.line[i]], /^\s*G[0-3] /, `segment ${i} -> line ${g.line[i]}`);
    assert.deepEqual([...g.line.slice(0, 3)], [6, 7, 8]); // z move, extrusion, extrusion (lines 6, 7, 8)
    assert.ok(g.line.slice(3).every(l => l >= 11 && l <= 13)); // layer 1 (the arc's chords share line 13)
    assert.ok(g.line[g.n - 1] === 13);
    // lines are non-decreasing and inside their layer's range
    for (let l = 0; l < g.layerCount; l++) for (let i = g.layerFirstSeg[l]; i < g.layerFirstSeg[l + 1]; i++) assert.ok(g.line[i] > g.layerLine[l] && g.line[i] < g.layerLine[l + 1]);
  }
  const noEnd = parseGcode("M83\n;LAYER:0\nG1 X1 E1\n;LAYER:1\nG1 X2 E1\n");
  assert.deepEqual([...noEnd.layerLine], [1, 3, 5]); // last entry = total line count when there is no end marker
});

test("start-code state carries on: absolute E and retraction continue correctly after the first layer comment", () => {
  const g = parseGcode(["M82", "G92 E0", "G1 X5 Y5 E8 F1200", "G1 E3 F2700", ";LAYER:0", ";Z:0.2", "G1 E8 F2700", "G1 X10 E8.5", ";END_GCODE", "G1 E1 F2700"].join("\n"));
  assert.equal(g.n, 1);
  near(g.stats.filamentMm, 0.5);
  assert.equal(g.diag.extrudeWhileRetracted, 0);
  assert.equal(g.diag.relativeE, false);
});

test("files without layer comments keep every move as a segment", () => {
  const g = parseGcode(["M83", "G1 X5 Y5 E1 F1200", "G1 X10 Y10 E1"].join("\n"));
  assert.equal(g.n, 2);
  near(g.stats.filamentMm, 2);
  assert.equal(g.diag.preLayerSegments, 0);
});

test("layers: PrusaSlicer ;LAYER_CHANGE blocks and Prusa type names", () => {
  const g = parseGcode([
    "M83",
    ";LAYER_CHANGE", ";Z:0.2", ";HEIGHT:0.2", ";TYPE:Skirt/Brim", "G1 X10 Y10 E0.1 F1800",
    ";TYPE:External perimeter", "G1 X20 Y10 E0.1", ";TYPE:Perimeter", "G1 X30 Y10 E0.1",
    ";TYPE:Solid infill", "G1 X40 Y10 E0.1", ";TYPE:Top solid infill", "G1 X50 Y10 E0.1", ";TYPE:Internal infill", "G1 X60 Y10 E0.1",
    ";TYPE:Support material", "G1 X70 Y10 E0.1", ";TYPE:Support material interface", "G1 X80 Y10 E0.1", ";TYPE:Bridge infill", "G1 X90 Y10 E0.1",
    ";LAYER_CHANGE", ";Z:0.4", ";HEIGHT:0.2", ";TYPE:Overhang perimeter", "G1 X100 Y10 E0.1",
  ].join("\n"));
  assert.equal(g.layerCount, 2);
  assert.deepEqual([...g.feature], [F.SKIRT, F["WALL-OUTER"], F["WALL-INNER"], F.SKIN, F.SKIN, F.FILL, F.SUPPORT, F["SUPPORT-INTERFACE"], F.BRIDGE, F["WALL-OUTER"]]);
  assert.equal(g.warnings.length, 0);
  assert.equal(featureIdOfTypeName("Wipe tower"), F.FILL);
  assert.equal(featureIdOfTypeName("SUPPORT-INTERFACE"), F["SUPPORT-INTERFACE"]);
});

test("unknown ;TYPE: names warn and are drawn as infill", () => {
  const g = parseGcode(["M83", ";LAYER:0", ";TYPE:MYSTERY", "G1 X10 E0.1"].join("\n"));
  assert.equal(g.feature[0], F.FILL);
  assert.equal(g.warnings.length, 1);
  assert.match(g.warnings[0], /MYSTERY/);
});

test("layers without comments are detected from Z (foreign G-code)", () => {
  const g = parseGcode(["M83", "G1 Z0.2", "G1 X10 E0.2", "G1 X20 E0.2", "G1 Z0.4", "G1 X10 E0.2", "G1 X0 E0.2", "G1 Z0.6", "G1 X10 E0.2"].join("\n"));
  assert.equal(g.layerCount, 3);
  assert.deepEqual([...g.layerZ].map(z => +z.toFixed(3)), [0.2, 0.4, 0.6]);
  assert.equal(g.layerFirstSeg[1], 4); // the z-hop travel before the first extrusion at the new Z still belongs to the old layer
});

test("Simplify3D layer comments", () => {
  const g = parseGcode(["M83", "; layer 1, Z = 0.300", "G1 X10 E0.2 F1800", "; layer 2, Z = 0.500", "G1 X0 E0.2"].join("\n"));
  assert.equal(g.layerCount, 2);
  assert.deepEqual([...g.layerZ].map(z => +z.toFixed(3)), [0.3, 0.5]);
});

test("temperatures, fan, header meta, line numbers, checksums, comments, lowercase", () => {
  const g = parseGcode([
    ";FLAVOR:Marlin", ";FILAMENT_DIAMETER:2.85", ";NOZZLE_DIAMETER:0.6", ";DENSITY:1.1", ";COST_PER_KG:30", ";LAYER_COUNT:7", ";TIME:99", ";FILAMENT_USED_MM:12.5", ";BOUNDS:1,2,3,4,5",
    "M83", "M140 S60", "M104 S215 ; heat", "M190 S60", "M109 S215", "N10 G1 X10 E1 F1200*57", "g1 x20 e1", "M106 S128", "M106", "M107", "M104 S0", "   G1   X30   E1  ; indented",
  ].join("\n"));
  assert.deepEqual(g.temps, [{bed: 60, seg: 0}, {nozzle: 215, seg: 0}, {bed: 60, seg: 0}, {nozzle: 215, seg: 0}, {nozzle: 0, seg: 2}]);
  assert.deepEqual(g.fan.map(f => f.value), [128, 255, 0]);
  assert.equal(g.meta.flavor, "marlin");
  assert.equal(g.meta.filamentDiameter, 2.85);
  assert.equal(g.meta.nozzleDiameter, 0.6);
  assert.equal(g.meta.density, 1.1);
  assert.equal(g.meta.costPerKg, 30);
  assert.equal(g.header.layerCount, 7);
  assert.equal(g.header.timeS, 99);
  assert.equal(g.header.filamentUsedMm, 12.5);
  assert.deepEqual(g.header.bounds, [1, 2, 3, 4, 5]);
  assert.equal(g.n, 3); // N10 line with checksum, lowercase line, indented line with a trailing comment
  near(g.stats.filamentMm, 3);
  near(g.stats.filamentMm * filamentArea(2.85) / 1000 * 1.1, g.stats.filamentG, 1e-9);
});

test("Prusa config at the end of the file rescales widths; options override the header", () => {
  const body = ["M83", ";LAYER_CHANGE", ";Z:0.2", ";HEIGHT:0.2", "G1 X10 E0.5 F1800"].join("\n");
  const late = parseGcode(`${body}\n; filament_diameter = 2.85\n; nozzle_diameter = 0.6\n; filament_density = 1.27\n; filament_cost = 25\n; estimated printing time (normal mode) = 1h 3m 20s\n`);
  near(late.width[0], 0.5 * filamentArea(2.85) / 10 / 0.2, 1e-4);
  assert.equal(late.meta.nozzleDiameter, 0.6);
  assert.equal(late.meta.density, 1.27);
  assert.equal(late.header.timeS, 3800);
  const forced = parseGcode(`${body}\n; filament_diameter = 2.85\n`, {filamentDiameter: 1.75});
  near(forced.width[0], 0.5 * AREA / 10 / 0.2, 1e-4);
  assert.equal(parseDurationText("2d 1h"), 2 * 86400 + 3600);
});

test("empty and comment-only input", () => {
  for (const text of ["", "\n\n", "; just a comment\n", "M104 S200\n"]) {
    const g = parseGcode(text);
    assert.equal(g.n, 0);
    assert.equal(g.layerCount, 0);
    assert.equal(g.stats.timeS, 0);
  }
  assert.equal(parseGcode("G1 X1 Y1 E1").n, 1); // no trailing newline
  assert.equal(parseGcode("G1 X1\r\nG1 X2 E1\r\n").n, 2); // CRLF
});

test("stats helpers", () => {
  const s = filamentStats(1000, {filamentDiameter: 1.75, density: 1.24, costPerKg: 20});
  near(s.filamentG, 2.405 * 1.24, 0.01);
  near(s.cost, s.filamentG / 1000 * 20, 1e-9);
  assert.equal(formatDuration(3725), "1h 02m");
  assert.equal(formatDuration(95), "1m 35s");
  assert.equal(formatDuration(12), "12s");
  const g = parseGcode("M83\nG1 X10 E1 F1200");
  assert.deepEqual(Object.keys(estimate(g)), ["timeS", "filamentMm", "filamentG", "cost"]);
});

test("performance: one million lines parse in under 3 seconds", () => {
  const lines = ["M83", ";LAYER:0", ";Z:0.2", ";HEIGHT:0.2", ";TYPE:WALL-OUTER"];
  const SEGMENTS = 1_000_000, LINES_PER_LAYER = 5000;
  for (let i = 0; i < SEGMENTS; i++) {
    if (i > 0 && i % LINES_PER_LAYER === 0) lines.push(`;LAYER:${i / LINES_PER_LAYER}`, `;Z:${((i / LINES_PER_LAYER + 1) * 0.2).toFixed(1)}`, ";TYPE:FILL");
    lines.push(`G1 X${(100 + 50 * Math.cos(i / 100)).toFixed(3)} Y${(100 + 50 * Math.sin(i / 100)).toFixed(3)} E0.01234 F${1800 + (i % 7) * 600}`);
  }
  const text = lines.join("\n");
  const started = performance.now();
  const g = parseGcode(text);
  const ms = performance.now() - started;
  console.log(`# parsed ${lines.length} lines (${(text.length / 1e6).toFixed(1)} MB) into ${g.n} segments, ${g.layerCount} layers in ${ms.toFixed(0)} ms`);
  assert.equal(g.n, SEGMENTS);
  assert.equal(g.layerCount, SEGMENTS / LINES_PER_LAYER);
  assert.ok(ms < 3000, `${ms} ms`);
});

// ---- verify: a synthetic valid G-code that follows the contract, then corruptions ----

/**
 * Writes a small valid G-code (a square tube printed `layers` times) obeying the G-code conventions of the contract, using the settings'
 * start/end G-code, temperatures, fan and extrusion mode.
 */
function synthGcode(overrides = {}, {layers = 6, side = 20, origin = 100} = {}) {
  const s = withDefaults(overrides);
  const lo = origin - side / 2, hi = origin + side / 2;
  const eFor = (len, h) => len * s.lineWidth * h / filamentArea(s.filamentDiameter);
  const build = timeS => {
    const body = [];
    let total = 0, e = 0;
    const move = (x, y, len, h, type) => {
      const de = eFor(len, h);
      total += de;
      if (s.relativeE) body.push(`G1 X${x} Y${y} E${de.toFixed(5)}`);
      else { e += de; body.push(`G1 X${x} Y${y} E${e.toFixed(5)}`); }
    };
    for (let l = 0; l < layers; l++) {
      const h = l === 0 ? s.firstLayerHeight : s.layerHeight;
      const z = +(s.firstLayerHeight + l * s.layerHeight).toFixed(3);
      body.push(`;LAYER:${l}`, `;Z:${z}`, `;HEIGHT:${h}`);
      if (l === 1) body.push("M106 S255"); else if (l === 0) body.push("M107");
      if (l === 2 && s.tempNozzle !== s.tempNozzleFirst) body.push(`M104 S${s.tempNozzle}`);
      body.push(`G0 Z${z} F600`);
      const unretract = s.relativeE ? `G1 E${s.retractDistance} F2400` : `G1 E${(e).toFixed(5)} F2400`;
      if (!s.relativeE) e -= s.retractDistance;
      body.push(s.relativeE ? `G1 E-${s.retractDistance} F2400` : `G1 E${e.toFixed(5)} F2400`, `G0 X${lo} Y${lo} F9000`, unretract);
      if (!s.relativeE) e += s.retractDistance;
      body.push(";TYPE:WALL-OUTER", `G1 F2400`);
      move(hi, lo, side, h); move(hi, hi, side, h); move(lo, hi, side, h); move(lo, lo, side, h);
      body.push(";TYPE:FILL");
      body.push(`G0 X${lo + 5} Y${lo + 5} F9000`);
      move(hi - 5, lo + 5, side - 10, h);
    }
    const maxZ = +(s.firstLayerHeight + (layers - 1) * s.layerHeight).toFixed(3);
    return [
      ";FLAVOR:Marlin", ";Generated by Penguin Slicer", `;LAYER_COUNT:${layers}`, `;FILAMENT_DIAMETER:${s.filamentDiameter}`, `;NOZZLE_DIAMETER:${s.nozzleDiameter}`,
      `;DENSITY:${s.density}`, `;COST_PER_KG:${s.costPerKg}`, `;BOUNDS:${lo},${lo},${hi},${hi},${maxZ}`, `;TIME:${timeS}`, `;FILAMENT_USED_MM:${total.toFixed(2)}`,
      `M140 S${s.tempBedFirst}`, `M104 S${s.tempNozzleFirst}`, `M190 S${s.tempBedFirst}`, `M109 S${s.tempNozzleFirst}`,
      ";START_GCODE", substitutePlaceholders(s.startGcode, s), ";END_OF_START_GCODE", s.relativeE ? "M83" : "M82", "G92 E0",
      ...body,
      ";END_GCODE", substitutePlaceholders(s.endGcode, s),
    ].join("\n") + "\n";
  };
  const timeS = parseGcode(build(0)).stats.timeS;
  return build(Math.round(timeS));
}

/** Failing check names of a verification. */
const failing = result => result.checks.filter(c => !c.ok).map(c => c.name);
/** Target object for a synthetic tube: 6 layers of 0.2 = 1.2 mm tall. */
const tubeObjects = height => [{name: "tube", triangles: extrudePolygonWithHoles(rectPolygon(90, 90, 110, 110), [], 0, height)}];

for (const [label, overrides] of [["relative E", {relativeE: true}], ["absolute E", {relativeE: false}], ["centred origin off, 0.1 layers", {layerHeight: 0.1, firstLayerHeight: 0.15}]]) {
  test(`verifyGcode accepts a valid file (${label})`, () => {
    const s = withDefaults(overrides);
    const text = synthGcode(overrides);
    const layers = 6;
    const result = verifyGcode(text, overrides, {objects: tubeObjects(s.firstLayerHeight + (layers - 1) * s.layerHeight)});
    assert.deepEqual(failing(result), [], JSON.stringify(result.checks.filter(c => !c.ok)));
    assert.ok(result.ok);
    assert.ok(result.checks.length >= 15);
    assert.ok(result.checks.every(c => typeof c.name === "string" && typeof c.detail === "string"));
  });
}

/** Applies a corruption to a valid file and returns the failing check names. */
function corrupt(edit, overrides = {}, objects = undefined) {
  const text = synthGcode(overrides);
  const broken = edit(text);
  assert.notEqual(broken, text, "the corruption changed nothing");
  return failing(verifyGcode(broken, overrides, {objects}));
}

test("verifyGcode: corrupted start code fails start-code only", () => {
  assert.deepEqual(corrupt(t => t.replace("\nG92 E0\nG1 Z5 F3000", "\nG1 Z5 F3000")), ["start-code"]);
});

test("verifyGcode: wrong placeholder substitution in the end code fails end-code only", () => {
  assert.deepEqual(corrupt(t => t.replace("G1 X0 Y220 F6000", "G1 X0 Y{bedY} F6000")), ["end-code"]);
  assert.deepEqual(corrupt(t => t.replace(/M84\s*$/, "M84\nM999\n")), ["end-code"]);
});

test("verifyGcode: wrong layer count header", () => {
  assert.deepEqual(corrupt(t => t.replace(";LAYER_COUNT:6", ";LAYER_COUNT:7")), ["layer-count-header"]);
});

test("verifyGcode: layer count differs from the objects' height", () => {
  const text = synthGcode();
  const result = verifyGcode(text, {}, {objects: tubeObjects(3)});
  assert.deepEqual(failing(result), ["layer-count-expected"]);
  assert.equal(expectedLayerCount(tubeObjects(1.2), withDefaults({})), 6);
  assert.equal(expectedLayerCount(tubeObjects(1.2), withDefaults({adhesion: "raft", raftLayers: 3})), 9);
});

test("verifyGcode: an extruding move at the wrong Z fails layer-z", () => {
  assert.deepEqual(corrupt(t => t.replace(/(;LAYER:3[^]*?)G1 X110 Y90/, "$1G1 Z0.95 X110 Y90")), ["layer-z"]);
});

test("verifyGcode: layer spacing that is not the layer height fails layer-z", () => {
  assert.deepEqual(corrupt(t => t.replace(";Z:0.8", ";Z:0.85")), ["layer-z"]);
});

test("verifyGcode: a move outside the bed fails bounds-in-bed and moves-in-bed (and the BOUNDS header)", () => {
  const names = corrupt(t => t.replace("G1 X110 Y110", "G1 X9999 Y110"));
  assert.ok(names.includes("bounds-in-bed") && names.includes("moves-in-bed"), names.join());
  assert.deepEqual(corrupt(t => t.replace("G0 X95 Y95 F9000", "G0 X-5 Y95 F9000\nG0 X95 Y95 F9000")), ["moves-in-bed"]);
});

test("verifyGcode: extrusion at Z 0 fails no-extrusion-at-z0", () => {
  const names = corrupt(t => t.replace("G0 Z0.2 F600", "G0 Z0 F600"));
  assert.ok(names.includes("no-extrusion-at-z0"), names.join());
});

test("verifyGcode: doubled E values fail the extrusion checks", () => {
  const names = corrupt(t => t.replace(/G1 X110 Y90 E([\d.]+)/g, (_, e) => `G1 X110 Y90 E${(Number(e) * 2).toFixed(5)}`));
  assert.ok(names.includes("extrusion-header"), names.join()); // the segment-volume check is derived from the same E values, so only the header can disagree
  assert.equal(names.includes("start-code"), false);
});

test("verifyGcode: a wrong temperature fails temperatures only", () => {
  assert.deepEqual(corrupt(t => t.replace("M109 S215", "M109 S999")), ["temperatures"]);
  assert.deepEqual(corrupt(t => t.replace("M104 S210", "M104 S1")), ["temperatures"]);
});

test("verifyGcode: missing M106 fails fan; fan on during the first layer fails fan", () => {
  assert.deepEqual(corrupt(t => t.replace("M106 S255\n", "")), ["fan"]);
  assert.deepEqual(corrupt(t => t.replace("M107\n", "M106 S255\n")), ["fan"]);
  assert.deepEqual(corrupt(t => t.replace("M106 S255", "M106 S999")), ["fan"]);
});

test("verifyGcode: a missing unretract fails retraction-pairing", () => {
  const names = corrupt(t => t.replace("G0 X90 Y90 F9000\nG1 E5 F2400\n", "G0 X90 Y90 F9000\n"));
  assert.ok(names.includes("retraction-pairing"), names.join());
  assert.equal(names.includes("start-code"), false);
});

test("verifyGcode: E mode in the file differs from the settings fails e-mode", () => {
  const names = corrupt(t => t.replace(";END_OF_START_GCODE\nM83", ";END_OF_START_GCODE\nM82"));
  assert.ok(names.includes("e-mode"), names.join());
  assert.deepEqual(failing(verifyGcode(synthGcode({relativeE: false}), {relativeE: true})).includes("e-mode"), true);
});

test("verifyGcode: wrong header and missing time", () => {
  assert.deepEqual(corrupt(t => t.replace(";FLAVOR:Marlin", ";FLAVOR:Klipper")), ["header"]);
  assert.deepEqual(corrupt(t => t.replace(/;BOUNDS:[^\n]*/, ";BOUNDS:1,2,3,4,5")), ["header"]);
  assert.deepEqual(corrupt(t => t.replace(/;TIME:\d+\n/, "")), ["time-estimate"]);
  assert.deepEqual(corrupt(t => t.replace(/;TIME:\d+/, ";TIME:99999")), ["time-estimate"]);
});

test("verifyGcode: unknown ;TYPE: name fails feature-types", () => {
  assert.deepEqual(corrupt(t => t.replace(";TYPE:FILL", ";TYPE:SPAGHETTI")), ["feature-types"]);
});

test("verifyGcode: missing marker lines and an empty file fail loudly (never pass)", () => {
  const names = corrupt(t => t.replace(";START_GCODE\n", ""));
  assert.ok(names.includes("start-code"));
  const empty = verifyGcode("", {});
  assert.equal(empty.ok, false);
  assert.ok(failing(empty).includes("start-code") && failing(empty).includes("layer-count-header"));
});

test("substitutePlaceholders and blockBetween", () => {
  assert.equal(substitutePlaceholders("G1 Y{bedY} {nope}", {bedY: 220}), "G1 Y220 {nope}");
  assert.deepEqual(blockBetween(";A\nx\ny\n;B\nz", ";A", ";B"), ["x", "y"]);
  assert.deepEqual(blockBetween("a\n;B\nz\n\n", ";B", null), ["z"]);
  assert.equal(blockBetween("a", ";B", null), null);
});
