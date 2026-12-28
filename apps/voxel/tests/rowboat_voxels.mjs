// The rowboat model is voxels (owner msg 295: "Why is the boat made of a few squares overlapping, of which two glitch out on each other? ... It should be voxelated").
// Checks: the greedy box cover is exact and disjoint, the built hull geometry has no two faces in one plane facing the same way over the same area (z-fighting), the hull stays
// inside HULL, the seat and the oarlocks are where seat.js and the oar pivots say.
// Run: node tests/rowboat_voxels.mjs     Exit code 1 when a check fails.
globalThis.self = {postMessage() {}};
globalThis.Worker = class { constructor() { this.onmessage = null; } addEventListener() {} postMessage() {} terminate() {} };
const {greedyBoxes, anyOverlap} = await import("../src/game/boats/voxels.js");
const {rowboatCells, boxPlace, buildRowboat, rowWidth, inFootprint, COLUMNS, ROWS, VOXEL, disposeRowboat} = await import("../src/game/boats/model.js");
const {HULL} = await import("../src/game/boats/rowing.js");
const {SEAT_TOP, SEAT_Z, SEAT_LOCAL} = await import("../src/game/boats/seat.js");
const {installMobShading} = await import("../src/game/shaders/mob.js");
installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const EPS = 1e-4;

// greedyBoxes on small shapes
check("an L of three cells is two boxes", greedyBoxes([{at: [0, 0, 0], label: "a"}, {at: [1, 0, 0], label: "a"}, {at: [0, 0, 1], label: "a"}]).length === 2);
check("labels are never merged", greedyBoxes([{at: [0, 0, 0], label: "a"}, {at: [0, 0, 1], label: "b"}]).length === 2);
let thrown = false; try { greedyBoxes([{at: [0, 0, 0], label: "a"}, {at: [0, 0, 0], label: "a"}]); } catch { thrown = true; }
check("a cell given twice is an error", thrown);

// the rowboat's cover
const cells = rowboatCells(), boxes = greedyBoxes(cells), volume = boxes.reduce((n, b) => n + [0, 1, 2].reduce((v, k) => v * (b.hi[k] - b.lo[k]), 1), 0);
check("every cell is in exactly one box (total volume = cell count)", volume === cells.length, `${volume} vs ${cells.length}`);
check("the boxes do not overlap", !anyOverlap(boxes));
check("far fewer boxes than cells", boxes.length < cells.length / 5, `${boxes.length} boxes for ${cells.length} cells`);
check("the grid is the hull: odd columns, 26 rows for 2.6 blocks", COLUMNS % 2 === 1 && Math.abs(COLUMNS * VOXEL - HULL.width) < EPS && Math.abs(ROWS * VOXEL - HULL.length) < EPS, `${COLUMNS} x ${ROWS}`);
check("the bow is a point and the hull is full width from the middle on", rowWidth(0) === 1 && rowWidth(ROWS / 2) === COLUMNS && inFootprint(0, 0) && !inFootprint(1, 0) && !inFootprint(0, ROWS));
check("two oarlocks, two thwarts' worth of cells, a keel", cells.filter(c => c.label === "lock").length === 2 && cells.filter(c => c.label === "thwart").length > 0 && cells.filter(c => c.label === "keel").length > 0);

// the placed boxes stay inside the hull's length and width (+ the oarlocks' own cell)
const placed = boxes.map(boxPlace), extent = (k, f) => f(...placed.map(p => p.centre[k] + (f === Math.max ? 1 : -1) * p.size[k] / 2));
check("the hull spans HULL.length and HULL.width", Math.abs(extent(2, Math.max) - extent(2, Math.min) - HULL.length) < EPS && Math.abs(extent(0, Math.max) - extent(0, Math.min) - HULL.width) < EPS);
check("the floor is under the water surface's top: floor top at 0.02, keel under it", Math.abs(Math.max(...boxes.filter(b => b.label === "deck").map(b => boxPlace(b).centre[1] + boxPlace(b).size[1] / 2)) - 0.02) < EPS && extent(1, Math.min) < -0.1);

