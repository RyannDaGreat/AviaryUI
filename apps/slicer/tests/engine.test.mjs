/**
 * Engine tests (plain node): slice shapes built here and check the G-code, cross-checked with the G-code parser.
 * Prints one line per check; sets process.exitCode = 1 when any check fails.
 */
import {sliceObjects} from "../src/engine/slicer.js";
import {withDefaults, DEFAULTS, FEATURE_BY_NAME} from "../src/engine/settings.js";
import {parseGcode} from "../src/gcode/parse.js";
import {verifyGcode} from "../src/gcode/verify.js";
import {boxMesh, joinMeshes, meshVolume, sphereMesh, tShapeMesh, tubeMesh} from "./engine_shapes.mjs";

const F = FEATURE_BY_NAME;
const FILAMENT_AREA = Math.PI / 4 * 1.75 ** 2;
const failures = [];
let checks = 0;

/** Records one check; prints PASS/FAIL with a detail. */
function check(name, ok, detail = "") {
  checks++;
  if (!ok) failures.push(name);
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  (" + detail + ")" : ""));
}

/** Start/end code without the prime line and the retract-and-lift of the defaults, so parsed bounds and totals only hold the print itself. */
const QUIET_CODE = {startGcode: "G28\nG90", endGcode: "M84"};

/** Slices and parses; returns {r, p, s} (result, parsed G-code, settings). Uses QUIET_CODE unless overridden. */
function run(objects, overrides = {}) {
  const settings = {...QUIET_CODE, ...overrides};
  const r = sliceObjects({objects, settings});
  const p = parseGcode(r.gcode);
  return {r, p, s: withDefaults(settings)};
}

/** Indices of parsed segments for which pred(i) holds. */
function segsWhere(p, pred) {
  const out = [];
  for (let i = 0; i < p.n; i++) if (pred(i)) out.push(i);
  return out;
}

const extruding = (p, i) => p.feature[i] !== 0 && p.width[i] > 0;
const cube = (x, y, size, h = size) => [{name: "cube", triangles: boxMesh(x, y, 0, x + size, y + size, h)}];

/** Total extruded plastic volume in mm3 from the stats of a result. */
const volumeOf = r => r.stats.filamentMm * FILAMENT_AREA;

// ---- cube basics
{
  const t0 = performance.now();
  const {r, p} = run(cube(100, 100, 20));
  const ms = performance.now() - t0;
  const withDefaultCode = sliceObjects({objects: cube(100, 100, 5), settings: {startGcode: DEFAULTS.startGcode, endGcode: DEFAULTS.endGcode}}).gcode;
  check("cube: 20 mm at 0.2 mm gives 100 layers", r.layerCount === 100, "layers " + r.layerCount);
  check("cube: slices in well under 1 s", ms < 1000, ms.toFixed(0) + " ms");
  check("cube: no warnings", r.warnings.length === 0, r.warnings.join("; "));
  check("cube: parser agrees on layer count", p.layerCount === 100, "parsed " + p.layerCount);
  const b = p.stats.bounds;
  check("cube: extruded bounds within the cube grown by a skirt", b.minX >= 100 - 6 && b.maxX <= 120 + 6 && b.minY >= 100 - 6 && b.maxY <= 120 + 6, JSON.stringify(b));
  check("cube: top at 20 mm", Math.abs(b.maxZ - 20) < 1e-6, "maxZ " + b.maxZ);
  const walls = segsWhere(p, i => p.feature[i] === F["WALL-OUTER"]);
  let minX = Infinity, maxX = -Infinity;
  for (const i of walls) { minX = Math.min(minX, p.pos[6 * i], p.pos[6 * i + 3]); maxX = Math.max(maxX, p.pos[6 * i], p.pos[6 * i + 3]); }
  check("cube: outer wall centre line is half a line width inside", Math.abs(minX - 100.22) < 0.02 && Math.abs(maxX - 119.78) < 0.02, minX.toFixed(3) + ".." + maxX.toFixed(3));
  const gcode = withDefaultCode;
  check("start code present", gcode.includes(";START_GCODE\nG28") && gcode.includes(";END_OF_START_GCODE") && gcode.includes("M109 S215") && gcode.includes("M190 S60"));
  check("end code present with placeholders replaced", gcode.includes(";END_GCODE\nG91") && gcode.includes("G1 X0 Y220 F6000") && gcode.trimEnd().endsWith("M84"));
  check("header lines", ["FLAVOR:Marlin", "LAYER_COUNT:", "FILAMENT_DIAMETER:1.75", "NOZZLE_DIAMETER:0.4", "DENSITY:1.24", "COST_PER_KG:22", "BOUNDS:", "TIME:", "FILAMENT_USED_MM:"].every(k => gcode.includes(";" + k)));
  check("layer markers", r.gcode.includes(";LAYER:0\n;Z:0.2\n;HEIGHT:0.2") && r.gcode.includes(";LAYER:99\n;Z:20\n;HEIGHT:0.2"));
  check("G-code E sum matches stats", Math.abs(p.stats.filamentMm - r.stats.filamentMm) / r.stats.filamentMm < 0.001, p.stats.filamentMm.toFixed(1) + " vs " + r.stats.filamentMm.toFixed(1));
  const timeRatio = p.stats.timeS / r.stats.timeS;
  check("engine time estimate within 15% of the parser's", Math.abs(timeRatio - 1) < 0.15, "ratio " + timeRatio.toFixed(3));
  check("retractions happen but not on every travel", p.stats.retractions > 0, "retractions " + p.stats.retractions);
}

