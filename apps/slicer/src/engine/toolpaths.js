/**
 * Turns the region plan of one layer into ordered moves (an OpList via OpsBuilder): per island walls, bridges, skin, infill;
 * then support; adhesion loops on the first layer; raft layers; and the vase-mode spiral.
 *
 * Feature ids come from settings.js FEATURES (looked up by name, never hard-coded).
 */
import {FEATURE_BY_NAME} from "./settings.js";
import {areaMm2, bounds, clipLines, difference, islandsOf, offset, outerOnly, pathToXY, pointInRegion} from "./clip.js";
import {orderLines, polylineLength, rotateLoop, seamIndex} from "./pathing.js";
import {infillPolylines, parallelLines} from "./patterns.js";
import {brimDistances, outlineLoops, skirtDistances} from "./adhesion.js";

const F = FEATURE_BY_NAME;
/** Skin lines run at 45 degrees and alternate by 90 degrees per layer (classic criss-cross). */
const SKIN_ANGLE_DEG = 45;
/** Fill lines may overlap the walls by this fraction of a line width so they bond. */
const FILL_OVERLAP_LINES = 0.15;
/** Travel hiding regions are the island shrunk by this fraction of a line width, so travels do not scrape the outer wall. */
const TRAVEL_INSET_LINES = 0.25;
/** Polyline pieces shorter than this fraction of a line width are dropped: they cannot hold a line of plastic. */
const MIN_PIECE_LINES = 0.5;
const BRIDGE_ANGLE_STEP_DEG = 15;
const HALF_TURN_DEG = 180;
const DEG = Math.PI / 180;
/** Support interface (roof) is dense but not solid so it peels off. */
const ROOF_DENSITY = 0.8;
/** Raft base lines are this many nozzle diameters wide and spaced slightly apart (coarse, quick to print, forgiving). */
const RAFT_BASE_WIDTH_NOZZLES = 1.6;
const RAFT_BASE_SPACING_FACTOR = 1.15;
const RAFT_BASE_ANGLE_DEG = 0;
const PERPENDICULAR_DEG = 90;

/**
 * Pure function. Feed rate (mm/s) of a feature on a given layer.
 * @param {object} s settings
 * @param {number} feature feature id
 * @param {boolean} firstLayer whether this is printed layer 0 (then the first-layer speed applies)
 * @example featureSpeed({speedOuterWall: 40, speedFirstLayer: 20}, 1, false) // 40
 */
export function featureSpeed(s, feature, firstLayer) {
  if (firstLayer) return s.speedFirstLayer;
  switch (feature) {
    case F["WALL-OUTER"]: return s.speedOuterWall;
    case F["WALL-INNER"]: return s.speedInnerWall;
    case F.SKIN: return s.speedSkin;
    case F.FILL: return s.speedInfill;
    case F.SUPPORT: case F["SUPPORT-INTERFACE"]: return s.speedSupport;
    case F.BRIDGE: return s.speedBridge;
    case F.SKIRT: return s.speedFirstLayer;
    case F.RAFT: return s.speedSkin;
    default: throw new Error("No speed for feature " + feature);
  }
}

/**
 * Pure function. Angle (degrees, 0..180) of bridge lines for a region: the direction in which the region is shortest,
 * so every line is anchored at both ends.
 * @param {Float64Array[]} loops boundary loops (xy, mm)
 * @example bridgeAngle([Float64Array.of(0, 0, 30, 0, 30, 5, 0, 5)]) // 90
 */
export function bridgeAngle(loops) {
  let best = 0, bestExtent = Infinity;
  for (let a = 0; a < HALF_TURN_DEG; a += BRIDGE_ANGLE_STEP_DEG) {
    const c = Math.cos(a * DEG), s = Math.sin(a * DEG);
    let lo = Infinity, hi = -Infinity;
    for (const l of loops) for (let i = 0; i < l.length; i += 2) { const u = l[i] * c + l[i + 1] * s; lo = Math.min(lo, u); hi = Math.max(hi, u); }
    if (hi - lo < bestExtent - 1e-9) { bestExtent = hi - lo; best = a; }
  }
  return best;
}

/**
 * Query-free helper. Island records of a region: boundary loops, bounding box, and a lazily built "travel hiding" loop set.
 * @param {object[][]} region
 * @param {number} lineWidth mm
 * @returns {{region: object[][], loops: Float64Array[], box: object, centre: number[], travel: () => Float64Array[]}[]}
 */