// the seat: the thwart under the rider is SEAT_TOP high and centred on SEAT_Z, between the walls
const thwart = boxes.filter(b => b.label === "thwart").map(boxPlace).filter(p => Math.abs(p.centre[2] - SEAT_Z) < 0.2);
check("a thwart top is at SEAT_TOP", thwart.length > 0 && thwart.every(p => Math.abs(p.centre[1] + p.size[1] / 2 - SEAT_TOP) < EPS));
const rowThwartZ = thwart.map(p => [p.centre[2] - p.size[2] / 2, p.centre[2] + p.size[2] / 2]);
check("the rowing thwart is centred on SEAT_Z", Math.abs((Math.min(...rowThwartZ.map(r => r[0])) + Math.max(...rowThwartZ.map(r => r[1]))) / 2 - SEAT_Z) < EPS);
check("the seat point is inside the hull (between the sides, over the floor)", Math.abs(SEAT_LOCAL[0]) < HULL.width / 2 - VOXEL && SEAT_LOCAL[1] > 0.02 && SEAT_LOCAL[1] < 0.42);

// the model: every part there, oarlocks under the pivots, nothing disposed that is shared
const part = buildRowboat(), lock = placed.find((p, i) => boxes[i].label === "lock");
check("the oar pivots sit on the oarlocks", [part.oars.left, part.oars.right].every((o, i) => Math.abs(o.position.x - (i ? 1 : -1) * 0.5) < EPS && Math.abs(o.position.y - lock.centre[1]) < EPS && Math.abs(o.position.z - lock.centre[2]) < EPS));
check("the seat object is at SEAT_LOCAL", part.seat.position.toArray().every((v, i) => Math.abs(v - SEAT_LOCAL[i]) < EPS));
const hullMesh = part.hull.children.find(o => o.geometry && o.geometry.userData.shared);
check("the hull is one shared mesh (a single draw call, shared by every boat)", hullMesh && buildRowboat().hull.children[0].geometry === hullMesh.geometry);

// z-fighting: no two quads of the hull geometry in one plane, facing the same way, with overlapping area
const geo = hullMesh.geometry, pos = geo.getAttribute("position"), faces = [];
for (let q = 0; q < pos.count; q += 4) {
  const p = [0, 1, 2, 3].map(i => [pos.getX(q + i), pos.getY(q + i), pos.getZ(q + i)]);
  const axis = [0, 1, 2].find(k => p.every(v => Math.abs(v[k] - p[0][k]) < EPS));
  const n = geo.getAttribute("normal"), sign = Math.sign(n.getX(q) + n.getY(q) + n.getZ(q));
  const u = [0, 1, 2].filter(k => k !== axis);
  faces.push({axis, sign, at: p[0][axis], lo: u.map(k => Math.min(...p.map(v => v[k]))), hi: u.map(k => Math.max(...p.map(v => v[k])))});
}
let clashes = 0;
for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
  const a = faces[i], b = faces[j];
  if (a.axis === b.axis && a.sign === b.sign && Math.abs(a.at - b.at) < EPS && a.lo[0] < b.hi[0] - EPS && b.lo[0] < a.hi[0] - EPS && a.lo[1] < b.hi[1] - EPS && b.lo[1] < a.hi[1] - EPS) clashes++;
}
check("no two faces share a plane, face the same way and overlap", clashes === 0, `${faces.length} faces, ${clashes} clashes`);
check("the geometry has a skin (texture) on every vertex", geo.getAttribute("skin")?.count === pos.count && Array.from({length: pos.count}, (_, i) => geo.getAttribute("skin").getZ(i)).every(f => f === 1));
disposeRowboat(part);
check("disposing a boat leaves the shared hull", hullMesh.geometry.userData.shared === true);

console.log(`hull: ${boxes.length} boxes, ${pos.count} vertices, ${cells.length} voxels`);
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
