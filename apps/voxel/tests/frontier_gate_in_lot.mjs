// A road's end (travel.js roadLine: where a party leaves the first town's reach) can lie inside the second town, on one of its lots or ruins. wayfarers.js pathOf then found no lane from the gate to the store
// ("no walkable lane between the store and the gate of Hollowmouth": the page's live plan 30 days after year 100, 11 of 352 legs, gate 198.8,585.2 inside the ruin lot 196,580-202,586). A gate in a lot now
// stands on the nearest open cell (pathfind.js gateOpen). Real Wayfarers.pathOf on two towns 60 blocks apart whose reaches meet on the road, the second with a ruin over the gate.
// Run: node tests/frontier_gate_in_lot.mjs   Exit code 1 on a failure.
import {Wayfarers} from "../src/game/frontier/world/wayfarers.js";
import {gateOpen} from "../src/game/frontier/world/pathfind.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const REACH = 40, DISTANCE = 60, ROAD_STOP = 2, GATE_X = REACH + ROAD_STOP, RUIN_HALF = 4; // the gate is where the road leaves town 0's reach, and lies inside town 1's
const town = (id, cx, lots) => ({id, name: "Town" + id, cx, cz: 0, reach: REACH, lots, stock: {}, wall: 0});
const ruin = {kind: "ruin:house", x0: GATE_X - RUIN_HALF, z0: -RUIN_HALF, x1: GATE_X + RUIN_HALF, z1: RUIN_HALF};
const towns = [town(0, 0, []), town(1, DISTANCE, [ruin])];
const road = {a: 0, b: 1, segs: [{x0: 0, z0: 0, x1: DISTANCE, z1: 0}]};
const openOf = t => (x, z) => !t.lots.some(l => x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1);
const failures = [];
const self = {rt: {avatars: {version: 1, openOf}, plan: {towns, roads: [road]}, goods: []}, paths: new Map(), pathVersion: 1, reported: new Set(), fail: (key, text) => failures.push(text)};
const path = Wayfarers.prototype.pathOf.call(self, {id: 1, kind: "trade", good: null, legs: [{from: 0, to: 1}]}, 0);

check(failures.length === 0 && path !== null, `a gate inside a ruin has a lane (${failures.join("; ") || "no failure"})`);
const last = path?.pts.at(-1);
check(!!last && openOf(towns[1])(Math.floor(last[0]), Math.floor(last[1])) && path.pts.length > 1, "and the lane ends on open ground at the store");
check(JSON.stringify(gateOpen(() => true, [3.2, 2.7])) === "[3.2,2.7]", "an open gate is used as it is");
const thrown = (() => { try { gateOpen(() => false, [0.5, 0.5]); return null; } catch (e) { return e.message; } })(); // the throw is what is checked here
check(/no open cell within 12 blocks/.test(thrown ?? ""), `a gate with no open cell within the radius throws with words (${thrown})`);
console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
