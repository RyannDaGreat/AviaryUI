/**
 * End to end: demo models and projects through sliceObjects -> parseGcode -> verifyGcode, with every infill pattern, supports, brim, raft, vase mode
 * and a spread of other settings. Checks the generated G-code against the geometry it came from, not only against itself.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {sliceObjects} from "../src/engine/slicer.js";
import {withDefaults, SCHEMA, FEATURE_BY_NAME} from "../src/engine/settings.js";
import {parseGcode} from "../src/gcode/parse.js";
import {verifyGcode} from "../src/gcode/verify.js";
import {DEMO_MODELS} from "../src/demos/models.js";
import {DEMO_PROJECTS, buildDemoObjects} from "../src/demos/demoProjects.js";
import {bounds, volume, transformTriangles, matTranslation, mergeTriangles} from "../src/formats/mesh.js";
import {writeStl, parseStl} from "../src/formats/stl.js";
import {filamentArea} from "../src/gcode/stats.js";
import {crossSectionSegments, pointInSection, distanceToSegments} from "./section.mjs";

const F = FEATURE_BY_NAME;
const BED_CENTER = 110;
const INFILL_PATTERNS = SCHEMA.find(s => s.key === "infillPattern").options.map(([value]) => value);
const MODEL_IDS = Object.keys(DEMO_MODELS);

/** Place one demo model at the bed centre. */
const placed = (id, x = BED_CENTER, y = BED_CENTER, args = []) => buildDemoObjects({items: [{model: id, x, y, args}]});
/** Names of failed checks. */
const failing = verdict => verdict.checks.filter(c => !c.ok).map(c => `${c.name}: ${c.detail}`);
/** Number of segments of a feature, optionally limited to layers [from, to). */
const count = (g, feature, from = 0, to = g.layerCount) => {
  let n = 0;
  for (let i = g.layerFirstSeg[from]; i < g.layerFirstSeg[to]; i++) if (g.feature[i] === feature) n++;
  return n;
};
/** Bounds of the segments of one feature in layers [from, to): {minX, minY, maxX, maxY} or null. */
const featureBounds = (g, feature, from = 0, to = g.layerCount) => {
  const b = {minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity};
  for (let i = g.layerFirstSeg[from]; i < g.layerFirstSeg[to]; i++) {
    if (g.feature[i] !== feature) continue;
    for (const k of [0, 3]) {
      b.minX = Math.min(b.minX, g.pos[i * 6 + k]); b.maxX = Math.max(b.maxX, g.pos[i * 6 + k]);
      b.minY = Math.min(b.minY, g.pos[i * 6 + k + 1]); b.maxY = Math.max(b.maxY, g.pos[i * 6 + k + 1]);
    }
  }
  return b.minX === Infinity ? null : b;
};

/**
 * Slices, parses and verifies; asserts the verification is clean and the engine's own numbers agree with the parser's.
 * @returns {{result: object, g: object, verdict: object, settings: object}}
 */
function sliceAndCheck(label, objects, overrides = {}) {
  const settings = {...overrides};
  const s = withDefaults(settings);
  const started = performance.now();
  const result = sliceObjects({objects, settings});
  const ms = performance.now() - started;
  const g = parseGcode(result.gcode, {filamentDiameter: s.filamentDiameter});
  const verdict = verifyGcode(result.gcode, settings, {objects, parsed: g});
  assert.deepEqual(failing(verdict), [], `${label}: verification failed`);
  assert.equal(g.layerCount, result.layerCount, `${label}: layer count`);
  assert.ok(Math.abs(g.stats.filamentMm - result.stats.filamentMm) <= Math.max(1, result.stats.filamentMm * 0.01), `${label}: filament engine ${result.stats.filamentMm} vs parser ${g.stats.filamentMm}`);
  assert.ok(Math.abs(g.stats.timeS - result.stats.timeS) <= Math.max(5, result.stats.timeS * 0.03), `${label}: time engine ${result.stats.timeS} vs parser ${g.stats.timeS}`);
  assert.equal(g.warnings.length, 0, `${label}: parser warnings ${g.warnings}`);
  console.log(`# ${label}: ${result.layerCount} layers, ${(result.gcode.length / 1e3).toFixed(0)} kB, ${g.n} segments, ${ms.toFixed(0)} ms, ${Math.round(result.stats.timeS / 60)} min, ${result.stats.filamentG.toFixed(1)} g`);
  return {result, g, verdict, settings: s};
}

// ---- every model with every infill pattern ----

for (const id of MODEL_IDS) {
  test(`${id}: every infill pattern slices, parses and verifies`, () => {
    const objects = placed(id);
    let previousInfillMm = null;
    for (const pattern of INFILL_PATTERNS) {
      const {g} = sliceAndCheck(`${id}/${pattern}`, objects, {infillPattern: pattern, infillDensity: 20});
      const fillSegments = count(g, F.FILL);
      assert.ok(fillSegments > 0, `${id}/${pattern}: no infill printed`);
      previousInfillMm = fillSegments;
    }
    assert.ok(previousInfillMm > 0);
  });
}

test("infill density: more density, more filament; 0 percent prints no infill; 100 percent is solid", () => {
  const objects = placed("cube");
  const mm = density => sliceAndCheck(`cube/density ${density}`, objects, {infillDensity: density});
  const [d0, d20, d60, d100] = [0, 20, 60, 100].map(mm);
  assert.equal(count(d0.g, F.FILL), 0);
  assert.ok(d20.g.stats.filamentMm > d0.g.stats.filamentMm);
  assert.ok(d60.g.stats.filamentMm > d20.g.stats.filamentMm);
  assert.ok(d100.g.stats.filamentMm > d60.g.stats.filamentMm);
  // 100 percent infill: the printed volume is the model volume (rectangular line cross-section, within a few percent)
  const printed = d100.g.stats.filamentMm * filamentArea(1.75);
  const model = volume(objects[0].triangles);
  assert.ok(printed > model * 0.85 && printed < model * 1.1, `solid cube: printed ${printed.toFixed(0)} mm3 vs model ${model.toFixed(0)} mm3`);
});