export function makeIslands(region, lineWidth) {
  return islandsOf(region).map(island => {
    const box = bounds(island);
    let travelLoops = null;
    return {
      region: island,
      loops: island.map(pathToXY),
      box,
      centre: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2],
      travel: () => (travelLoops ??= offset(island, -TRAVEL_INSET_LINES * lineWidth).map(pathToXY)),
    };
  });
}

/**
 * Query. Index of the island containing the point (even-odd); falls back to the island whose box centre is nearest.
 * @example locate(islands, 5, 5) // 0
 */
export function locate(islands, x, y) {
  let nearest = 0, nearestD = Infinity;
  for (let i = 0; i < islands.length; i++) {
    const {box, region, centre} = islands[i];
    if (x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY && pointInRegion(x, y, region)) return i;
    const d = (centre[0] - x) ** 2 + (centre[1] - y) ** 2;
    if (d < nearestD) { nearestD = d; nearest = i; }
  }
  return nearest;
}

/**
 * Pure function. A point well inside a polyline (the middle vertex, or the middle of the only segment).
 * @example polylineMiddle(Float64Array.of(0, 0, 4, 0)) // [2, 0]
 */
export function polylineMiddle(xy) {
  const n = xy.length / 2;
  if (n === 2) return [(xy[0] + xy[2]) / 2, (xy[1] + xy[3]) / 2];
  const m = n >> 1;
  return [xy[2 * m], xy[2 * m + 1]];
}

/** Per-layer printer of one layer's plan. Holds the builder, settings and the seam memory between layers. */
export class LayerPrinter {
  /**
   * @param {OpsBuilder} builder
   * @param {object} s flat settings
   */
  constructor(builder, s) {
    this.b = builder;
    this.s = s;
    this.previousSeams = [];
    this.nextSeams = [];
    this.minPiece = MIN_PIECE_LINES * s.lineWidth;
  }

  /** Command. Prints ordered lines (nearest-neighbour from the nozzle), skipping tiny pieces. */
  printLines(lines, feature, speed, width, region) {
    const usable = lines.filter(l => polylineLength(l) >= this.minPiece);
    for (const line of orderLines(usable, this.b.x, this.b.y)) this.b.polyline(line, false, feature, speed, width, region);
  }

  /**
   * Command. Prints closed loops starting at their seams, nearest loop first.
   * @param {Float64Array[]} loops closed loops (not repeating the first point)
   * @param {number} level wall level (0 = outer), indexes the seam memory
   */
  printLoops(loops, feature, speed, level, region) {
    const pending = loops.slice();
    const fixed = this.s.seam !== "nearest";
    const starts = fixed ? pending.map(l => seamIndex(l, this.s.seam, this.b.x, this.b.y, this.previousSeams[level] || [])) : null;
    while (pending.length) {
      let best = 0, bestD = Infinity, bestStart = 0;
      for (let i = 0; i < pending.length; i++) {
        const start = fixed ? starts[i] : seamIndex(pending[i], "nearest", this.b.x, this.b.y, []);
        const d = (pending[i][2 * start] - this.b.x) ** 2 + (pending[i][2 * start + 1] - this.b.y) ** 2;
        if (d < bestD) { bestD = d; best = i; bestStart = start; }
      }
      const loop = rotateLoop(pending[best], bestStart);
      (this.nextSeams[level] ??= []).push([loop[0], loop[1]]);
      this.b.polyline(loop, true, feature, speed, this.s.lineWidth, region);
      pending.splice(best, 1);
      if (fixed) starts.splice(best, 1);
    }
  }

  /**
   * Query-free. Fill lines of a pattern clipped to a region.
   * @param {object[][]} region area to fill
   * @param {number} overlap mm the region grows before clipping
   * @param {(box: object) => Float64Array[]} generate pattern generator for the box of the grown region
   * @returns {Float64Array[]} clipped polylines
   */
  clippedFill(region, overlap, generate) {
    const grown = offset(region, overlap);
    const box = bounds(grown);
    return box ? clipLines(generate(box), grown) : [];
  }

  /** Query-free. Solid lines (spacing = line width) at an angle, clipped to a region. */
  solidFill(region, angleDeg, spacing = this.s.lineWidth) {
    return this.clippedFill(region, FILL_OVERLAP_LINES * this.s.lineWidth, box => parallelLines(box, angleDeg, spacing));
  }