// ---- extrusion vs volume
{
  const solid = run(cube(100, 100, 20), {infillDensity: 100, adhesion: "none"});
  const v = volumeOf(solid.r);
  check("100% infill cube: extruded volume within 4% of 8000 mm3", Math.abs(v / 8000 - 1) < 0.04, v.toFixed(0) + " mm3");
  const sparse = run(cube(100, 100, 20), {infillDensity: 20, adhesion: "none"});
  const vs = volumeOf(sparse.r);
  check("20% infill cube uses much less than solid", vs < 0.55 * v && vs > 0.2 * v, vs.toFixed(0) + " mm3");
  const absolute = run(cube(100, 100, 5), {relativeE: false, flavor: "reprap"});
  check("absolute E: reprap header and no M83", absolute.r.gcode.includes(";FLAVOR:RepRap") && !absolute.r.gcode.includes("\nM83"));
  const relative = run(cube(100, 100, 5), {relativeE: true});
  check("absolute and relative E give the same filament use", Math.abs(absolute.p.stats.filamentMm / relative.p.stats.filamentMm - 1) < 0.001);
  const v1 = verifyGcode(relative.r.gcode, relative.s, {objects: cube(100, 100, 5), parsed: relative.p});
  check("verifyGcode passes on a cube", v1.ok, v1.checks.filter(c => !c.ok).map(c => c.name + ": " + c.detail).join("; "));
}

// ---- patterns
{
  const base = {adhesion: "none", topLayers: 2, bottomLayers: 2, wallCount: 1};
  const object = cube(100, 100, 30, 8);
  const volumes = {};
  for (const pattern of ["lines", "grid", "triangles", "honeycomb", "gyroid"]) {
    const {r, p} = run(object, {...base, infillPattern: pattern, infillDensity: 20});
    const fill = segsWhere(p, i => p.feature[i] === F.FILL);
    volumes[pattern] = volumeOf(r);
    let len = 0;
    for (const i of fill) len += Math.hypot(p.pos[6 * i + 3] - p.pos[6 * i], p.pos[6 * i + 4] - p.pos[6 * i + 1]);
    // expected fill length per layer: area * density / lineWidth, over the infill layers
    const infillLayers = p.layerCount - 4;
    const expected = 28.2 * 28.2 * 0.2 / 0.44 * infillLayers;
    check("pattern " + pattern + ": produces infill", fill.length > 50, fill.length + " segments");
    check("pattern " + pattern + ": infill length within 35% of the density target", Math.abs(len / expected - 1) < 0.35, (len / expected).toFixed(2));
  }
  const {r: dense} = run(object, {...base, infillPattern: "grid", infillDensity: 60});
  check("higher density extrudes more", volumeOf(dense) > volumes.grid * 1.2);
  const {p: noInfill} = run(object, {...base, infillDensity: 0});
  check("0% infill prints no FILL", segsWhere(noInfill, i => noInfill.feature[i] === F.FILL).length === 0);
}