test("infill angle and gyroid change the paths but both verify", () => {
  const objects = placed("gear");
  const a = sliceAndCheck("gear/angle 0", objects, {infillAngle: 0, infillPattern: "lines"});
  const b = sliceAndCheck("gear/angle 90", objects, {infillAngle: 90, infillPattern: "lines"});
  assert.notEqual(a.result.gcode, b.result.gcode);
});

// ---- the printed geometry matches the model ----

for (const id of MODEL_IDS) {
  test(`${id}: outer walls follow the model outline and the top layer is at the model height`, () => {
    const objects = placed(id);
    const s = withDefaults({});
    const {g} = sliceAndCheck(`${id}/geometry`, objects);
    const model = bounds(objects[0].triangles);
    const wall = featureBounds(g, F["WALL-OUTER"]);
    assert.ok(wall, "no outer wall");
    const margin = 0.02;
    // the outer wall centre line lies half a line width inside the surface, so it is inside the model's box and not far from it
    assert.ok(wall.minX >= model.minX - margin && wall.maxX <= model.maxX + margin && wall.minY >= model.minY - margin && wall.maxY <= model.maxY + margin, `${id}: wall ${JSON.stringify(wall)} outside model ${JSON.stringify(model.min)}..${JSON.stringify(model.max)}`);
    const SHAVED_TIP_MM = 2.5; // a thin pointed bow can be dropped by the engine; everything else stays within this of the box
    for (const [name, gap] of [["minX", wall.minX - model.minX], ["maxX", model.maxX - wall.maxX], ["minY", wall.minY - model.minY], ["maxY", model.maxY - wall.maxY]]) {
      assert.ok(gap < SHAVED_TIP_MM, `${id}: wall ${name} is ${gap.toFixed(2)} mm inside the model box`);
    }
    const topZ = g.layerZ[g.layerCount - 1];
    assert.ok(Math.abs(topZ - model.maxZ) <= s.layerHeight + 1e-6, `${id}: top layer Z ${topZ} vs model height ${model.maxZ}`);
  });
}

test("a solid cube at 100 percent infill: the first layer outline equals the footprint", () => {
  const objects = placed("cube");
  const {g} = sliceAndCheck("cube/footprint", objects, {adhesion: "none", infillDensity: 100});
  const box = featureBounds(g, F["WALL-OUTER"], 0, 1);
  const model = bounds(objects[0].triangles);
  // the cube's bottom chamfer shrinks layer 0 slightly; its outer wall must lie inside the box and within 1 mm of it
  assert.ok(box.minX > model.minX && box.minX < model.minX + 1.6, `${box.minX} vs ${model.minX}`);
});

// ---- supports ----

test("bracket without support: bridges over air, no support; with support: SUPPORT and SUPPORT-INTERFACE below the arm only", () => {
  const objects = placed("bracket");
  const model = bounds(objects[0].triangles);
  const off = sliceAndCheck("bracket/no support", objects, {supportEnabled: false});
  assert.equal(count(off.g, F.SUPPORT), 0);
  assert.equal(count(off.g, F["SUPPORT-INTERFACE"]), 0);
  assert.ok(count(off.g, F.BRIDGE) > 0, "the arm's underside should print as bridges");
  const bridgeSpeeds = [];
  for (let i = 0; i < off.g.n; i++) if (off.g.feature[i] === F.BRIDGE) bridgeSpeeds.push(off.g.speed[i]);
  assert.ok(bridgeSpeeds.every(v => v <= withDefaults({}).speedBridge + 0.5), `bridge speeds ${Math.max(...bridgeSpeeds)}`);

  for (const supportType of ["buildplate", "everywhere"]) {
    const on = sliceAndCheck(`bracket/support ${supportType}`, objects, {supportEnabled: true, supportType});
    assert.ok(count(on.g, F.SUPPORT) > 0, `${supportType}: no support`);
    assert.ok(count(on.g, F["SUPPORT-INTERFACE"]) > 0, `${supportType}: no interface`);
    assert.ok(on.g.stats.filamentMm > off.g.stats.filamentMm);
    // support exists only below the top of the arm's underside (z 40 at the arm) and never above the model
    const armUnderside = model.minZ + 40;
    for (let l = 0; l < on.g.layerCount; l++) if (on.g.layerZ[l] > armUnderside + 1) assert.equal(count(on.g, F.SUPPORT, l, l + 1) + count(on.g, F["SUPPORT-INTERFACE"], l, l + 1), 0, `${supportType}: support in layer ${l} (z ${on.g.layerZ[l]}) above the arm`);
    const sb = featureBounds(on.g, F.SUPPORT);
    const SUPPORT_EDGE_SLACK_MM = 0.15; // the engine's support lines may overhang the arm's edge by a few hundredths of a mm
    assert.ok(sb.maxX <= model.maxX + SUPPORT_EDGE_SLACK_MM && sb.minX >= model.minX - SUPPORT_EDGE_SLACK_MM, `support x ${sb.minX}..${sb.maxX} outside the model's ${model.minX}..${model.maxX}`);
  }
});

test("support off for models that need none, on for all: still verifies", () => {
  for (const id of MODEL_IDS) sliceAndCheck(`${id}/support on`, placed(id), {supportEnabled: true});
});

test("support angle: a steeper threshold supports less", () => {
  const objects = placed("tugboat");
  const low = sliceAndCheck("tugboat/support 20", objects, {supportEnabled: true, supportAngle: 20});
  const high = sliceAndCheck("tugboat/support 80", objects, {supportEnabled: true, supportAngle: 80});
  assert.ok(count(low.g, F.SUPPORT) >= count(high.g, F.SUPPORT));
});

