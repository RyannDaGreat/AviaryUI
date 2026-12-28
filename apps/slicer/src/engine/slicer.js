/**
 * Penguin Slicer engine entry point: `sliceObjects` turns placed triangle meshes and a flat settings object into G-code.
 *
 * Pipeline: layer heights -> slice every object per layer and union them -> support plan -> walls and skin regions ->
 * per printed layer (raft layers first) toolpaths -> G-code writer (layer-time slowdown, fan, retraction, estimate).
 */
import {SCHEMA, withDefaults} from "./settings.js";
import {clean, offset, outerOnly, union} from "./clip.js";
import {sliceMesh} from "./sliceMesh.js";
import {planSupport} from "./support.js";
import {computeWalls, planSkin} from "./regions.js";
import {footprint} from "./adhesion.js";
import {OpsBuilder} from "./ops.js";
import {LayerPrinter, adhesionLoops, printModelLayer, printRaftLayer, printVaseLayer} from "./toolpaths.js";
import {GcodeWriter} from "./writer.js";

const FLOATS_PER_TRIANGLE = 9;
/** Objects whose lowest point is above the bed by more than this (mm) get a "floating" warning. */
const FLOAT_TOLERANCE_MM = 0.01;
/** Progress shares of the stages (they sum to 1). */
const PROGRESS = {slice: 0.25, plan: 0.25, paths: 0.48, write: 0.02};
const POSITIVE_KEYS = ["layerHeight", "firstLayerHeight", "lineWidth", "nozzleDiameter", "filamentDiameter", "minSpeed", "speedOuterWall",
  "speedInnerWall", "speedInfill", "speedSkin", "speedSupport", "speedBridge", "speedFirstLayer", "speedTravel", "retractSpeed", "bedX", "bedY"];

/**
 * Pure function. Coerces and checks the flat settings: numbers must be finite, speeds and sizes positive.
 * @param {object} raw settings (missing keys take defaults)
 * @returns {object} checked settings
 * @example prepareSettings({layerHeight: 0.1}).layerHeight // 0.1
 */
export function prepareSettings(raw) {
  const s = withDefaults(raw);
  for (const {key, kind} of SCHEMA) {
    if (kind === "number") {
      s[key] = Number(s[key]);
      if (!Number.isFinite(s[key])) throw new Error("Setting " + key + " is not a number: " + raw[key]);
    } else if (kind === "bool") s[key] = Boolean(s[key]);
  }
  for (const key of POSITIVE_KEYS) if (!(s[key] > 0)) throw new Error("Setting " + key + " must be greater than 0 (got " + s[key] + ")");
  return s;
}

/**
 * Pure function. Layer plan of the model: slice heights (model space, layer mid) and printed layer tops/thicknesses (before any raft shift).
 * @param {number} maxZ top of the model (mm)
 * @param {number} firstHeight first layer thickness
 * @param {number} height other layers' thickness
 * @returns {{mid: number[], top: number[], thickness: number[]}} one entry per layer; layers continue while their mid height is below maxZ
 * @example planLayers(1, 0.2, 0.2).top.length // 5
 */
export function planLayers(maxZ, firstHeight, height) {
  const mid = [], top = [], thickness = [];
  for (let k = 0; ; k++) {
    const t = k === 0 ? firstHeight : height;
    const layerTop = firstHeight + k * height;
    const m = layerTop - t / 2;
    if (k > 0 && m >= maxZ) break;
    mid.push(m); top.push(layerTop); thickness.push(t);
  }
  return {mid, top, thickness};
}

/**
 * Query. Bounding box of all objects.
 * @returns {{minX, minY, minZ, maxX, maxY, maxZ}}
 */
function meshBounds(triangles) {
  const b = {minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity};
  for (let i = 0; i < triangles.length; i += 3) {
    const x = triangles[i], y = triangles[i + 1], z = triangles[i + 2];
    if (x < b.minX) b.minX = x; if (x > b.maxX) b.maxX = x;
    if (y < b.minY) b.minY = y; if (y > b.maxY) b.maxY = y;
    if (z < b.minZ) b.minZ = z; if (z > b.maxZ) b.maxZ = z;
  }
  return b;
}