  /** Query-free. Sparse infill lines for the configured pattern and density, clipped to a region. */
  sparseFill(region, layerIndex, z, density = this.s.infillDensity / 100, pattern = this.s.infillPattern, angleDeg = this.s.infillAngle) {
    if (density <= 0) return [];
    if (density >= 1) return this.solidFill(region, angleDeg + PERPENDICULAR_DEG * (layerIndex & 1));
    return this.clippedFill(region, FILL_OVERLAP_LINES * this.s.lineWidth, box => infillPolylines({
      pattern, box, density, lineWidth: this.s.lineWidth, angleDeg, layerIndex, z,
    }));
  }

  /** Query-free. Solid skin lines of a region, alternating 90 degrees per layer. */
  solidFillOf(region, layerIndex) {
    return region.length ? this.solidFill(region, SKIN_ANGLE_DEG + PERPENDICULAR_DEG * (layerIndex & 1)) : [];
  }

  /** Query-free. Bridge lines of a region: each island gets lines along its shortest direction. */
  bridgeLines(region) {
    const lines = [];
    for (const island of makeIslands(region, this.s.lineWidth)) lines.push(...this.solidFill(island.region, bridgeAngle(island.loops)));
    return lines;
  }

  /** Command. Prints loops of an adhesion feature (skirt/brim) in the given order. */
  printOutlines(loops, firstLayer) {
    for (const loop of loops) this.b.polyline(loop, true, F.SKIRT, featureSpeed(this.s, F.SKIRT, firstLayer), this.s.lineWidth, null);
  }
}

/**
 * Near-pure function. Groups items (loops, lines or regions) by the island that contains them.
 * @param {object[]} islands from makeIslands
 * @param {any[]} items things to group
 * @param {(item: any) => number[]} pointOf representative point [x, y] of an item
 * @returns {any[][]} one list per island
 */
function groupByIsland(islands, items, pointOf) {
  const groups = islands.map(() => []);
  for (const item of items) { const [x, y] = pointOf(item); groups[locate(islands, x, y)].push(item); }
  return groups;
}

/**
 * Pure function. Index of the not-yet-done island whose box centre is nearest to (x, y); the first one when the position is unknown.
 * @example nearestIsland([{centre: [0, 0]}, {centre: [9, 9]}], new Set([0]), 0, 0) // 1
 */