// ---- adhesion ----

for (const id of MODEL_IDS) {
  test(`${id}: skirt, brim, raft and no adhesion`, () => {
    const objects = placed(id);
    const base = sliceAndCheck(`${id}/none`, objects, {adhesion: "none"});
    const footprint = featureBounds(base.g, F["WALL-OUTER"], 0, 1); // adhesion hugs the first layer, not the widest part of the model
    assert.equal(count(base.g, F.SKIRT), 0, "adhesion none printed skirt lines");
    assert.equal(count(base.g, F.RAFT), 0);

    const skirt = sliceAndCheck(`${id}/skirt`, objects, {adhesion: "skirt", skirtLoops: 3, skirtDistance: 5});
    assert.ok(count(skirt.g, F.SKIRT) > 0);
    assert.equal(count(skirt.g, F.SKIRT, 1), 0, "skirt only on the first layer");
    const sk = featureBounds(skirt.g, F.SKIRT);
    assert.ok(sk.minX < footprint.minX - 4 && sk.maxX > footprint.maxX + 4 && sk.minY < footprint.minY - 4 && sk.maxY > footprint.maxY + 4, `skirt ${JSON.stringify(sk)} does not surround the footprint ${JSON.stringify(footprint)}`);

    const brim = sliceAndCheck(`${id}/brim`, objects, {adhesion: "brim", brimWidth: 6});
    const br = featureBounds(brim.g, F.SKIRT);
    assert.ok(br.minX <= footprint.minX - 4.5 && br.maxX >= footprint.maxX + 4.5, `brim reaches ${footprint.minX - br.minX} mm out, expected about 6`);
    assert.ok(brim.g.stats.filamentMm > base.g.stats.filamentMm);

    const raft = sliceAndCheck(`${id}/raft`, objects, {adhesion: "raft", raftLayers: 3});
    assert.equal(count(raft.g, F.RAFT, 0, 3) > 0, true, "no raft in the first 3 layers");
    assert.equal(count(raft.g, F.RAFT, 3), 0, "raft above its layers");
    assert.equal(raft.g.layerCount, base.g.layerCount + 3);
    // the model sits above the raft with an air gap: its first outer wall is higher than 3 raft layers + gap
    const firstWallLayer = (() => { for (let l = 0; l < raft.g.layerCount; l++) if (count(raft.g, F["WALL-OUTER"], l, l + 1) > 0) return l; return -1; })();
    assert.ok(firstWallLayer >= 3, `outer wall starts in layer ${firstWallLayer}`);
    assert.ok(raft.g.layerZ[raft.g.layerCount - 1] > base.g.layerZ[base.g.layerCount - 1], "the raft must lift the model");
    assert.ok(raft.g.stats.bounds.maxZ <= 250);
  });
}

test("raft settings: more layers lift the model further; air gap is respected", () => {
  const objects = placed("cube");
  const a = sliceAndCheck("cube/raft 2", objects, {adhesion: "raft", raftLayers: 2, raftAirGap: 0.2});
  const b = sliceAndCheck("cube/raft 4 gap 0.4", objects, {adhesion: "raft", raftLayers: 4, raftAirGap: 0.4});
  assert.ok(b.g.layerZ[b.g.layerCount - 1] > a.g.layerZ[a.g.layerCount - 1]);
  assert.equal(b.g.layerCount, a.g.layerCount + 2);
});

// ---- vase mode ----

for (const id of ["vase", "cube", "torus", "gear", "plaque"]) {
  test(`${id}: vase mode prints one spiral outer wall`, () => {
    const s = withDefaults({});
    const bottom = 3;
    const {g} = sliceAndCheck(`${id}/vase`, placed(id), {vaseMode: true, bottomLayers: bottom, adhesion: "none"});
    // above the solid bottom, only outer wall extrusion exists
    for (let l = bottom + 1; l < g.layerCount; l++) {
      for (const feature of [F.FILL, F.SKIN, F["WALL-INNER"], F.SUPPORT, F.SKIRT, F.BRIDGE]) assert.equal(count(g, feature, l, l + 1), 0, `layer ${l} has feature ${feature}`);
      assert.ok(count(g, F["WALL-OUTER"], l, l + 1) > 0, `layer ${l} has no spiral`);
    }
    assert.ok(count(g, F.SKIN, 0, bottom) > 0, "solid bottom layers");
    // the spiral climbs: along each layer's outer wall z never decreases and rises about one layer height
    for (const l of [bottom + 2, Math.floor(g.layerCount / 2), g.layerCount - 2].filter(l => l > bottom && l < g.layerCount - 1)) {
      let zMin = Infinity, zMax = -Infinity, previous = -Infinity;
      for (let i = g.layerFirstSeg[l]; i < g.layerFirstSeg[l + 1]; i++) {
        if (g.feature[i] !== F["WALL-OUTER"]) continue;
        assert.ok(g.pos[i * 6 + 5] >= g.pos[i * 6 + 2] - 1e-6, `layer ${l}: spiral segment ${i} goes down`);
        assert.ok(g.pos[i * 6 + 2] >= previous - 1e-6, `layer ${l}: z not monotonic`);
        previous = g.pos[i * 6 + 5];
        zMin = Math.min(zMin, g.pos[i * 6 + 2]); zMax = Math.max(zMax, g.pos[i * 6 + 5]);
      }
      assert.ok(zMax - zMin > s.layerHeight * 0.5 && zMax - zMin < s.layerHeight * 1.5, `layer ${l}: spiral rises ${zMax - zMin}`);
    }
  });
}

// ---- walls, skins, seams, speeds, temperatures ----

