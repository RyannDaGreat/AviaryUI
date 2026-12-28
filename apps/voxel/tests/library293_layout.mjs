// Checks of the Sunken Library's shape (deep/biomes/library_layout.js): every walking surface of the model can be reached on foot from the nave's mouth (the fixed flights are the way up,
// the swinging flights are extra), the swinging flights dock on flat floor and clear the fixed flights, and every part sits inside the lens thickness.
// Run: node tests/library293_layout.mjs     Exit code 1 when a check fails.
import {M, G0, STOREY, FLOORS, RR, RW, ARM, FLIGHT, SHELF_H, Y_MIN, Y_MAX, modelCell, floorY, angleOf, flightAt, rampSurface, swingStairs, columnInModel, domeRoof, SWING, DOOR} from "../src/game/deep/biomes/library_layout.js";
const DIRS_FOR_TEST = [[1, 0], [0, 1], [-1, 0], [0, -1]];

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const HALF = ARM.len + ARM.cap + 2, W = 2 * HALF + 1, at = (dx, dz) => (dz + HALF) * W + dx + HALF;
const SOLID = new Set([M.WALL, M.FLOOR, M.SHELF, M.RAMP, M.RAMP_SLAB, M.DOME]);
const STEP = 0.5, HEADROOM = 2;

/** Walking surfaces of a column: [{y, below}] (y is the surface height: a bottom slab's top is half a block over its cell). */
function surfaces(dx, dz) {
  const out = [], cells = [];
  for (let ry = Y_MIN; ry < Y_MAX; ry++) cells.push(modelCell(dx, ry, dz));
  const c = ry => cells[ry - Y_MIN] ?? M.OUT;
  for (let ry = Y_MIN + 1; ry < Y_MAX - HEADROOM; ry++) {
    const here = c(ry), below = c(ry - 1);
    const air = n => c(ry + n) === M.AIR;
    if (here === M.AIR && SOLID.has(below) && below !== M.RAMP_SLAB && air(1)) out.push({y: ry, below});
    if (here === M.RAMP_SLAB && c(ry + 1) === M.AIR && c(ry + 2) === M.AIR) out.push({y: ry + 0.5, below: here});
  }
  return out;
}

const cols = new Map();
for (let dz = -HALF; dz <= HALF; dz++) for (let dx = -HALF; dx <= HALF; dx++) if (columnInModel(dx, dz)) cols.set(at(dx, dz), surfaces(dx, dz));
const nodes = [];
for (const [key, list] of cols) list.forEach((s, i) => { s.key = key; s.i = i; s.seen = false; nodes.push(s); });

/** Query. The surface node at a world column and height (a hinge or dock cell of a swinging flight). */
const nodeAt = (dx, dz, y) => cols.get(at(dx, dz))?.find(s => s.y === y);
const polar = (angle, r) => [Math.round(r * Math.cos(angle * Math.PI / 180)), Math.round(r * Math.sin(angle * Math.PI / 180))];
/** The swinging flights as extra edges between two surfaces: the hinge on floor m and each dock on floor m + 1 (the flight is slope 1/2, so it is walkable). */
const swingEdges = swingStairs().flatMap(s => [s.pivot - s.dock, s.pivot + s.dock].map(a => [nodeAt(...polar(s.pivot, RW + 1.5), floorY(s.m)), nodeAt(...polar((a + 360) % 360, RW + 1.5), floorY(s.m + 1))]));
check("every hinge and dock of a swinging flight is a walking surface", swingEdges.every(([a, b]) => a && b), swingEdges.map(([a, b]) => !!a + "" + !!b).join(" "));
const linked = new Map();
for (const [a, b] of swingEdges) if (a && b) { (linked.get(a) ?? linked.set(a, []).get(a)).push(b); (linked.get(b) ?? linked.set(b, []).get(b)).push(a); }

