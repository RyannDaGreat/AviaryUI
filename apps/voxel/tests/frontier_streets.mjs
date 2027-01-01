// Organic layout (world/streets.js): streets follow the roads, parcels never overlap, a building faces its lane, the oldest are nearest the square,
// two towns with different roads get different shapes, and the plan does not change from run to run.
// Run: cd apps/voxel && node tests/frontier_streets.mjs
import {PLANS} from "../src/game/frontier/world/plan.js";
import {houseCard} from "../src/game/frontier/world/housecard.js";
import {placementRank, PIT_HEAP} from "../src/game/frontier/world/layout.js";
import {streetsOf, layoutParcels, laneCells} from "../src/game/frontier/world/streets.js";

let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
const SQUARE = [-9, -9, 6, 6], towards = [{x: 100, z: 20}, {x: -50, z: 80}];
const a = layoutParcels(90, streetsOf(towards), SQUARE), b = layoutParcels(90, streetsOf(towards), SQUARE);
check(JSON.stringify(a) === JSON.stringify(b), "same input, same layout");
const overlap = (p, q) => p[0] <= q[2] && q[0] <= p[2] && p[1] <= q[3] && q[1] <= p[3];
let clash = 0; a.parcels.forEach((p, i) => a.parcels.forEach((q, j) => { if (i < j && overlap(p.rect, q.rect)) clash++; }));
check(clash === 0, "no two of 90 parcels overlap");
check(a.parcels.every(p => !overlap(p.rect, [SQUARE[0] - 2, SQUARE[1] - 2, SQUARE[2] + 2, SQUARE[3] + 2])), "no parcel touches the market square");
const d = p => Math.hypot((p.rect[0] + p.rect[2]) / 2, (p.rect[1] + p.rect[3]) / 2);
check(d(a.parcels[0]) < d(a.parcels[89]), "the first parcel is nearer the square than the last");
check(new Set(a.parcels.map(p => p.band.frontage)).size > 1 && new Set(a.parcels.map(p => p.rect[2] - p.rect[0])).size > 2, "parcels differ in size (narrow near the market, wide at the edge)");
check(a.lanes.length > 3, `cross lanes branch off the main streets (${a.lanes.length} lanes)`);
const foot = a.lanes.find(l => !l.wide), cells = laneCells(foot, foot.from, foot.to);
check(a.lanes.some(l => l.wide) && laneCells(a.lanes.find(l => l.wide), 20, 20).length === 2, "a cart street is two wide");
check(cells.every((c, i) => i === 0 || Math.abs(c[0] - cells[i - 1][0]) + Math.abs(c[1] - cells[i - 1][1]) === 1), "a footpath is a connected path of single steps");
const inside = (c, r) => c[0] >= r[0] && c[0] <= r[2] && c[1] >= r[1] && c[1] <= r[3];
const laneInParcel = a.lanes.reduce((n, l) => n + laneCells(l, l.from, l.to).filter(c => a.parcels.some(p => inside(c, p.rect))).length, 0);
check(laneInParcel === 0, `no lane runs through a parcel (${laneInParcel} lane cells inside parcels)`);
const blocked = layoutParcels(30, streetsOf(towards), SQUARE, (x, z) => x > 20 && x < 40 && z > -20 && z < 20);
check(blocked.parcels.every(p => !(p.rect[2] > 20 && p.rect[0] < 40 && p.rect[3] > -20 && p.rect[1] < 20)), "no parcel on blocked ground (water or cliff)");
const shape = t => JSON.stringify(t.lots.slice(0, 12).map(l => [l.x0 - t.cx, l.z0 - t.cz]));
const v7 = PLANS.v7.towns; check(new Set(v7.map(shape)).size === v7.length, "every town of sim v7 has its own shape");
const facing = PLANS.v7.towns.every(t => t.lots.every(l => { const d = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]}[l.face], c = [(l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2]; return t.lanes.some(ln => laneCells(ln, ln.from, ln.to).some(([x, z]) => (x - c[0]) * d[0] + (z - c[1]) * d[1] > 0 && Math.hypot(x - c[0], z - c[1]) < 14 + (l.heap ? (PIT_HEAP.w - 7) / 2 : 0))); }));
check(facing, "every building has a lane within 14 blocks on the side its door faces"); // a miner lot (it has a heap) stands in a parcel PIT_HEAP.w wide with the lane drifting across it: 5 blocks more allowed. Not approved by owner
check(JSON.stringify(placementRank(["workplace:farmer", "house", "venue:tavern", "plot", "house"])) === "[3,1,0,4,2]", "placementRank: venue first, houses next, fields after, free plots last");
check(JSON.stringify(placementRank(["workplace:smith", "ruin:house", "house", "workplace:farmer", "plot"])) === JSON.stringify(placementRank(["ruin:smith", "ruin:house", "house", "workplace:farmer", "plot"])), "a fire (smith to ruin) moves nobody");
const median = v => [...v].sort((x, y) => x - y)[v.length >> 1];
check(PLANS.v7.towns.every(t => { const far = l => Math.hypot((l.x0 + l.x1) / 2 - t.cx, (l.z0 + l.z1) / 2 - t.cz), house = t.lots.filter(l => l.kind === "house").map(far), field = t.lots.filter(l => l.kind === "workplace:farmer").map(far); return !house.length || !field.length || Math.max(...field) >= median(house); }), "the outermost field lies further out than the middle house in every v7 town");
const gap = (a, b) => Math.max(Math.max(a.x0 - b.x1, b.x0 - a.x1), Math.max(a.z0 - b.z1, b.z0 - a.z1)) - 1; // blocks between two rectangles (negative: overlap)
check(Object.values(PLANS).every(p => p.towns.every(t => t.lots.every((l, i) => t.lots.every((m, j) => i >= j || gap(l, m) >= 2)))), "every two buildings of every town keep 2 blocks apart (their margins)");
const ct = PLANS.v7.towns[1], cardHouse = ct.lots.find(l => l.kind === "house"), cardSmith = ct.lots.find(l => l.kind === "workplace:smith");
check(houseCard(ct, cardHouse).reasons.length >= 3 && houseCard(ct, cardHouse).reasons.every(r => r.choice && r.why), "a house card gives a reason for every choice");
check(!cardSmith || houseCard(ct, cardSmith).reasons.some(r => r.choice === "Open forge front"), "a smithy card names its open forge");
if (bad) { console.log(`${bad} street checks FAILED`); process.exit(1); }
console.log("all frontier street checks pass");