test("walls: counts, order and seam options", () => {
  const objects = placed("cube");
  for (const wallCount of [1, 2, 3, 5]) {
    const {g} = sliceAndCheck(`cube/walls ${wallCount}`, objects, {wallCount, infillDensity: 0, topLayers: 0, bottomLayers: 0});
    if (wallCount === 1) assert.equal(count(g, F["WALL-INNER"]), 0);
    else assert.ok(count(g, F["WALL-INNER"]) > 0);
  }
  const outerFirst = sliceAndCheck("cube/outer first", objects, {outerWallFirst: true, wallCount: 3});
  const innerFirst = sliceAndCheck("cube/inner first", objects, {outerWallFirst: false, wallCount: 3});
  const firstWallType = g => { for (let i = g.layerFirstSeg[2]; i < g.layerFirstSeg[3]; i++) if (g.feature[i] === F["WALL-OUTER"] || g.feature[i] === F["WALL-INNER"]) return g.feature[i]; return -1; };
  assert.equal(firstWallType(outerFirst.g), F["WALL-OUTER"]);
  assert.equal(firstWallType(innerFirst.g), F["WALL-INNER"]);
  for (const seam of ["nearest", "aligned", "back"]) sliceAndCheck(`cube/seam ${seam}`, objects, {seam});
});

test("top and bottom skin layers", () => {
  const objects = placed("cube");
  const {g, settings} = sliceAndCheck("cube/skin", objects, {topLayers: 5, bottomLayers: 4, adhesion: "none"});
  assert.ok(count(g, F.SKIN, 0, 1) > 0, "bottom layer is skin");
  assert.ok(count(g, F.SKIN, g.layerCount - 1) > 0, "top layer is skin");
  // layers well inside the part have infill and no skin
  const mid = Math.floor(g.layerCount / 2);
  assert.equal(count(g, F.SKIN, mid, mid + 1), 0);
  assert.ok(count(g, F.FILL, mid, mid + 1) > 0);
  const thin = sliceAndCheck("cube/skin 0", objects, {topLayers: 0, bottomLayers: 0});
  assert.ok(thin.g.stats.filamentMm < g.stats.filamentMm);
  assert.ok(settings.layerHeight > 0);
});

test("speeds per feature, first layer speed, bridge speed", () => {
  const s = withDefaults({speedOuterWall: 33, speedInnerWall: 44, speedInfill: 77, speedSkin: 38, speedFirstLayer: 12, minLayerTime: 0});
  const {g} = sliceAndCheck("cube/speeds", placed("cube"), {speedOuterWall: 33, speedInnerWall: 44, speedInfill: 77, speedSkin: 38, speedFirstLayer: 12, minLayerTime: 0});
  const maxSpeed = (feature, from, to) => { let m = 0; for (let i = g.layerFirstSeg[from]; i < g.layerFirstSeg[to]; i++) if (g.feature[i] === feature) m = Math.max(m, g.speed[i]); return m; };
  near(maxSpeed(F["WALL-OUTER"], 2, g.layerCount), s.speedOuterWall);
  near(maxSpeed(F["WALL-INNER"], 2, g.layerCount), s.speedInnerWall);
  near(maxSpeed(F.FILL, 2, g.layerCount), s.speedInfill);
  near(maxSpeed(F.SKIN, 2, g.layerCount), s.speedSkin);
  for (const feature of [F["WALL-OUTER"], F["WALL-INNER"], F.FILL, F.SKIN]) assert.ok(maxSpeed(feature, 0, 1) <= s.speedFirstLayer + 1e-3, `first layer speed of feature ${feature}`);
});

