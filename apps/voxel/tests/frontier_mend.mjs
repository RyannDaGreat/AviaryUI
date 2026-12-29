// Mender (world/mend.js): pairs lots with buildings, mend percent, and the whole loop against a fake world: blast half a house, the command carries the share,
// blocks come back in repair order as the mend progresses, nothing comes back with no progress, nothing is sent for an intact or unloaded lot. Run: node tests/frontier_mend.mjs
import {Mender, pairBuildings, mendPercent} from "../src/game/frontier/world/mend.js";
import {modelOf} from "../src/game/frontier/world/underway.js";
import {repairWords} from "../src/game/frontier/world/diagnose.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const LOT = {kind: "house", x0: 100, z0: 100, x1: 106, z1: 106, face: "s"}, TOWN = {id: 0, biome: "plains", lots: [LOT]};
const model = modelOf(TOWN, LOT, "house"), total = model.blocks.length;
check(pairBuildings({lots: [{kind: "house"}, {kind: "workplace:smith"}, {kind: "plot"}]}, {buildings: {list: [{id: 5, kind: "workplace", job: "smith"}, {id: 2, kind: "house", job: null}]}}).map(p => p.building.id).join() === "2,5", "pairBuildings pairs by kind and order");
check(mendPercent({id: 3, damage: 0.2}, [{kind: "repair", mend: 3, daysDone: 1, daysTotal: 4}]) === 25 && mendPercent({id: 3, damage: 0}, []) === 100, "mendPercent");
check(repairWords({progress: [{kind: "repair", mend: 4, daysDone: 1, daysTotal: 3, stalled: "no builders"}]}) === "Mending a building (1 of 3 days, stalled: no builders)" && repairWords({progress: []}) === null, "repairWords says why a mend is stalled");

const world = new Map(model.blocks.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
const rt = {live: {todo: [], put: (x, y, z, id) => world.set(`${x},${y},${z}`, id)}, g: {world: {getBlock: (x, y, z) => world.get(`${x},${y},${z}`) ?? 0}}, sent: [], sim: {command: async c => { rt.sent.push(c); }}};
const mender = new Mender(rt);
let building = {id: 7, kind: "house", job: null, damage: 0}, progress = [];
const snap = () => ({towns: [{buildings: {list: [building], progress}}]});
const scan = () => mender.scan({towns: [TOWN]}, snap());
await scan();
check(rt.sent.length === 0, "an intact house sends nothing");
const half = model.blocks.slice(total >> 1); // the upper half of the build order goes (a blast)
for (const [x, y, z] of half) world.delete(`${x},${y},${z}`);
rt.live.todo = [1]; await scan(); check(rt.sent.length === 0, "nothing is judged while a repaint is queued"); rt.live.todo = [];
await scan(); check(rt.sent.length === 0, "a loss seen once is not yet sent (a column that reloads shows air for a moment)");
await scan();
check(rt.sent.length === 1 && rt.sent[0].kind === "damage_building" && rt.sent[0].id === 7 && Math.abs(rt.sent[0].lost - half.length / total) < 1e-9, "the blast is sent with its true share lost (" + rt.sent[0]?.lost.toFixed(3) + ")");
await scan(); check(rt.sent.length === 1, "no second command while the sim has not answered");
building = {...building, damage: half.length / total}; progress = [{kind: "repair", mend: 7, daysDone: 0, daysTotal: 8, stalled: "no builders"}];
await scan(); check(rt.sent.length === 1 && model.blocks.filter(([x, y, z]) => !world.has(`${x},${y},${z}`)).length === half.length, "no builder, no progress: no block comes back, no new command");
progress = [{kind: "repair", mend: 7, daysDone: 4, daysTotal: 8}];
await scan();
const back = half.filter(([x, y, z]) => world.has(`${x},${y},${z}`));
check(back.length === Math.floor(half.length / 2) && back.every((b, i) => b === half[i] || b.join() === half[i].join()), "half the labor puts back the first half of the missing blocks, in repair order (" + back.length + " of " + half.length + ")");
building = {...building, damage: 0}; progress = [];
await scan();
check(half.every(([x, y, z, id]) => world.get(`${x},${y},${z}`) === id) && rt.sent.length === 1, "when the mend is done every block is back and nothing more was sent");
rt.g.world.getBlock = () => -1; for (const k of [...world.keys()].slice(0, 20)) world.delete(k); await scan();
check(rt.sent.length === 1, "an unloaded lot is never judged as damaged");
console.log(failed ? failed + " FAILED" : "all frontier mend checks pass");
process.exit(failed ? 1 : 0);