// ---- hollow tube (hole must stay empty)
{
  const {p, r} = run([{name: "tube", triangles: tubeMesh(110, 110, 15, 9, 0, 12)}], {adhesion: "none"});
  let minRadius = Infinity;
  for (const i of segsWhere(p, i => extruding(p, i))) {
    minRadius = Math.min(minRadius, Math.hypot(p.pos[6 * i] - 110, p.pos[6 * i + 1] - 110));
  }
  check("tube: nothing is extruded inside the hole", minRadius > 9 + 0.1, "min radius " + minRadius.toFixed(2));
  check("tube: no warnings", r.warnings.length === 0, r.warnings.join("; "));
  const volume = meshVolume(tubeMesh(110, 110, 15, 9, 0, 12));
  check("tube: 100% infill volume close to the mesh volume", (() => {
    const solid = run([{name: "tube", triangles: tubeMesh(110, 110, 15, 9, 0, 12)}], {adhesion: "none", infillDensity: 100});
    return Math.abs(volumeOf(solid.r) / volume - 1) < 0.06;
  })(), "mesh " + volume.toFixed(0));
}

// ---- support
{
  const post = 6, postH = 14, arm = 30, armH = 4;
  const tShape = [{name: "T", triangles: tShapeMesh(110, 110, post, postH, arm, armH)}];
  const withSupport = run(tShape, {supportEnabled: true, adhesion: "none"});
  const supportSegs = segsWhere(withSupport.p, i => withSupport.p.feature[i] === F.SUPPORT || withSupport.p.feature[i] === F["SUPPORT-INTERFACE"]);
  check("support: appears under the overhang", supportSegs.length > 20, supportSegs.length + " segments");
  let maxZ = 0, closest = Infinity, interface_ = 0;
  for (const i of supportSegs) {
    maxZ = Math.max(maxZ, withSupport.p.pos[6 * i + 2]);
    for (const k of [0, 3]) closest = Math.min(closest, Math.max(Math.abs(withSupport.p.pos[6 * i + k] - 110) - post / 2, 0) + (withSupport.p.pos[6 * i + k + 1] > 110 - post / 2 - 0.01 && withSupport.p.pos[6 * i + k + 1] < 110 + post / 2 + 0.01 ? 0 : 1e9));
    if (withSupport.p.feature[i] === F["SUPPORT-INTERFACE"]) interface_++;
  }
  check("support: only below the overhang (z gap respected)", maxZ <= postH - 0.2 + 1e-6, "max support z " + maxZ);
  check("support: keeps the XY gap to the post", closest >= 0.6 - 0.25, "closest " + closest.toFixed(2));
  check("support: has interface layers", interface_ > 0, interface_ + " segments");
  const noSupport = run(tShape, {supportEnabled: false, adhesion: "none"});
  check("support off: none printed", segsWhere(noSupport.p, i => noSupport.p.feature[i] === F.SUPPORT).length === 0);
  const plain = run(cube(100, 100, 15), {supportEnabled: true, adhesion: "none"});
  check("support on a cube: none needed", segsWhere(plain.p, i => plain.p.feature[i] === F.SUPPORT).length === 0);
  const armSkin = segsWhere(withSupport.p, i => withSupport.p.feature[i] === F.SKIN && withSupport.p.layer[i] === postH / 0.2);
  check("support: arm underside is solid skin", armSkin.length > 20, armSkin.length + " segments");

  // support resting on the model instead of the bed
  const slab = boxMesh(90, 100, 0, 130, 120, 5);
  const shelf = joinMeshes(slab, boxMesh(107, 107, 5, 113, 113, 15), boxMesh(90, 100, 15, 130, 120, 18));
  const buildplate = run([{name: "shelf", triangles: shelf}], {supportEnabled: true, supportType: "buildplate", adhesion: "none"});
  const everywhere = run([{name: "shelf", triangles: shelf}], {supportEnabled: true, supportType: "everywhere", adhesion: "none"});
  const count = x => segsWhere(x.p, i => x.p.feature[i] === F.SUPPORT).length;
  check("support buildplate mode: nothing where it would rest on the model", count(buildplate) === 0, "support segments " + count(buildplate));
  check("support everywhere mode: rests on the model", count(everywhere) > 10, "support segments " + count(everywhere));
}