/**
 * Command (reports progress, may throw "cancelled"). Slices every object and unions the results per layer.
 * @returns {object[][][]} model region per layer
 */
function sliceAll(objects, mids, s, warnings, tick) {
  let layers = mids.map(() => []);
  objects.forEach((obj, o) => {
    tick(o / objects.length, "Slicing " + obj.name);
    const {layers: sliced, openLoops} = sliceMesh(obj.triangles, mids);
    if (openLoops) warnings.push("Object \"" + obj.name + "\" is not watertight: " + openLoops + " open contour(s) were closed or skipped.");
    layers = layers.map((region, k) => (sliced[k].length ? (region.length ? union(region, sliced[k]) : sliced[k]) : region));
  });
  return layers.map(region => (region.length ? clean(region) : region));
}

/**
 * Command. Slices objects to G-code.
 * @param {object} args
 * @param {{name: string, triangles: Float32Array}[]} args.objects meshes already placed in bed coordinates (9 floats per triangle)
 * @param {object} args.settings flat settings (missing keys take defaults)
 * @param {(fraction: number, stage: string) => void} [args.onProgress] called at least once per layer
 * @param {() => boolean} [args.shouldCancel] polled once per layer; true aborts with Error("cancelled")
 * @returns {{gcode: string, layerCount: number, warnings: string[], stats: {timeS: number, filamentMm: number, filamentG: number, cost: number}}}
 */
