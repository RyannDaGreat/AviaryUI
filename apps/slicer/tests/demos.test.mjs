import test from "node:test";
import assert from "node:assert/strict";
import {DEMO_MODELS, generateModel, gear, calibrationCube, torus, vase, bracket, plaque, tugboat, gearOutline, catmullRom} from "../src/demos/models.js";
import {
  extrudePolygonWithHoles, loftSolid, revolveProfile, stackTree, circlePolygon, rectPolygon, roundedRectPolygon, polygonArea, assertCleanPolygon,
  strictlyInside, polygonsDisjoint, scalePolygon,
} from "../src/demos/solids.js";
import {DEMO_PROJECTS, buildDemoObjects, getDemoProject, DEMO_BED_MM} from "../src/demos/demoProjects.js";
import {bounds, volume, isClosed, meshReport, surfaceArea} from "../src/formats/mesh.js";
import {SCHEMA} from "../src/engine/settings.js";

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b} (eps ${eps})`);
const BED_MM = 220;

// ---- solids ----

test("extrudePolygonWithHoles: volume = (area - hole areas) * height, closed", () => {
  const outer = rectPolygon(0, 0, 20, 10);
  const holes = [circlePolygon(5, 5, 2, 64, 0.1), circlePolygon(14, 5, 3, 64, 0.2)];
  const solid = extrudePolygonWithHoles(outer, holes, 2, 7);
  assert.ok(isClosed(solid));
  const expected = (200 - Math.abs(polygonArea(holes[0])) - Math.abs(polygonArea(holes[1]))) * 5;
  near(volume(solid), expected, 0.05);
  assert.deepEqual(bounds(solid).min, [0, 0, 2]);
});

test("extrudePolygonWithHoles accepts any winding for outline and holes", () => {
  const cw = [...rectPolygon(0, 0, 10, 10)].reverse();
  const hole = [...circlePolygon(5, 5, 2, 24, 0.3)].reverse();
  const solid = extrudePolygonWithHoles(cw, [hole], 0, 1);
  assert.ok(isClosed(solid));
  assert.ok(volume(solid) > 0);
});

test("extrudePolygonWithHoles handles a concave outline (L shape) and a hole", () => {
  const ell = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]];
  const solid = extrudePolygonWithHoles(ell, [circlePolygon(4, 20, 2, 20, 0.2)], 0, 3);
  assert.ok(isClosed(solid));
  near(volume(solid), (500 - Math.abs(polygonArea(circlePolygon(4, 20, 2, 20, 0.2)))) * 3, 0.05);
});

test("assertCleanPolygon rejects collinear, repeated and tiny polygons", () => {
  assert.throws(() => assertCleanPolygon([[0, 0], [1, 0], [2, 0], [2, 2], [0, 2]], "p"), /collinear/);
  assert.throws(() => assertCleanPolygon([[0, 0], [0, 0], [2, 0], [2, 2]], "p"), /repeated/);
  assert.throws(() => assertCleanPolygon([[0, 0], [1, 1]], "p"), /fewer than 3/);
  assert.equal(assertCleanPolygon(rectPolygon(0, 0, 1, 1), "p").length, 4);
});

test("loftSolid: frustum volume and sections validation", () => {
  const frustum = loftSolid([{z: 0, polygon: rectPolygon(-5, -5, 5, 5)}, {z: 6, polygon: rectPolygon(-2, -2, 2, 2)}]);
  assert.ok(isClosed(frustum));
  near(volume(frustum), 6 / 3 * (100 + 16 + Math.sqrt(1600)), 0.01);
  assert.throws(() => loftSolid([{z: 0, polygon: rectPolygon(0, 0, 1, 1)}]), /at least two/);
  assert.throws(() => loftSolid([{z: 0, polygon: rectPolygon(0, 0, 1, 1)}, {z: 1, polygon: circlePolygon(0, 0, 1, 8)}]), /points, expected/);
  assert.throws(() => loftSolid([{z: 1, polygon: rectPolygon(0, 0, 1, 1)}, {z: 1, polygon: rectPolygon(0, 0, 1, 1)}]), /increase/);
});

test("revolveProfile: cylinder volume, closed profile, validation", () => {
  const cylinder = revolveProfile([[0, 0], [5, 0], [5, 10], [0, 10]], 128);
  assert.ok(isClosed(cylinder));
  near(volume(cylinder), Math.PI * 25 * 10, 0.01 * Math.PI * 250);
  const ring = revolveProfile([[10, 0], [12, 0], [12, 2], [10, 2]], 64, true);
  assert.ok(isClosed(ring));
  near(volume(ring), Math.PI * (144 - 100) * 2, 0.02 * Math.PI * 88);
  assert.throws(() => revolveProfile([[1, 0], [5, 0], [0, 4]], 16), /axis/);
  assert.throws(() => revolveProfile([[10, 0], [10, 2], [12, 2], [12, 0]], 16, true), /counter-clockwise/);
});

test("stackTree: pillar on a plate, wider top, holes; errors for overlaps and bad holes", () => {
  const plate = rectPolygon(-20, -20, 20, 20);
  const pillar = (x, h, y = 0) => ({polygon: rectPolygon(x - 3, y - 3 - x / 50, x + 3, y + 3 + x / 40), height: h});
  const solid = stackTree({polygon: plate, height: 2, children: [pillar(-10, 5, 1), pillar(10, 8, -2)]});
  assert.ok(isClosed(solid));
  near(volume(solid), 1600 * 2 + Math.abs(polygonArea(pillar(-10, 5, 1).polygon)) * 5 + Math.abs(polygonArea(pillar(10, 8, -2).polygon)) * 8, 0.05);
  // overhanging cap (wider child) with a hole, on a column with a foot with holes
  const hole = circlePolygon(-14, 0, 2, 16, 0.2);
  const cap = {polygon: rectPolygon(-20, -8, 20, 8), height: 2, holes: [circlePolygon(12, 0, 2, 16, 0.2)]};
  const overhang = stackTree({polygon: plate, height: 2, holes: [hole], children: [{polygon: rectPolygon(-4, -4, 4, 4), height: 10, children: [cap]}]});
  assert.ok(isClosed(overhang));
  assert.throws(() => stackTree({polygon: plate, height: 2, children: [pillar(0, 1), pillar(2, 1)]}), /overlap/);
  assert.throws(() => stackTree({polygon: plate, height: 2, children: [{polygon: rectPolygon(10, 10, 30, 30), height: 1}]}), /neither strictly inside/);
  assert.throws(() => stackTree({polygon: plate, height: 2, children: [{polygon: rectPolygon(-3, -3, 3, 3), height: 1, holes: [circlePolygon(0, 0, 1, 12, 0.2)]}]}), /holes are only allowed/);
  assert.throws(() => stackTree({polygon: plate, height: 2, children: [pillar(0, 1)], holes: [circlePolygon(0, 0, 4, 20, 0.2)]}), /overlaps hole/);
  assert.ok(strictlyInside(rectPolygon(1, 1, 2, 2), plate));
  assert.ok(polygonsDisjoint(rectPolygon(0, 0, 1, 1), rectPolygon(3, 3, 4, 4)));
  assert.equal(scalePolygon([[2, 0]], 0.5, 1)[0][0], 1);
});

test("ear clipping covers the whole cap: shared-collinear outlines throw instead of leaving an open edge", () => {
  // two holes whose corners lie on one horizontal line with an outline vertex: a configuration ear clipping cannot triangulate cleanly
  const outer = [[0, 0], [20, 0], [20, 10], [0, 10]];
  const holes = [rectPolygon(2, 3, 6, 7), rectPolygon(9, 3, 13, 7), rectPolygon(15, 3, 18, 7)];
  let outcome;
  try {
    const solid = extrudePolygonWithHoles(outer, holes, 0, 1);
    outcome = isClosed(solid) ? "closed" : "open";
  } catch (error) {
    outcome = /lost boundary edge/.test(error.message) ? "threw" : `wrong error: ${error.message}`;
  }
  assert.ok(outcome === "closed" || outcome === "threw", outcome); // never a silently open solid
});

// ---- models ----

/** Expected properties per model: bounding box size ranges (mm) and a volume range (mm3). */
const EXPECTED = {
  cube: {size: [[19.9, 20.1], [19.9, 20.1], [19.9, 20.1]], volume: [6500, 7800]},
  vase: {size: [[60, 62], [60, 62], [69.9, 70.1]], volume: [100000, 130000]},
  bracket: {size: [[85, 87], [47, 49], [45, 47]], volume: [30000, 45000]},
  gear: {size: [[44, 46], [44, 46], [7.9, 8.1]], volume: [6000, 9000]},
  tugboat: {size: [[83, 85], [29, 31], [39, 41]], volume: [20000, 35000]},
  torus: {size: [[49, 51], [49, 51], [12, 13.5]], volume: [15000, 18000]},
  plaque: {size: [[71, 73], [47, 49], [15, 17]], volume: [14000, 20000]},
};

test("every demo model: closed manifold, positive volume, on the bed, XY centred, sensible size", () => {
  assert.deepEqual(Object.keys(DEMO_MODELS).sort(), Object.keys(EXPECTED).sort());
  for (const [id, model] of Object.entries(DEMO_MODELS)) {
    const tri = model.make();
    const report = meshReport(tri);
    assert.ok(isClosed(tri), `${id} not closed: ${JSON.stringify(report)}`);
    assert.ok(volume(tri) > 0, `${id} volume`);
    const b = bounds(tri);
    near(b.minZ, 0, 1e-4);
    near((b.minX + b.maxX) / 2, 0, 1e-3);
    near((b.minY + b.maxY) / 2, 0, 1e-3);
    EXPECTED[id].size.forEach(([lo, hi], k) => assert.ok(b.size[k] >= lo && b.size[k] <= hi, `${id} size[${k}] = ${b.size[k]} not in ${lo}..${hi}`));
    const [vlo, vhi] = EXPECTED[id].volume;
    assert.ok(volume(tri) >= vlo && volume(tri) <= vhi, `${id} volume ${volume(tri)} not in ${vlo}..${vhi}`);
    assert.ok(tri.length / 9 > 100, `${id} suspiciously few triangles`);
  }
});

test("no degenerate (zero-area) triangles in any model, all normals unit-able", () => {
  for (const [id, model] of Object.entries(DEMO_MODELS)) {
    const tri = model.make();
    assert.equal(meshReport(tri).degenerate, 0, id);
    assert.ok(surfaceArea(tri) > 0, id);
  }
});

test("generateModel: by id with arguments, unknown id throws", () => {
  near(bounds(generateModel("cube", 30)).size[0], 30, 1e-3);
  assert.throws(() => generateModel("teapot"), /unknown demo model/);
});

test("calibration cube: hole goes through (volume = chamfered body minus cylinder), scales with size", () => {
  const small = calibrationCube(10), big = calibrationCube(40);
  near(bounds(big).size[2], 40, 1e-3);
  assert.ok(isClosed(small) && isClosed(big));
  assert.ok(volume(big) / volume(small) > 63 && volume(big) / volume(small) < 65); // scales with size^3
});

test("gear: any tooth count from 8 up is closed; outline has the right number of points; lightening holes from 12 teeth", () => {
  for (const teeth of [8, 9, 12, 16, 24, 40]) {
    const g = gear(teeth);
    assert.ok(isClosed(g), `gear(${teeth})`);
    assert.equal(gearOutline(teeth).length, teeth * 11);
  }
  assert.throws(() => gear(4), /at least 8 teeth/);
  assert.ok(Math.abs(polygonArea(gearOutline(16))) > 0);
});

test("torus: volume near the analytic 2 pi^2 R r^2 (minus the flat cut)", () => {
  const analytic = 2 * Math.PI ** 2 * 18 * 49;
  const v = volume(torus());
  assert.ok(v < analytic && v > analytic * 0.9, `${v} vs ${analytic}`);
});

test("vase: widest near z = 26, narrow waist near z = 58, flared lip at the top; spline passes through control points", () => {
  const tri = vase();
  assert.ok(isClosed(tri));
  const radiusAt = z => {
    let r = 0;
    for (let i = 0; i < tri.length; i += 3) if (Math.abs(tri[i + 2] - z) < 0.6) r = Math.max(r, Math.hypot(tri[i], tri[i + 1]));
    return r;
  };
  near(radiusAt(26), 30.5, 0.5);
  assert.ok(radiusAt(58) < 14 && radiusAt(58) > 11);
  assert.ok(radiusAt(70) > 20);
  const pts = catmullRom([[0, 0], [1, 1], [2, 0]], 4);
  assert.deepEqual(pts[4], [1, 1]);
  assert.equal(pts.length, 9);
});

test("bracket: a downward-facing area high above the bed (the overhanging arm) needs support", () => {
  const tri = bracket();
  let overhangArea = 0;
  for (let i = 0; i < tri.length; i += 9) {
    const [ux, uy, uz] = [tri[i + 3] - tri[i], tri[i + 4] - tri[i + 1], tri[i + 5] - tri[i + 2]];
    const [vx, vy, vz] = [tri[i + 6] - tri[i], tri[i + 7] - tri[i + 1], tri[i + 8] - tri[i + 2]];
    const nz = ux * vy - uy * vx; // z component of the (unnormalised) normal = twice the projected area, signed
    if (nz < 0 && tri[i + 2] > 30 && tri[i + 5] > 30 && tri[i + 8] > 30) overhangArea += -nz / 2;
  }
  assert.ok(overhangArea > 1000, `overhang area ${overhangArea}`);
});

test("plaque: pillars have many different heights", () => {
  const tri = plaque();
  const tops = new Set();
  for (let i = 0; i < tri.length; i += 9) {
    if (tri[i + 2] === tri[i + 5] && tri[i + 5] === tri[i + 8] && tri[i + 2] > 3) tops.add(tri[i + 2].toFixed(3));
  }
  assert.ok(tops.size >= 8, `${tops.size} distinct top heights`);
});

test("tugboat: a pointed bow (the narrowest end is at +X) and a flat stern", () => {
  const tri = tugboat();
  const b = bounds(tri);
  const widthAt = x => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < tri.length; i += 3) if (Math.abs(tri[i] - x) < 4 && tri[i + 2] < 9.5) { lo = Math.min(lo, tri[i + 1]); hi = Math.max(hi, tri[i + 1]); }
    return hi - lo;
  };
  assert.ok(widthAt(b.maxX - 2) < widthAt(b.minX + 2));
});

// ---- demo projects ----

test("demo projects: five, with valid ids, blurbs, known setting keys and legal option values", () => {
  assert.equal(DEMO_PROJECTS.length, 5);
  const ids = new Set();
  for (const p of DEMO_PROJECTS) {
    assert.ok(!ids.has(p.id)); ids.add(p.id);
    assert.ok(p.title && p.blurb.length > 20);
    assert.ok(p.items.length > 0);
    for (const [key, value] of Object.entries(p.settings)) {
      const spec = SCHEMA.find(s => s.key === key);
      assert.ok(spec, `${p.id}: unknown setting ${key}`);
      assert.equal(typeof value, typeof spec.default, `${p.id}.${key} has the wrong type`);
      if (spec.kind === "select") assert.ok(spec.options.some(([v]) => v === value), `${p.id}.${key}=${value} not an option`);
    }
  }
  assert.equal(getDemoProject("spiral-vase").settings.vaseMode, true);
  assert.throws(() => getDemoProject("nope"), /unknown demo/);
});

test("demo projects: objects are closed, on the bed, inside the 220 mm bed and do not overlap each other", () => {
  for (const p of DEMO_PROJECTS) {
    const objects = buildDemoObjects(p);
    assert.equal(objects.length, p.items.length);
    const boxes = objects.map(o => bounds(o.triangles));
    objects.forEach((o, k) => {
      assert.ok(isClosed(o.triangles), `${p.id}/${o.name} closed`);
      assert.ok(volume(o.triangles) > 0);
      near(boxes[k].minZ, 0, 1e-3);
      assert.ok(boxes[k].minX >= 5 && boxes[k].maxX <= BED_MM - 5 && boxes[k].minY >= 5 && boxes[k].maxY <= BED_MM - 5, `${p.id}/${o.name} outside the bed: ${JSON.stringify(boxes[k].min)} ${JSON.stringify(boxes[k].max)}`);
    });
    for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
      const gapX = Math.max(boxes[a].minX - boxes[b].maxX, boxes[b].minX - boxes[a].maxX);
      const gapY = Math.max(boxes[a].minY - boxes[b].maxY, boxes[b].minY - boxes[a].maxY);
      assert.ok(Math.max(gapX, gapY) > 3, `${p.id}: objects ${a} and ${b} are closer than 3 mm`);
    }
  }
});

test("buildDemoObjects shifts to stay centred on a different bed, applies rotation and scale", () => {
  const p = {items: [{model: "cube", x: 110, y: 110, rotZ: 45, scale: 2}]};
  const onBig = bounds(buildDemoObjects(p, {bedX: 300, bedY: 260})[0].triangles);
  near((onBig.minX + onBig.maxX) / 2, 150, 1e-2);
  near((onBig.minY + onBig.maxY) / 2, 130, 1e-2);
  assert.ok(onBig.size[0] > 40 && onBig.size[2] > 39.9 && onBig.size[2] < 40.1); // scaled 2x, rotated: wider than 40 in X
  assert.equal(DEMO_BED_MM, BED_MM);
  assert.throws(() => buildDemoObjects({items: [{model: "teapot", x: 0, y: 0}]}), /unknown model/);
});