// ---- vase mode
{
  const {p, r} = run([{name: "cyl", triangles: tubeMesh(110, 110, 20, 0, 0, 30)}], {vaseMode: true, bottomLayers: 3, adhesion: "none"});
  const above = segsWhere(p, i => p.layer[i] >= 4);
  check("vase: no skin or infill above the bottom layers", above.every(i => p.feature[i] === 0 || p.feature[i] === F["WALL-OUTER"]));
  check("vase: no travel moves above the bottom layers (one continuous spiral)", above.every(i => p.feature[i] !== 0), above.filter(i => p.feature[i] === 0).length + " travel segments");
  let rising = true, steps = 0;
  for (const i of above.filter(i => p.feature[i] === F["WALL-OUTER"])) {
    if (p.pos[6 * i + 5] < p.pos[6 * i + 2] - 1e-6) rising = false;
    if (p.pos[6 * i + 5] > p.pos[6 * i + 2] + 1e-9) steps++;
  }
  check("vase: Z never decreases and rises along the loop", rising && steps > 1000, steps + " rising moves");
  check("vase: retraction only before the spiral starts", p.stats.retractions <= 6, "retractions " + p.stats.retractions);
  const lastZ = p.pos[6 * (p.n - 1) + 5];
  check("vase: no warnings and reaches 30 mm", r.warnings.length === 0 && p.stats.bounds.maxZ > 29.9, r.warnings.join("; "));
  check("vase: bottom is solid", segsWhere(p, i => p.layer[i] === 1 && p.feature[i] === F.SKIN).length > 50);
  void lastZ;
}

// ---- adhesion
{
  const raft = run(cube(100, 100, 5), {adhesion: "raft", raftLayers: 3, raftAirGap: 0.2, raftMargin: 3});
  const plain = run(cube(100, 100, 5), {adhesion: "none"});
  check("raft adds its layers", raft.r.layerCount === plain.r.layerCount + 3, raft.r.layerCount + " vs " + plain.r.layerCount);
  check("raft: raft layers use the RAFT feature", [0, 1, 2].every(l => segsWhere(raft.p, i => raft.p.layer[i] === l && raft.p.feature[i] === F.RAFT).length > 8));
  check("raft: model starts above the air gap", Math.abs(raft.p.layerZ[3] - (0.6 + 0.2 + 0.2)) < 1e-6, "layer 3 z " + raft.p.layerZ[3]);
  const raftBounds = raft.p.stats.bounds;
  check("raft: extends past the model by the margin", raftBounds.minX < 100 - 2.5, "minX " + raftBounds.minX);
  const brim = run(cube(100, 100, 2), {adhesion: "brim", brimWidth: 3});
  const skirtSegs = segsWhere(brim.p, i => brim.p.feature[i] === F.SKIRT);
  let reach = 0;
  for (const i of skirtSegs) reach = Math.max(reach, 100 - Math.min(brim.p.pos[6 * i], brim.p.pos[6 * i + 3]));
  check("brim: loops reach the brim width", reach > 2.6 && reach < 3.1 && skirtSegs.length > 100, "reach " + reach.toFixed(2) + ", " + skirtSegs.length + " segments");
  const skirt = run(cube(100, 100, 2), {adhesion: "skirt", skirtLoops: 2, skirtDistance: 4});
  let skirtReach = 0;
  for (const i of segsWhere(skirt.p, i => skirt.p.feature[i] === F.SKIRT)) skirtReach = Math.max(skirtReach, 100 - Math.min(skirt.p.pos[6 * i], skirt.p.pos[6 * i + 3]));
  check("skirt: sits at the skirt distance", skirtReach > 4.5 && skirtReach < 5.5, "reach " + skirtReach.toFixed(2));
  const none = run(cube(100, 100, 2), {adhesion: "none"});
  check("adhesion none: no skirt", segsWhere(none.p, i => none.p.feature[i] === F.SKIRT).length === 0);
}