export function sliceObjects({objects, settings, onProgress = () => {}, shouldCancel = () => false}) {
  const s = prepareSettings(settings);
  if (!objects || !objects.length) throw new Error("Nothing to slice: no objects.");
  for (const o of objects) if (!o.triangles || o.triangles.length < FLOATS_PER_TRIANGLE) throw new Error("Object \"" + o.name + "\" has no triangles.");
  const warnings = [];
  const stage = (start, share) => (fraction, label) => {
    if (shouldCancel()) throw new Error("cancelled");
    onProgress(start + share * fraction, label);
  };

  // ---- placement checks and layer plan
  const all = objects.map(o => meshBounds(o.triangles));
  const box = {
    minX: Math.min(...all.map(b => b.minX)), maxX: Math.max(...all.map(b => b.maxX)),
    minY: Math.min(...all.map(b => b.minY)), maxY: Math.max(...all.map(b => b.maxY)),
    minZ: Math.min(...all.map(b => b.minZ)), maxZ: Math.max(...all.map(b => b.maxZ)),
  };
  objects.forEach((o, i) => {
    const b = all[i];
    if (b.minX < 0 || b.minY < 0 || b.maxX > s.bedX || b.maxY > s.bedY) warnings.push("Object \"" + o.name + "\" is outside the bed.");
  });
  if (box.minZ < -FLOAT_TOLERANCE_MM) warnings.push("Part of the model is below the bed (z < 0) and is not printed.");
  if (box.minZ > FLOAT_TOLERANCE_MM) warnings.push("The model floats " + box.minZ.toFixed(2) + " mm above the bed.");
  if (box.maxZ <= 0) throw new Error("The model is entirely below the bed.");
  const plan = planLayers(box.maxZ, s.firstLayerHeight, s.layerHeight);

  // ---- slicing
  const F = sliceAll(objects, plan.mid, s, warnings, stage(0, PROGRESS.slice));
  let n = F.length;
  while (n > 1 && !F[n - 1].length) n--;
  F.length = n;
  if (!F.some(r => r.length)) throw new Error("Slicing produced no layers with material (is the mesh closed and above the bed?).");
  const emptyLayers = F.filter(r => !r.length).length;
  if (emptyLayers) warnings.push(emptyLayers + " empty layer(s) with nothing to print.");

  // ---- plan regions
  const tickPlan = stage(PROGRESS.slice, PROGRESS.plan);
  if (s.vaseMode && s.supportEnabled) warnings.push("Support is ignored in vase mode.");
  tickPlan(0, "Planning support");
  const support = s.supportEnabled && !s.vaseMode ? planSupport(F, s) : {body: F.map(() => []), roof: F.map(() => []), any: false};
  const wallCount = s.vaseMode ? 1 : Math.max(0, Math.round(s.wallCount));
  const walls = [], inner = [];
  let thinLayers = 0;
  F.forEach((region, k) => {
    tickPlan(0.2 + 0.6 * k / n, "Walls, layer " + (k + 1));
    const w = computeWalls(region, wallCount, s.lineWidth);
    if (region.length && wallCount > 0 && !w.walls.length) thinLayers++;
    walls.push(w.walls); inner.push(w.inner);
  });
  if (thinLayers) warnings.push("Features thinner than one line width were dropped on " + thinLayers + " layer(s).");
  tickPlan(0.8, "Skin and infill regions");
  const skin = planSkin(inner, F, support.body, s);
  if (s.vaseMode && F.some((r, k) => k >= s.bottomLayers && walls[k][0] && outerOnly(walls[k][0]).length > 1)) {
    warnings.push("Vase mode prints one continuous spiral: only the largest island of each layer is printed.");
  }

  // ---- adhesion and raft
  const raftWanted = s.adhesion === "raft" ? Math.max(0, Math.round(s.raftLayers)) : 0;
  const base = footprint(F[0], support.body[0]);
  let raftRegion = [];
  if (raftWanted) {
    raftRegion = outerOnly(offset(base, s.raftMargin));
    if (!raftRegion.length) warnings.push("Raft skipped: the first layer is empty.");
  }
  const raftCount = raftRegion.length ? raftWanted : 0;
  const raftTop = raftCount ? s.firstLayerHeight + (raftCount - 1) * s.layerHeight : 0;
  const zShift = raftCount ? raftTop + s.raftAirGap : 0;
  const totalHeight = zShift + plan.top[n - 1];
  if (totalHeight > s.maxZ) warnings.push("The print is " + totalHeight.toFixed(1) + " mm tall, above the build height " + s.maxZ + " mm.");
  const outlinesRegion = raftCount ? raftRegion : base;
  const outlines = adhesionLoops(outlinesRegion, s);

  // ---- toolpaths and G-code
  const tickPaths = stage(PROGRESS.slice + PROGRESS.plan, PROGRESS.paths);
  const builder = new OpsBuilder(s);
  const printer = new LayerPrinter(builder, s);
  const writer = new GcodeWriter(s);
  const totalLayers = raftCount + n;
  for (let r = 0; r < raftCount; r++) {
    tickPaths(r / totalLayers, "Raft layer " + (r + 1));
    const thickness = r === 0 ? s.firstLayerHeight : s.layerHeight;
    const z = r === 0 ? s.firstLayerHeight : s.firstLayerHeight + r * s.layerHeight;
    builder.startLayer({index: r, z, height: thickness, zStart: z, continuous: false});
    printRaftLayer(printer, {r, printIndex: r, region: raftRegion, outlines: r === 0 ? outlines : []});
    writer.addLayer(builder.finishLayer());
  }
  let spiralActive = false;
  for (let k = 0; k < n; k++) {
    const p = raftCount + k;
    tickPaths(p / totalLayers, "Layer " + (p + 1) + " of " + totalLayers);
    const z = zShift + plan.top[k], height = plan.thickness[k];
    const spiral = s.vaseMode && k >= Math.max(0, Math.round(s.bottomLayers)) && F[k].length > 0;
    builder.startLayer({index: p, z, height, zStart: spiral ? z - height : z, continuous: spiral && spiralActive});
    if (spiral) {
      spiralActive = printVaseLayer(printer, {outer: walls[k][0] || [], z, height, continuous: spiralActive});
    } else {
      spiralActive = false;
      printModelLayer(printer, {
        k, printIndex: p, modelZ: plan.top[k] - height / 2, F: F[k], walls: walls[k], skin: skin[k].skin, bridge: skin[k].bridge,
        sparse: skin[k].sparse, supportBody: support.body[k], supportRoof: support.roof[k], outlines: k === 0 && !raftCount ? outlines : [],
      });
    }
    writer.addLayer(builder.finishLayer());
  }
  stage(1 - PROGRESS.write, PROGRESS.write)(0, "Writing G-code");
  const {gcode, stats} = writer.finish();
  onProgress(1, "Done");
  return {gcode, layerCount: writer.layerCount, warnings, stats};
}
