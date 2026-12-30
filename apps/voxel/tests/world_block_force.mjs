// The world's "block" listeners are told `record` = true only for a force's edits: a removal a painter's change sets off inside a listener (the multiblock manager clearing the other parts of an object
// a painter painted over) is told as record false, so the Frontier's Mender never counts it as damage. The real World class runs in this process (fake Worker as in tests/empty_column.mjs).
// Run: node tests/world_block_force.mjs     Exit code 1 when a check fails.
const jobs = [], replies = [];
let current = null;
globalThis.self = {postMessage: data => { const w = current; if (w) replies.push(() => { w.onmessage({data}); }); }};
globalThis.Worker = class {
  constructor() { this.onmessage = null; this.onerror = null; }
  postMessage(m) { jobs.push(() => { current = this; self.onmessage({data: m}); }); }
  addEventListener() {}
  terminate() {}
};
await import("../src/game/worker.js");
const {World} = await import("../src/game/world.js");

let failed = 0;
const check = (name, ok) => { console.log(ok ? "ok  " : "FAIL", name); if (!ok) failed++; };
const STEPS = 400, STONE = 1, EYE = 8, SKY = 80, PROBE = [8, 70, 8], SIDE = [9, 70, 8];

/** Command. Runs the world's streaming until nothing is left to do. */
function settle(world) {
  for (let i = 0; i < STEPS; i++) {
    world.update(EYE, SKY, EYE);
    if (!jobs.length && !replies.length && !world.results.length) { world.update(EYE, SKY, EYE); if (!jobs.length) return; }
    while (jobs.length) jobs.shift()();
    while (replies.length) replies.shift()();
  }
}

const world = new World({seed: "penguin", workers: 2});
world.viewDistance = 2;
settle(world);
const told = [];
world.on("block", (x, y, z, old, id, record) => {
  told.push({x, y, z, id, record});
  if (id === STONE && x === PROBE[0]) world.setBlock(...SIDE, 0); // like the multiblock manager: removes the other part, with record true by default
});
world.setBlock(...SIDE, STONE, false);
told.length = 0;
world.setBlock(...PROBE, STONE, false);
check("a painter's change is told as record false", told[0].record === false);
check("the removal it set off inside the listener is told as record false too", told.length === 2 && told[1].id === 0 && told[1].record === false);
told.length = 0;
world.setBlock(...SIDE, STONE, false);
told.length = 0;
world.setBlock(...SIDE, 0);
check("a force's removal outside any painter's change is told as record true", told.length === 1 && told[0].record === true);
check("the depth is back to zero afterwards", world.painting === 0);
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all passed");
process.exit(0);