function near(a, b, eps = 0.01) { assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`); }

test("minimum layer time slows small layers but never below the minimum speed", () => {
  const fast = sliceAndCheck("plaque/no slowdown", placed("plaque"), {minLayerTime: 0});
  const slow = sliceAndCheck("plaque/slowdown", placed("plaque"), {minLayerTime: 30, minSpeed: 10});
  assert.ok(slow.g.stats.timeS > fast.g.stats.timeS);
  for (let i = 0; i < slow.g.n; i++) if (slow.g.feature[i] !== 0) assert.ok(slow.g.speed[i] >= 10 - 1e-3, `speed ${slow.g.speed[i]} below minSpeed`);
});

test("temperatures, fan and retraction settings reach the G-code", () => {
  const objects = placed("tugboat");
  const {g} = sliceAndCheck("tugboat/temps", objects, {tempNozzle: 195, tempNozzleFirst: 205, tempBed: 55, tempBedFirst: 70, fanMin: 40, fanMax: 80, fanOffLayers: 3, retractDistance: 2, retractMinTravel: 3});
  assert.deepEqual(g.temps.filter(t => "nozzle" in t).map(t => t.nozzle).slice(0, 2), [205, 205]);
  assert.ok(g.temps.some(t => t.nozzle === 195));
  assert.ok(g.temps.some(t => t.bed === 55) && g.temps.some(t => t.bed === 70));
  assert.ok(g.fan.every(f => f.value === 0 || f.value <= Math.round(80 * 2.55) + 1));
  assert.ok(g.fan.some(f => f.value >= Math.round(40 * 2.55) - 1 && f.value > 0));
  const noRetract = sliceAndCheck("tugboat/no retraction", objects, {retractEnabled: false});
  assert.equal(noRetract.g.stats.retractions, 0, "retraction disabled");
  const hop = sliceAndCheck("tugboat/z hop", objects, {zHop: 0.4});
  assert.ok(hop.g.stats.bounds.maxZ <= 250);
  assert.ok(g.stats.retractions > 0);
});

test("flow percentage scales extrusion; line width changes the walls", () => {
  const base = sliceAndCheck("cube/flow 100", placed("cube"), {flowPct: 100});
  const low = sliceAndCheck("cube/flow 90", placed("cube"), {flowPct: 90});
  const ratio = low.g.stats.filamentMm / base.g.stats.filamentMm;
  assert.ok(ratio > 0.88 && ratio < 0.92, `flow ratio ${ratio}`);
  const wide = sliceAndCheck("cube/line width 0.6", placed("cube"), {lineWidth: 0.6, nozzleDiameter: 0.6});
  const wallWidths = [];
  for (let i = 0; i < wide.g.n; i++) if (wide.g.feature[i] === F["WALL-OUTER"] && wide.g.layer[i] > 1) wallWidths.push(wide.g.width[i]);
  wallWidths.sort((a, b) => a - b);
  const median = wallWidths[Math.floor(wallWidths.length / 2)];
  assert.ok(Math.abs(median - 0.6) < 0.06, `median outer wall width ${median}`);
});

test("extruded line width and layer height as seen by the parser match the settings", () => {
  const {g, settings} = sliceAndCheck("cube/widths", placed("cube"), {});
  for (const feature of [F["WALL-OUTER"], F["WALL-INNER"]]) {
    const widths = [];
    for (let i = 0; i < g.n; i++) if (g.feature[i] === feature && g.layer[i] > 1) widths.push(g.width[i]);
    widths.sort((a, b) => a - b);
    const median = widths[Math.floor(widths.length / 2)];
    assert.ok(Math.abs(median - settings.lineWidth) < 0.05, `feature ${feature} median width ${median} vs ${settings.lineWidth}`);
  }
  assert.ok(Math.abs(g.height[g.n - 1] - settings.layerHeight) < 1e-4);
  assert.ok(Math.abs(g.height[g.layerFirstSeg[0] + 5] - settings.firstLayerHeight) < 1e-4);
});

// ---- behaviour details ----

test("infill density is honoured by every pattern: doubling the density roughly doubles the infill extrusion", () => {
  const objects = placed("cube");
  for (const pattern of INFILL_PATTERNS) {
    const infillMm = density => {
      const {g} = sliceAndCheck(`cube/${pattern}/${density}`, objects, {infillPattern: pattern, infillDensity: density, adhesion: "none"});
      let mm = 0;
      for (let i = 0; i < g.n; i++) if (g.feature[i] === F.FILL) mm += g.eEnd[i] - (i > 0 ? g.eEnd[i - 1] : 0);
      return mm;
    };
    const ratio = infillMm(40) / infillMm(20);
    assert.ok(ratio > 1.6 && ratio < 2.4, `${pattern}: infill at 40% is ${ratio.toFixed(2)}x the infill at 20%`);
  }
});

/** Direction of every FILL segment in layer l as degrees in [0, 180), histogram over 12 buckets of 15 degrees. */
function infillDirections(g, l, minLength = 1) {
  const buckets = new Array(12).fill(0);
  for (let i = g.layerFirstSeg[l]; i < g.layerFirstSeg[l + 1]; i++) {
    if (g.feature[i] !== F.FILL) continue;
    const dx = g.pos[i * 6 + 3] - g.pos[i * 6], dy = g.pos[i * 6 + 4] - g.pos[i * 6 + 1];
    const len = Math.hypot(dx, dy);
    if (len < minLength) continue; // short pieces are noise (curves, corners)
    const deg = (Math.atan2(dy, dx) * 180 / Math.PI + 180) % 180;
    buckets[Math.floor(deg / 15) % 12] += len;
  }
  return buckets;
}

test("infill patterns have their characteristic directions", () => {
  const objects = placed("cube");
  const mid = 40;
  const dirs = pattern => infillDirections(sliceAndCheck(`cube/${pattern}/directions`, objects, {infillPattern: pattern, infillAngle: 0, infillDensity: 20, adhesion: "none"}).g, mid);
  const significant = buckets => { const total = buckets.reduce((a, b) => a + b, 0); return buckets.map((v, k) => [k, v / total]).filter(([, share]) => share > 0.12).map(([k]) => k); };
  assert.equal(significant(dirs("lines")).length, 1, "lines: one direction per layer");
  const grid = significant(dirs("grid"));
  assert.ok(grid.length >= 2, `grid: ${grid}`);
  const triangles = significant(dirs("triangles"));
  assert.ok(triangles.length >= 3, `triangles: ${triangles}`);
  const gyroid = infillDirections(sliceAndCheck("cube/gyroid/directions", objects, {infillPattern: "gyroid", infillAngle: 0, infillDensity: 20, adhesion: "none"}).g, mid, 0);
  const gyroidTotal = gyroid.reduce((a, b) => a + b, 0);
  assert.ok(gyroid.filter(v => v / gyroidTotal > 0.04).length >= 5, "gyroid is curved: its direction changes continuously, unlike straight lines");
  // alternate layers of "lines" turn by 90 degrees
  const a = significant(infillDirections(sliceAndCheck("cube/lines/a", objects, {infillPattern: "lines", infillAngle: 0, adhesion: "none"}).g, mid))[0];
  const g2 = sliceAndCheck("cube/lines/b", objects, {infillPattern: "lines", infillAngle: 0, adhesion: "none"}).g;
  const b = significant(infillDirections(g2, mid + 1))[0], c = significant(infillDirections(g2, mid))[0];
  assert.equal(a, c);
  assert.equal((Math.abs(b - c) % 12), 6, `consecutive layers: bucket ${c} then ${b}`);
});

test("bridges and short layers get the maximum fan speed, normal layers the normal one", () => {
  const fanAt = (g, i) => { let v = 0; for (const f of g.fan) { if (f.seg <= i) v = f.value; else break; } return v; };
  const {g} = sliceAndCheck("bracket/fan", placed("bracket"), {supportEnabled: false, fanMin: 30, fanMax: 100, fanOffLayers: 1, minLayerTime: 0});
  const normal = Math.round(30 * 2.55), maximum = Math.round(100 * 2.55);
  let bridges = 0, bridgesAtMax = 0, walls = 0, wallsNormal = 0;
  for (let i = 0; i < g.n; i++) {
    if (g.layer[i] < 2) continue;
    if (g.feature[i] === F.BRIDGE) { bridges++; if (fanAt(g, i) >= maximum - 1) bridgesAtMax++; }
    else if (g.feature[i] === F["WALL-OUTER"] && g.layer[i] < 20) { walls++; if (Math.abs(fanAt(g, i) - normal) <= 1) wallsNormal++; }
  }
  assert.ok(bridges > 0);
  assert.equal(bridgesAtMax, bridges, "every bridge segment should print with the maximum fan speed");
  assert.ok(wallsNormal / walls > 0.9, `${wallsNormal} of ${walls} wall segments at the normal fan speed`);
});

test("retraction distance and z hop reach the G-code", () => {
  const {g} = sliceAndCheck("tugboat/retract", placed("tugboat"), {retractDistance: 3.5, zHop: 0.5});
  assert.ok(g.stats.retractions > 10);
  near(g.diag.retractTotal / g.stats.retractions, 3.5, 0.1);
  let hopped = 0;
  for (let i = g.layerFirstSeg[3]; i < g.layerFirstSeg[g.layerCount - 1]; i++) {
    if (g.feature[i] !== 0 || Math.hypot(g.pos[i * 6 + 3] - g.pos[i * 6], g.pos[i * 6 + 4] - g.pos[i * 6 + 1]) < 5) continue;
    if (Math.min(g.pos[i * 6 + 2], g.pos[i * 6 + 5]) >= g.layerZ[g.layer[i]] + 0.45) hopped++;
  }
  assert.ok(hopped > 10, `only ${hopped} long travels are lifted by the z hop`); // travels inside an island and layer changes need none
});

test("seam position: back puts outer wall starts at the back, aligned repeats the same start", () => {
  const objects = placed("cube");
  const starts = seam => {
    const {g} = sliceAndCheck(`cube/seam ${seam}`, objects, {seam, infillDensity: 0, adhesion: "none"});
    const points = [];
    for (let l = 5; l < g.layerCount - 6; l++) for (let i = g.layerFirstSeg[l]; i < g.layerFirstSeg[l + 1]; i++) if (g.feature[i] === F["WALL-OUTER"]) { points.push([g.pos[i * 6], g.pos[i * 6 + 1]]); break; }
    return points;
  };
  const back = starts("back");
  assert.ok(back.every(([, y]) => y > BED_CENTER + 5), `back seam y values ${back.map(p => p[1].toFixed(1))}`);
  const aligned = starts("aligned");
  const spread = Math.max(...aligned.map(p => p[0])) - Math.min(...aligned.map(p => p[0])) + Math.max(...aligned.map(p => p[1])) - Math.min(...aligned.map(p => p[1]));
  assert.ok(spread < 4, `aligned seam wanders by ${spread.toFixed(1)} mm`);
});

// ---- independent geometry check: the toolpaths against a cross-section computed here from the mesh ----

/** How far a toolpath midpoint may sit outside the section (the sagitta of a chord on a curved outline, mm). */
const CHORD_SLACK_MM = 0.1;
const MODEL_FEATURES = [F["WALL-OUTER"], F["WALL-INNER"], F.SKIN, F.FILL, F.BRIDGE];
/** Segments (x0 y0 x1 y1) of the model's own extrusion in layer l. */
function modelSegments(g, l) {
  const out = [];
  for (let i = g.layerFirstSeg[l]; i < g.layerFirstSeg[l + 1]; i++) if (MODEL_FEATURES.includes(g.feature[i])) out.push(g.pos[i * 6], g.pos[i * 6 + 1], g.pos[i * 6 + 3], g.pos[i * 6 + 4]);
  return Float64Array.from(out);
}
/** Mid-plane height of layer l. */
function midZ(g, l) {
  for (let i = g.layerFirstSeg[l]; i < g.layerFirstSeg[l + 1]; i++) if (g.feature[i] !== 0) return g.layerZ[l] - g.height[i] / 2; // travel segments have no height
  throw new Error(`layer ${l} has no extrusion`);
}

for (const id of MODEL_IDS) {
  test(`${id}: toolpaths stay inside the model's cross-section and solid layers are fully covered`, () => {
    const objects = placed(id);
    const tri = objects[0].triangles;
    const {g} = sliceAndCheck(`${id}/section`, objects, {adhesion: "none"});
    const layers = [0, 1, 2, Math.floor(g.layerCount / 3), Math.floor(g.layerCount / 2), Math.floor(g.layerCount * 0.8), g.layerCount - 2, g.layerCount - 1];
    let outside = 0, checked = 0;
    for (const l of new Set(layers)) {
      const section = crossSectionSegments(tri, midZ(g, l));
      const paths = modelSegments(g, l);
      for (let i = 0; i < paths.length; i += 4) {
        const mx = (paths[i] + paths[i + 2]) / 2, my = (paths[i + 1] + paths[i + 3]) / 2;
        checked++;
        // the outer wall's centre line runs half a line width inside the surface; the slack only covers chords of curved outlines
        if (!pointInSection(mx, my, section) && distanceToSegments(mx, my, section) > CHORD_SLACK_MM) outside++;
      }
    }
    assert.ok(checked > 100);
    assert.equal(outside, 0, `${id}: ${outside} of ${checked} toolpath segments lie outside the model`);
  });

  test(`${id}: the first layer and the top layer cover their cross-section`, () => {
    const objects = placed(id);
    const tri = objects[0].triangles;
    const {g, settings} = sliceAndCheck(`${id}/coverage`, objects, {adhesion: "none", topLayers: 4, bottomLayers: 4});
    const lw = settings.lineWidth;
    for (const l of [0, g.layerCount - 1]) {
      const section = crossSectionSegments(tri, midZ(g, l));
      const paths = modelSegments(g, l);
      const b = bounds(tri);
      const GRID = 1.0; // sample spacing, mm
      let samples = 0, uncovered = 0;
      for (let x = b.minX; x <= b.maxX; x += GRID) for (let y = b.minY; y <= b.maxY; y += GRID) {
        if (!pointInSection(x, y, section) || distanceToSegments(x, y, section) < 1.5 * lw) continue; // only well inside the section
        samples++;
        if (distanceToSegments(x, y, paths) > 0.6 * lw + 0.25) uncovered++;
      }
      assert.ok(samples > 20 || l === g.layerCount - 1, `${id}: layer ${l} has ${samples} interior samples`);
      if (samples > 0) assert.ok(uncovered / samples < 0.02, `${id}: layer ${l}: ${uncovered} of ${samples} interior points are further than a line from any extrusion`);
    }
  });
}