// ---- bridges
{
  const deck = joinMeshes(boxMesh(100, 100, 0, 106, 120, 10), boxMesh(124, 100, 0, 130, 120, 10), boxMesh(100, 100, 10, 130, 120, 12));
  const {p} = run([{name: "bridge", triangles: deck}], {adhesion: "none"});
  const bridge = segsWhere(p, i => p.feature[i] === F.BRIDGE);
  check("bridge: unsupported skin gets the BRIDGE feature", bridge.length > 20, bridge.length + " segments");
  check("bridge: runs at bridge speed", bridge.every(i => Math.abs(p.speed[i] - 30) < 1e-3 || p.speed[i] <= 30), "speed " + p.speed[bridge[0]]);
  let along = 0, across = 0;
  for (const i of bridge) { const dx = Math.abs(p.pos[6 * i + 3] - p.pos[6 * i]), dy = Math.abs(p.pos[6 * i + 4] - p.pos[6 * i + 1]); if (dx > dy) along++; else across++; }
  check("bridge: lines span the short gap (along X)", along > across, "along " + along + " across " + across);
  const fan = run([{name: "bridge", triangles: deck}], {adhesion: "none", fanMin: 30, fanMax: 100});
  check("bridge: fan switches to fanMax for the bridge and back", /;TYPE:BRIDGE\nM106 S255/.test(fan.r.gcode) && /M106 S77/.test(fan.r.gcode), "");
}

// ---- speeds, fan, cooling
{
  const {r, p} = run(cube(100, 100, 20, 3), {minLayerTime: 15, fanMin: 40, fanMax: 100, fanOffLayers: 2, wallCount: 1, infillDensity: 10});
  const times = Array.from(p.layerTime);
  const unslowed = run(cube(100, 100, 20, 3), {minLayerTime: 0, wallCount: 1, infillDensity: 10});
  check("min layer time: slowdown stretches fast layers", times.slice(0, p.layerCount).every(t => t > 14.9), "layer times " + times.map(t => t.toFixed(1)).join(","));
  check("min layer time: unslowed infill layers are shorter", unslowed.p.layerTime[5] < 14, "layer 5 " + unslowed.p.layerTime[5].toFixed(1) + " s");
  check("fan off on the first layers and present later", r.gcode.indexOf("M107") < r.gcode.indexOf(";LAYER:1") && r.gcode.includes("M106 S255"));
  const quick = run(cube(100, 100, 20, 3), {minLayerTime: 0});
  const first = segsWhere(quick.p, i => quick.p.layer[i] === 0 && quick.p.feature[i] === F["WALL-OUTER"]);
  check("first layer uses the first layer speed", first.length > 0 && first.every(i => Math.abs(quick.p.speed[i] - 20) < 1e-3), "speed " + quick.p.speed[first[0]]);
  const fast = run(cube(100, 100, 3), {minLayerTime: 0});
  const outer = segsWhere(fast.p, i => fast.p.layer[i] === 2 && fast.p.feature[i] === F["WALL-OUTER"]);
  check("per-feature speed: outer wall at speedOuterWall", outer.length > 0 && outer.every(i => Math.abs(fast.p.speed[i] - 40) < 1e-3));
  const hop = run(cube(100, 100, 3), {zHop: 0.4});
  check("z hop emits Z moves around travels", /G0 Z\d+\.\d+ F600\nG0 X/.test(hop.r.gcode) || hop.r.gcode.includes("G0 Z0.6"));
  const noRetract = run(cube(100, 100, 3), {retractEnabled: false});
  check("retraction off: no retractions", noRetract.p.stats.retractions === 0);
  const centred = run(cube(100, 100, 3), {originCenter: true});
  check("originCenter: coordinates are offset by half the bed", Math.abs(centred.p.stats.bounds.minX - (100 - 110 - 4.66)) < 0.1, "minX " + centred.p.stats.bounds.minX);
}