export function nearestIsland(islands, done, x, y) {
  let best = -1, bestD = Infinity;
  for (let i = 0; i < islands.length; i++) {
    if (done.has(i)) continue;
    const d = Number.isNaN(x) ? 0 : (islands[i].centre[0] - x) ** 2 + (islands[i].centre[1] - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/**
 * Command. Prints everything of one model layer (islands, support, adhesion on the first layer).
 * @param {LayerPrinter} lp printer whose builder has had startLayer called
 * @param {object} L layer plan: {k, printIndex, z, F, walls, skin, bridge, sparse, supportBody, supportRoof, firstPrinted, outlines}
 */
export function printModelLayer(lp, L) {
  const {s, b} = lp;
  const first = L.printIndex === 0;
  lp.nextSeams = [];
  if (L.outlines && L.outlines.length) lp.printOutlines(L.outlines, first);

  const islands = makeIslands(L.F, s.lineWidth);
  const wallLoops = L.walls.map(level => groupByIsland(islands, level.map(pathToXY), l => [l[0], l[1]]));
  const skinGroups = groupByIsland(islands, lp.solidFillOf(L.skin, L.k), polylineMiddle);
  const bridgeGroups = groupByIsland(islands, lp.bridgeLines(L.bridge), polylineMiddle);
  const infillGroups = groupByIsland(islands, lp.sparseFill(L.sparse, L.k, L.modelZ), polylineMiddle);

  const done = new Set();
  while (done.size < islands.length) {
    const next = nearestIsland(islands, done, b.x, b.y);
    done.add(next);
    const region = islands[next].travel();
    const levels = L.walls.map((_, level) => level);
    const order = s.outerWallFirst ? levels : levels.slice().reverse();
    const printWalls = () => {
      for (const level of order) {
        const feature = level === 0 ? F["WALL-OUTER"] : F["WALL-INNER"];
        lp.printLoops(wallLoops[level][next], feature, featureSpeed(s, feature, first), level, region);
      }
    };
    printWalls();
    lp.printLines(bridgeGroups[next], F.BRIDGE, featureSpeed(s, F.BRIDGE, first), s.lineWidth, region);
    lp.printLines(skinGroups[next], F.SKIN, featureSpeed(s, F.SKIN, first), s.lineWidth, region);
    lp.printLines(infillGroups[next], F.FILL, featureSpeed(s, F.FILL, first), s.lineWidth, region);
  }
  lp.previousSeams = lp.nextSeams;
  printSupport(lp, L, first);
}

/** Command. Prints the support body (grid) and interface (dense alternating lines) of a layer, island by island. */
function printSupport(lp, L, first) {
  const {s} = lp;
  if (!L.supportBody.length) return;
  const body = L.supportRoof.length ? difference(L.supportBody, L.supportRoof) : L.supportBody;
  const bodyLines = body.length ? lp.sparseFill(body, L.k, L.modelZ, s.supportDensity / 100, "grid", 0) : [];
  const roofLines = L.supportRoof.length ? lp.sparseFill(L.supportRoof, L.k, L.modelZ, ROOF_DENSITY, "lines", 0) : [];
  const islands = makeIslands(L.supportBody, s.lineWidth);
  const bodyGroups = groupByIsland(islands, bodyLines, polylineMiddle);
  const roofGroups = groupByIsland(islands, roofLines, polylineMiddle);
  for (let i = 0; i < islands.length; i++) {
    const region = islands[i].travel();
    lp.printLines(roofGroups[i], F["SUPPORT-INTERFACE"], featureSpeed(s, F["SUPPORT-INTERFACE"], first), s.lineWidth, region);
    lp.printLines(bodyGroups[i], F.SUPPORT, featureSpeed(s, F.SUPPORT, first), s.lineWidth, region);
  }
}

/**
 * Command. Prints one raft layer: dense or coarse parallel lines over the raft region.
 * @param {LayerPrinter} lp
 * @param {object} R {r (raft layer index), printIndex, region (raft footprint), outlines}
 */
export function printRaftLayer(lp, R) {
  const {s} = lp;
  const base = R.r === 0;
  const width = base ? RAFT_BASE_WIDTH_NOZZLES * s.nozzleDiameter : s.lineWidth;
  const spacing = base ? width * RAFT_BASE_SPACING_FACTOR : s.lineWidth;
  const angle = RAFT_BASE_ANGLE_DEG + PERPENDICULAR_DEG * (R.r & 1);
  if (R.outlines && R.outlines.length) lp.printOutlines(R.outlines, R.printIndex === 0);
  const islands = makeIslands(R.region, s.lineWidth);
  const lines = lp.clippedFill(R.region, 0, box => parallelLines(box, angle, spacing));
  const groups = groupByIsland(islands, lines, polylineMiddle);
  const speed = featureSpeed(s, F.RAFT, R.printIndex === 0);
  islands.forEach((island, i) => lp.printLines(groups[i], F.RAFT, speed, width, island.travel()));
}

/**
 * Command. Prints one vase-mode spiral layer: the outer wall of the largest island, rising by one layer height over one lap.
 * @param {LayerPrinter} lp
 * @param {object} V {outer (wall centre-line region), z (layer top), height, continuous}
 * @returns {boolean} false when the layer has no contour
 */
export function printVaseLayer(lp, V) {
  const {s, b} = lp;
  const outers = outerOnly(V.outer);
  if (!outers.length) return false;
  let biggest = outers[0];
  for (const p of outers) if (areaMm2([p]) > areaMm2([biggest])) biggest = p;
  const loop = pathToXY(biggest);
  const n = loop.length / 2;
  const start = seamIndex(loop, "nearest", b.x, b.y, []);
  const pts = rotateLoop(loop, start);
  const zBase = V.z - V.height;
  const speed = featureSpeed(s, F["WALL-OUTER"], false);
  if (!V.continuous) b.travel(pts[0], pts[1], null);
  else b.extrude(pts[0], pts[1], zBase, F["WALL-OUTER"], speed, s.lineWidth);
  const perimeter = polylineLength(Float64Array.from([...pts, pts[0], pts[1]]));
  let walked = 0;
  for (let i = 1; i <= n; i++) {
    const x = pts[(2 * i) % (2 * n)], y = pts[(2 * i + 1) % (2 * n)];
    walked += Math.hypot(x - b.x, y - b.y);
    b.extrude(x, y, zBase + V.height * (walked / perimeter), F["WALL-OUTER"], speed, s.lineWidth);
  }
  return true;
}

/**
 * Pure function. Adhesion loops (skirt or brim) of the first layer.
 * @param {object[][]} footprint footprint region of what touches the bed
 * @param {object} s settings
 * @returns {Float64Array[]} loops in print order
 */
export function adhesionLoops(footprint, s) {
  if (!footprint.length) return [];
  if (s.adhesion === "brim") return outlineLoops(footprint, brimDistances(s));
  if (s.adhesion === "skirt" || s.adhesion === "raft") return outlineLoops(footprint, skirtDistances(s));
  return [];
}