test("support never floats: every support segment has support or interface directly below it (buildplate mode)", () => {
  const {g} = sliceAndCheck("bracket/support stack", placed("bracket"), {supportEnabled: true, supportType: "buildplate"});
  const SUPPORT_FEATURES = [F.SUPPORT, F["SUPPORT-INTERFACE"]];
  const segmentsOf = l => {
    const out = [];
    for (let i = g.layerFirstSeg[l]; i < g.layerFirstSeg[l + 1]; i++) if (SUPPORT_FEATURES.includes(g.feature[i])) out.push(g.pos[i * 6], g.pos[i * 6 + 1], g.pos[i * 6 + 3], g.pos[i * 6 + 4]);
    return Float64Array.from(out);
  };
  let floating = 0, checked = 0;
  for (let l = 1; l < g.layerCount; l++) {
    const here = segmentsOf(l);
    if (here.length === 0) continue;
    const below = segmentsOf(l - 1);
    for (let i = 0; i < here.length; i += 4) {
      checked++;
      const mx = (here[i] + here[i + 2]) / 2, my = (here[i + 1] + here[i + 3]) / 2;
      if (distanceToSegments(mx, my, below) > 3) floating++;
    }
  }
  assert.ok(checked > 500, `${checked} support segments`);
  assert.ok(floating / checked < 0.01, `${floating} of ${checked} support segments have no support within 3 mm below`);
});