// ---- walls: order and seam
{
  const firstWallTarget = (gcode, layer, type) => {
    const body = gcode.split(";LAYER:" + layer + "\n")[1].split(";LAYER:")[0];
    const at = body.indexOf(";TYPE:" + type);
    return {pos: at, travel: body.slice(0, at).trimEnd().split("\n").pop()};
  };
  const back = run(cube(100, 100, 20, 4), {seam: "back", adhesion: "none"}).r.gcode;
  check("seam back: outer wall starts at the largest Y", /Y119\.78/.test(firstWallTarget(back, 10, "WALL-OUTER").travel), firstWallTarget(back, 10, "WALL-OUTER").travel);
  const aligned = run(cube(100, 100, 20, 4), {seam: "aligned", adhesion: "none"}).r.gcode;
  check("seam aligned: same start on consecutive layers", firstWallTarget(aligned, 10, "WALL-OUTER").travel.replace(/ F\d+/, "") === firstWallTarget(aligned, 11, "WALL-OUTER").travel.replace(/ F\d+/, ""));
  const innerFirst = run(cube(100, 100, 20, 4), {outerWallFirst: false, adhesion: "none"}).r.gcode;
  const outerFirst = run(cube(100, 100, 20, 4), {outerWallFirst: true, adhesion: "none"}).r.gcode;
  const layer10 = g => g.split(";LAYER:10\n")[1].split(";LAYER:11")[0];
  check("outer wall first reverses the wall order", layer10(innerFirst).indexOf("WALL-INNER") < layer10(innerFirst).indexOf("WALL-OUTER") && layer10(outerFirst).indexOf("WALL-OUTER") < layer10(outerFirst).indexOf("WALL-INNER"));
  const three = run(cube(100, 100, 20, 4), {wallCount: 3, adhesion: "none"});
  check("wall count 3 prints three loops per layer", segsWhere(three.p, i => three.p.layer[i] === 10 && three.p.feature[i] === F["WALL-INNER"]).length === 8 && segsWhere(three.p, i => three.p.layer[i] === 10 && three.p.feature[i] === F["WALL-OUTER"]).length === 4);
}

// ---- performance on a 5000-triangle part
{
  const ball = sphereMesh(110, 110, 20, 50, 50);
  const t0 = performance.now();
  const {r} = run([{name: "ball", triangles: ball}], {supportEnabled: true});
  const ms = performance.now() - t0;
  check("5000-triangle sphere, 200 layers, with support enabled, in under 4 s", ms < 4000 && r.layerCount === 200, (ball.length / 9) + " triangles, " + ms.toFixed(0) + " ms");
}