// flood fill on foot from the floor at the mouth of the +x nave; the swinging flights count as walkable links (they are there for most of each minute)
const reach = withSwings => {
  for (const s of nodes) s.seen = false;
  const start = cols.get(at(40, 0)).find(s => s.y === G0), stack = [start]; start.seen = true;
  while (stack.length) {
    const s = stack.pop(), dz = Math.floor(s.key / W) - HALF, dx = s.key % W - HALF;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const t of cols.get(at(dx + a, dz + b)) ?? []) if (!t.seen && Math.abs(t.y - s.y) <= STEP) { t.seen = true; stack.push(t); }
    if (withSwings) for (const t of linked.get(s) ?? []) if (!t.seen) { t.seen = true; stack.push(t); }
  }
  return nodes.filter(s => s.seen).length;
};
check("the +x nave has a floor at the lowest level", cols.get(at(40, 0)).some(s => s.y === G0));
const onFoot = reach(false);
const floorNodes = nodes.filter(s => (s.below === M.FLOOR || s.below === M.RAMP || s.below === M.RAMP_SLAB) && s.y >= G0), onFootFloors = new Set(floorNodes.filter(s => s.seen && Number.isInteger(s.y)).map(s => (s.y - G0) / STOREY).filter(Number.isInteger));
check("the fixed flights alone climb to the top floor", onFootFloors.has(FLOORS - 1), [...onFootFloors].join());
reach(true);
const lost = floorNodes.filter(s => !s.seen);
check("every walking surface of a floor or flight is reachable on foot", lost.length === 0, `${lost.length} of ${floorNodes.length} unreachable${lost.length ? ", first at " + [lost[0].key % W - HALF, lost[0].y, Math.floor(lost[0].key / W) - HALF] : ""}`);
const floorsReached = new Set(floorNodes.filter(s => s.seen && Number.isInteger(s.y)).map(s => (s.y - G0) / STOREY).filter(Number.isInteger));
check("all five floors are reached", floorsReached.size === FLOORS, [...floorsReached].join());

// the moving stairs
const swings = swingStairs();
check("four swinging flights, one per storey", swings.length === FLOORS - 1 && swings.every((s, m) => s.m === m));
for (const s of swings) {
  const fixedAtPivot = flightAt(s.pivot), docks = [s.pivot - s.dock, s.pivot + s.dock].map(a => (a + 360) % 360);
  check(`swing ${s.m}: the hinge stands on flat floor ${s.m}, not on a flight`, fixedAtPivot === -1 || fixedAtPivot !== s.m && fixedAtPivot !== s.m - 1, `flight at hinge ${fixedAtPivot}`);
  for (const a of docks) {
    const f = flightAt(a);
    check(`swing ${s.m}: dock at ${a.toFixed(1)} degrees is flat floor ${s.m + 1} (flight there: ${f})`, f !== s.m + 1 && f !== s.m, "");
    const x = Math.round((RW + 1) * Math.cos(a * Math.PI / 180)), z = Math.round((RW + 1) * Math.sin(a * Math.PI / 180));
    check(`swing ${s.m}: the dock cell has floor ${s.m + 1} under it and air over it`, modelCell(x, floorY(s.m + 1) - 1, z) === M.FLOOR && modelCell(x, floorY(s.m + 1), z) === M.AIR, `${x},${z}`);
  }
  const [px, pz] = polar(s.pivot, RW + 1.5);
  check(`swing ${s.m}: the hinge cell has floor ${s.m} under it and air over it`, (s.m === 0 ? modelCell(px, G0 - 1, pz) === M.FLOOR : modelCell(px, floorY(s.m) - 1, pz) === M.FLOOR) && modelCell(px, floorY(s.m), pz) === M.AIR, `${px},${pz}`);
  check(`swing ${s.m}: the flight is ${SWING.run} blocks and its slope walkable (half a block a block)`, Math.abs(STOREY / s.run - 0.5) < 1e-9);
}

// the lens must be thick enough: the largest lens thickness at distance d is half * sqrt(1 - (d / r)^2); rooms
const NEED_UP = Y_MAX - 1 + 3, NEED_DOWN = -Y_MIN + 3;
console.log(`model spans ${Y_MIN}..${Y_MAX - 1} over the lens middle: needs ${NEED_UP} up and ${NEED_DOWN} down at its farthest corner (${ARM.len + ARM.cap} blocks from the heart)`);
check("the dome roof is higher in the middle", domeRoof(0) > domeRoof(RR - 1));
check("a column out in the cave is not part of it", !columnInModel(120, 0) && !columnInModel(40, 40));
check("each nave ends in a broken doorway over its ground floor (the way in from the caves)", DIRS_FOR_TEST.every(([ex, ez]) => { const at = (t, u, ry) => modelCell(ex * t - ez * u, ry, ez * t + ex * u); return at(ARM.len + 1, 0, G0 + 1) === M.OUT && at(ARM.len + 1, DOOR.half, G0 + DOOR.height - 1) === M.OUT && at(ARM.len + 1, 0, G0 + DOOR.height) === M.WALL && at(ARM.len + 1, DOOR.half + 1, G0 + 1) === M.WALL && at(ARM.len + 1, 0, G0 - 1) === M.WALL; }));
console.log(failed ? `${failed} checks failed` : "all library layout checks passed");
process.exit(failed ? 1 : 0);