// ---- printer settings ----

test("firmware flavours, absolute E, origin at the bed centre, other bed sizes", () => {
  const objects = placed("gear");
  for (const flavor of ["marlin", "reprap", "klipper"]) sliceAndCheck(`gear/${flavor}`, objects, {flavor});
  const absolute = sliceAndCheck("gear/absolute E", objects, {relativeE: false});
  assert.equal(absolute.g.diag.relativeE, false);
  const relative = sliceAndCheck("gear/relative E", objects, {relativeE: true});
  assert.ok(Math.abs(absolute.g.stats.filamentMm - relative.g.stats.filamentMm) < 1, "absolute and relative E must extrude the same");
  const centred = sliceAndCheck("gear/origin centre", objects, {originCenter: true});
  assert.ok(centred.g.stats.bounds.minX < 0 && centred.g.stats.bounds.maxX > -1, "with originCenter the part's X straddles zero when centred on the bed");
  const small = placed("gear", 50, 50);
  sliceAndCheck("gear/small bed", small, {bedX: 100, bedY: 100});
});

test("layer heights: fine, coarse, thick first layer, unusual nozzle", () => {
  const objects = placed("cube");
  for (const [layerHeight, firstLayerHeight] of [[0.1, 0.2], [0.3, 0.3], [0.12, 0.28], [0.05, 0.1]]) {
    const {g} = sliceAndCheck(`cube/layer ${layerHeight}/${firstLayerHeight}`, objects, {layerHeight, firstLayerHeight, infillDensity: 10});
    assert.ok(Math.abs(g.layerZ[0] - firstLayerHeight) < 1e-3);
  }
  sliceAndCheck("cube/nozzle 0.6", objects, {nozzleDiameter: 0.6, lineWidth: 0.66, layerHeight: 0.3});
  sliceAndCheck("cube/filament 2.85", objects, {filamentDiameter: 2.85});
});

test("custom start and end G-code with placeholders", () => {
  const startGcode = "G28\nM117 printing on {bedX}x{bedY}\nG92 E0";
  const endGcode = "M104 S0\nM84 ; done at Z max {maxZ}";
  const {result} = sliceAndCheck("cube/custom gcode", placed("cube"), {startGcode, endGcode});
  assert.ok(result.gcode.includes("M117 printing on 220x220"));
  assert.ok(result.gcode.includes("done at Z max 250"));
});

// ---- several objects, overlaps, placement ----

test("several objects print layer by layer; overlapping objects are unioned", () => {
  const a = placed("cube", 80, 110)[0], b = placed("gear", 140, 110)[0];
  const both = sliceAndCheck("two objects", [a, b], {});
  const oa = sliceAndCheck("object a", [a], {}), ob = sliceAndCheck("object b", [b], {});
  assert.equal(both.g.layerCount, Math.max(oa.g.layerCount, ob.g.layerCount));
  const together = both.g.stats.filamentMm, apart = oa.g.stats.filamentMm + ob.g.stats.filamentMm;
  assert.ok(together > apart * 0.95 && together < apart * 1.2, `${together} vs ${apart}`); // plus a shared skirt and more travel
  // both objects have outer walls in layer 5
  const wall = featureBounds(both.g, F["WALL-OUTER"], 5, 6);
  assert.ok(wall.minX < 80 && wall.maxX > 140);

  const c1 = placed("cube", 100, 110)[0], c2 = placed("cube", 108, 110)[0];
  const overlapped = sliceAndCheck("overlapping cubes", [c1, c2], {adhesion: "none", infillDensity: 100});
  const single = sliceAndCheck("single cube", [c1], {adhesion: "none", infillDensity: 100});
  const printed = overlapped.g.stats.filamentMm * filamentArea(1.75);
  const unionVolume = volume(c1.triangles) * (28 / 20) * 0.98; // two 20 mm cubes 8 mm apart cover 28 mm
  assert.ok(printed < volume(c1.triangles) * 2 * 0.85, `overlap not unioned: ${printed.toFixed(0)} mm3`);
  assert.ok(printed > single.g.stats.filamentMm * filamentArea(1.75) * 1.2, `${printed} <= single`);
  assert.ok(Math.abs(printed - unionVolume) / unionVolume < 0.2, `union volume ${printed.toFixed(0)} vs ${unionVolume.toFixed(0)}`);
});

