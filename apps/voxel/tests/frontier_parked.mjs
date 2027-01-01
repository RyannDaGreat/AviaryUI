// A refused block waits until a block changes around it, not for a time. Run: node tests/frontier_parked.mjs
import {SiteCrews} from "../src/game/frontier/world/crew.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const listeners = [], world = {on: (type, fn) => { if (type === "block") listeners.push(fn); }}, changed = (x, y, z) => listeners.forEach(fn => fn(x, y, z));
const crews = new SiteCrews({g: {world}, clock: 0}), job = {key: "lot:t", townId: 0, ordered: false, remaining: () => [near, far], defer() {}};
const near = [10, 40, 10, 1], far = [60, 40, 60, 1];
crews.park(job, near, "no place to stand within reach of the block", "x"); crews.park(job, far, "no place to stand within reach of the block", "x");
check(crews.queueOf(job, []).length === 0, "both refused blocks are parked");
crews.rt.clock = 1000; // days later, nothing changed: still parked (no timer)
check(crews.queueOf(job, []).length === 0, "a day later with nothing changed, they are still parked");
changed(30, 40, 30);
check(crews.queueOf(job, []).length === 0, "a block changed 20 blocks away: nothing is let go");
changed(12, 41, 8);
check(crews.queueOf(job, []).join() === near.join() && crews.parked.has(far), "a block changed 2 blocks from one: that one is tried again, the other stays parked");
// a block refused because no way led to it (the body was somewhere else) is let go by a change near the body too
const stuck = [30, 40, 30, 1], body = {x: 45.5, y: 40, z: 45.5};
crews.park(job, stuck, "no way through to where the block goes", "x", body);
changed(70, 40, 70); check(crews.parked.has(stuck), "a change far from both the block and the builder lets nothing go");
changed(47, 41, 44);
check(!crews.parked.has(stuck), "a change 2 blocks from where the builder stood lets a block with no way to it go");
// a trip with no way through gives up only the block it was going to set: the rest of its armful go back to the queue
const a = [1, 40, 1, 1], b = [2, 40, 1, 1], c = [3, 40, 1, 1], trip = {cells: [a, b, c], done: [true, false, false]}, m = {mob: {body: {x: 0, y: 40, z: 0}}, trip};
crews.stow = () => {}; // nothing carried
crews.abandon({}, job, m, trip, "no way through to where the block goes", "x", true);
check(crews.parked.has(b) && !crews.parked.has(a) && !crews.parked.has(c) && m.trip === null, "a give-up parks only the first block not yet set (the one that failed)");
process.exit(failed ? 1 : 0);
