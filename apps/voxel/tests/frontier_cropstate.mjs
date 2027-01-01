// crop_state (kernel10, job 2; not approved by the owner): the far field of a farmer as the near side needs it to put the standing crop on the near fields. Real v9 world with farmField on.
// CS1 after 40 days a farmer's field has cells (old + recent) and the query matches the town register; CS2 the query changes nothing (the world hash is the same before and after); CS3 a person with no field answers null; with farmField off it throws.
// Run: node tests/frontier_cropstate.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, JOBS} from "../src/game/frontier/v9/data.js";
import {cellsOf} from "../src/game/frontier/v9/fields.js";

Object.assign(ID.v9, {farmV2: 1, farmFlat: 1, farmField: 1}); ID.v9.ledger.on = 0;
const sim = iterations.v9.create("t-cropstate"); sim.step(40);
const w = sim.world, cmd = c => sim.command({kind: "crop_state", ...c});
const farmer = w.living.find(n => n.alive && JOBS[n.job] === "farmer" && w.towns[n.town].fieldReg?.some(e => e.owner === n.id));
assert.ok(farmer, "a farmer with a field after 40 days");
const reg = w.towns[farmer.town].fieldReg.find(e => e.owner === farmer.id), hash0 = sim.hash(), s = cmd({person: farmer.id});
assert.equal(s.cells, cellsOf(reg.f)); assert.equal(s.old + s.recent, s.cells); assert.ok(s.cells > 0 && s.wheatPerCellYear > 0, "CS1 cells and yields");
assert.equal(sim.hash(), hash0, "CS2 the query changes nothing");
const idle = w.living.find(n => n.alive && JOBS[n.job] !== "farmer" && !w.towns[n.town].fieldReg?.some(e => e.owner === n.id));
assert.equal(cmd({person: idle.id}), null, "CS3 no field: null");
ID.v9.farmField = 0; assert.throws(() => cmd({person: farmer.id}), /farmField is off/);
console.log("frontier_cropstate: 3 ok");
process.exit(0);