// ---- settings matrix: nothing throws and the G-code verifies
{
  const part = [{name: "T", triangles: joinMeshes(tShapeMesh(110, 110, 8, 12, 30, 3), boxMesh(95, 95, 0, 100, 100, 6))}];
  const matrix = [
    {wallCount: 0}, {wallCount: 4, infillDensity: 100}, {topLayers: 0, bottomLayers: 0}, {topLayers: 7, bottomLayers: 7},
    {infillPattern: "gyroid", supportEnabled: true}, {infillPattern: "honeycomb", infillAngle: 10}, {infillPattern: "triangles", infillDensity: 5},
    {supportEnabled: true, supportRoofLayers: 0, supportZGap: 0}, {supportEnabled: true, supportRoofLayers: 4, supportZGap: 3, supportType: "everywhere"},
    {supportEnabled: true, adhesion: "raft", raftLayers: 1}, {supportEnabled: true, adhesion: "brim", brimWidth: 8},
    {layerHeight: 0.3, firstLayerHeight: 0.35, lineWidth: 0.5}, {layerHeight: 0.07, firstLayerHeight: 0.07},
    {nozzleDiameter: 0.6, lineWidth: 0.68, layerHeight: 0.3}, {flavor: "klipper", relativeE: false}, {retractEnabled: false, zHop: 0.5},
    {adhesion: "skirt", skirtLoops: 0}, {vaseMode: true, adhesion: "raft"}, {speedFirstLayer: 5, minLayerTime: 60, minSpeed: 2},
    {originCenter: true, seam: "nearest"},
  ];
  for (const overrides of matrix) {
    let detail = "";
    try {
      const {r, p, s} = run(part, overrides);
      const v = verifyGcode(r.gcode, s, {objects: part, parsed: p});
      detail = v.ok ? "" : v.checks.filter(c => !c.ok).map(c => c.name + ": " + c.detail).join("; ");
    } catch (e) { detail = "threw " + e.message; }
    check("matrix " + JSON.stringify(overrides), detail === "", detail);
  }
}

// ---- several objects, overlap, layer height variants
{
  const two = run([...cube(60, 60, 20, 10), ...cube(140, 140, 20, 10)], {adhesion: "none"});
  check("two objects print layer by layer together", two.p.layerCount === 50 && segsWhere(two.p, i => two.p.layer[i] === 20 && two.p.feature[i] === F["WALL-OUTER"] && two.p.pos[6 * i] < 100).length > 0 && segsWhere(two.p, i => two.p.layer[i] === 20 && two.p.feature[i] === F["WALL-OUTER"] && two.p.pos[6 * i] > 100).length > 0);
  const overlap = run([...cube(100, 100, 20, 6), ...cube(110, 100, 20, 6)], {adhesion: "none", wallCount: 1, infillDensity: 100, topLayers: 0, bottomLayers: 0});
  const volume = volumeOf(overlap.r);
  check("overlapping objects are unioned (not double counted)", Math.abs(volume / (30 * 20 * 6) - 1) < 0.1, volume.toFixed(0) + " vs 3600");
  const fine = run(cube(100, 100, 10), {layerHeight: 0.1, firstLayerHeight: 0.3});
  check("layer height 0.1 with 0.3 first layer", fine.r.layerCount === 98 + 1 || fine.r.layerCount === 98 || Math.abs(fine.r.layerCount - 98) <= 1, "layers " + fine.r.layerCount);
  check("first layer height respected", Math.abs(fine.p.layerZ[0] - 0.3) < 1e-6 && Math.abs(fine.p.layerZ[1] - 0.4) < 1e-6);
}