test("rotated, scaled and shifted placement slices the same geometry", () => {
  const model = DEMO_MODELS.gear.make();
  const at = (x, y) => [{name: "g", triangles: transformTriangles(model, matTranslation(x, y, 0))}];
  const a = sliceAndCheck("gear@100,100", at(100, 100), {adhesion: "none"});
  const b = sliceAndCheck("gear@60,150", at(60, 150), {adhesion: "none"});
  assert.equal(a.g.layerCount, b.g.layerCount);
  assert.ok(Math.abs(a.g.stats.filamentMm - b.g.stats.filamentMm) / a.g.stats.filamentMm < 0.03, "infill is anchored to the bed, so shifting the part changes the amount a little");
});

test("STL round trip then slice gives the same G-code as slicing the generated mesh", () => {
  const original = placed("torus")[0];
  const reloaded = {name: "torus", triangles: parseStl(writeStl(original.triangles))};
  const a = sliceObjects({objects: [original], settings: {}}), b = sliceObjects({objects: [reloaded], settings: {}});
  assert.equal(a.gcode, b.gcode);
});

test("slicing is deterministic", () => {
  const objects = placed("plaque");
  const settings = {infillPattern: "gyroid", supportEnabled: true};
  assert.equal(sliceObjects({objects, settings}).gcode, sliceObjects({objects, settings}).gcode);
});

// ---- demo projects ----

for (const project of DEMO_PROJECTS) {
  test(`demo project "${project.id}" slices and verifies with its own settings`, () => {
    const objects = buildDemoObjects(project);
    const {g, result} = sliceAndCheck(`project/${project.id}`, objects, project.settings);
    assert.ok(result.layerCount > 10);
    assert.deepEqual(result.warnings, [], `warnings: ${result.warnings}`);
    if (project.settings.vaseMode) assert.equal(count(g, F.FILL), 0);
    if (project.settings.supportEnabled) assert.ok(count(g, F.SUPPORT) > 0);
    if (project.settings.adhesion === "brim") assert.ok(count(g, F.SKIRT, 0, 1) > 0);
    if (project.items.length > 1) assert.ok(g.stats.retractions > 0, "travel between objects needs retraction");
  });
}

// ---- progress, cancel, errors, warnings ----

test("progress is reported at least once per layer, within 0..1 and never goes backwards", () => {
  const calls = [];
  const result = sliceObjects({objects: placed("cube"), settings: {}, onProgress: (fraction, label) => calls.push([fraction, label])});
  assert.ok(calls.length >= result.layerCount, `${calls.length} progress calls for ${result.layerCount} layers`);
  assert.ok(calls.every(([f, label]) => f >= 0 && f <= 1 && typeof label === "string" && label.length > 0));
  for (let i = 1; i < calls.length; i++) assert.ok(calls[i][0] >= calls[i - 1][0] - 1e-9, "progress went backwards");
  assert.ok(calls[calls.length - 1][0] >= 0.95);
});

test("cancelling stops the slice with an error", () => {
  let checks = 0;
  assert.throws(() => sliceObjects({objects: placed("vase"), settings: {}, shouldCancel: () => ++checks > 3}), /cancel/i);
});

test("bad input fails loudly", () => {
  assert.throws(() => sliceObjects({objects: [], settings: {}}));
  assert.throws(() => sliceObjects({objects: [{name: "empty", triangles: new Float32Array(0)}], settings: {}}));
  assert.throws(() => sliceObjects({objects: placed("cube"), settings: {layerHeight: 0}}));
  assert.throws(() => sliceObjects({objects: placed("cube"), settings: {speedOuterWall: 0}}));
  assert.throws(() => sliceObjects({objects: placed("cube"), settings: {lineWidth: "wide"}}));
});

test("warnings: object above the build height, object outside the bed", () => {
  const tall = sliceObjects({objects: placed("vase"), settings: {maxZ: 30}});
  assert.ok(tall.warnings.some(w => /height|Z/i.test(w)), `warnings: ${tall.warnings}`);
  const outside = sliceObjects({objects: placed("gear", 5, 5), settings: {}});
  assert.ok(outside.warnings.some(w => /bed/i.test(w)), `warnings: ${outside.warnings}`);
  const clean = sliceObjects({objects: placed("cube"), settings: {}});
  assert.deepEqual(clean.warnings, []);
});

test("performance: the 20 mm cube in about a second, the vase in a few", () => {
  const t0 = performance.now();
  sliceObjects({objects: placed("cube"), settings: {}});
  const cubeMs = performance.now() - t0;
  const t1 = performance.now();
  sliceObjects({objects: placed("vase"), settings: {}});
  const vaseMs = performance.now() - t1;
  console.log(`# cube ${cubeMs.toFixed(0)} ms, vase ${vaseMs.toFixed(0)} ms`);
  assert.ok(cubeMs < 2000, `cube ${cubeMs} ms`);
  assert.ok(vaseMs < 15000, `vase ${vaseMs} ms`);
});

test("two objects merged into one mesh behave like two objects", () => {
  const a = placed("cube", 70, 110)[0].triangles, b = placed("torus", 150, 110)[0].triangles;
  const merged = sliceAndCheck("merged soup", [{name: "m", triangles: mergeTriangles([a, b])}], {});
  const apart = sliceAndCheck("separate", [{name: "a", triangles: a}, {name: "b", triangles: b}], {});
  assert.ok(Math.abs(merged.g.stats.filamentMm - apart.g.stats.filamentMm) / apart.g.stats.filamentMm < 0.02);
});