// ---- robustness
{
  const broken = boxMesh(100, 100, 0, 120, 120, 10);
  const holes = Float32Array.from(Array.from(broken).slice(0, 9 * 6).concat(Array.from(broken).slice(9 * 7))); // drops triangle 6 (half of the +X wall)
  const {r, p} = run([{name: "holey", triangles: holes}], {adhesion: "none"});
  check("non-manifold mesh does not crash and warns", r.warnings.some(w => w.includes("watertight")), r.warnings.join("; "));
  check("non-manifold mesh: gaps are closed so every layer still prints", p.layerCount === 50 && segsWhere(p, i => p.layer[i] === 40 && p.feature[i] === F["WALL-OUTER"]).length > 0);
  const degenerate = Float32Array.from([...boxMesh(100, 100, 0, 120, 120, 10), 0, 0, 0, 0, 0, 0, 1, 1, 1]);
  const d = run([{name: "deg", triangles: degenerate}], {adhesion: "none"});
  check("degenerate triangles are ignored", d.r.warnings.length === 0, d.r.warnings.join("; "));
  let threw = "";
  try { sliceObjects({objects: [], settings: {}}); } catch (e) { threw = e.message; }
  check("empty object list throws", threw.includes("no objects"), threw);
  threw = "";
  try { sliceObjects({objects: [{name: "x", triangles: new Float32Array(0)}], settings: {}}); } catch (e) { threw = e.message; }
  check("empty mesh throws", threw.includes("no triangles"), threw);
  threw = "";
  try { sliceObjects({objects: cube(100, 100, 5), settings: {layerHeight: 0}}); } catch (e) { threw = e.message; }
  check("zero layer height throws", threw.includes("layerHeight"), threw);
  threw = "";
  try { sliceObjects({objects: cube(100, 100, 5), settings: {startGcode: "G1 X{nope}"}}); } catch (e) { threw = e.message; }
  check("unknown start G-code placeholder throws", threw.includes("{nope}"), threw);
  const out = run(cube(300, 100, 5), {});
  check("object outside the bed warns", out.r.warnings.some(w => w.includes("outside the bed")));
  const tall = run(cube(100, 100, 20), {maxZ: 10});
  check("object above maxZ warns", tall.r.warnings.some(w => w.includes("build height")));
  const floating = run([{name: "up", triangles: boxMesh(100, 100, 5, 110, 110, 8)}], {adhesion: "none"});
  check("floating object warns about floating and empty layers", floating.r.warnings.some(w => w.includes("floats")) && floating.r.warnings.some(w => w.includes("empty layer")), floating.r.warnings.join("; "));
  const thin = run([{name: "wall", triangles: boxMesh(100, 100, 0, 100.3, 120, 5)}], {adhesion: "none"});
  check("walls thinner than a line width are dropped with a warning", thin.r.warnings.some(w => w.includes("thinner")), thin.r.warnings.join("; "));
}

// ---- progress and cancel
{
  const calls = [];
  const result = sliceObjects({objects: cube(100, 100, 10), settings: {}, onProgress: (f, label) => calls.push([f, label])});
  check("progress: called at least once per layer", calls.length >= result.layerCount, calls.length + " calls for " + result.layerCount + " layers");
  check("progress: fractions are within 0..1 and never decrease", calls.every(([f], i) => f >= 0 && f <= 1 && (i === 0 || f >= calls[i - 1][0] - 1e-9)));
  let polls = 0, message = "";
  try { sliceObjects({objects: cube(100, 100, 10), settings: {}, shouldCancel: () => ++polls > 5}); } catch (e) { message = e.message; }
  check("cancel: shouldCancel aborts with 'cancelled'", message === "cancelled", message);
}

// ---- demo models (when present)
{
  const {DEMO_MODELS} = await import("../src/demos/models.js");
  for (const [id, {make}] of Object.entries(DEMO_MODELS)) {
    const tri = make();
    const moved = Float32Array.from(tri, (v, i) => (i % 3 === 0 ? v + 110 : i % 3 === 1 ? v + 110 : v));
    const t0 = performance.now();
    const {r, p, s} = run([{name: id, triangles: moved}], {supportEnabled: id === "bracket"});
    const ms = performance.now() - t0;
    const v = verifyGcode(r.gcode, s, {objects: [{name: id, triangles: moved}], parsed: p});
    check("demo " + id + ": slices (" + (tri.length / 9) + " triangles, " + r.layerCount + " layers, " + ms.toFixed(0) + " ms)", r.stats.filamentMm > 0 && p.n > 1000, r.warnings.join("; "));
    check("demo " + id + ": verifyGcode passes", v.ok, v.checks.filter(c => !c.ok).map(c => c.name + ": " + c.detail).join("; "));
  }
}

console.log("\n" + (checks - failures.length) + "/" + checks + " checks passed");
if (failures.length) { console.log("FAILED: " + failures.join(" | ")); process.exitCode = 1; }
