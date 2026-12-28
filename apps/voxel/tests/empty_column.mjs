// A column with nothing to mesh (empty air all through, such as the void round the Orbital Station) counts as meshed, so a world made of such columns can start
// (it waited for ever: the station demo never became playable). The real World class and worker code run in this process (a fake Worker calls worker.js's handler).
// Run: node tests/empty_column.mjs     Exit code 1 when a check fails.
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
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/** Command. Runs the world's streaming for an eye at (x, y, z) until nothing is left to do (or `steps` rounds pass). */
function settle(world, x, y, z, steps = 400) {
  for (let i = 0; i < steps; i++) {
    world.update(x, y, z);
    if (!jobs.length && !replies.length && !world.results.length) { world.update(x, y, z); if (!jobs.length) return i; }
    while (jobs.length) jobs.shift()();
    while (replies.length) replies.shift()();
  }
  return steps;
}

const world = new World({seed: "penguin", workers: 2});
world.viewDistance = 2;
settle(world, 8, 80, 8);
const col = world.column(0, 0);
check("the column is meshed once it has been made and meshed", col.ready && col.meshed);
col.meshed = false; col.dirty.clear(); col.jobOf.clear(); // as a column whose every section settled as empty air
settle(world, 8, 80, 8);
check("a ready column with nothing dirty and nothing on its way is meshed", col.meshed);
col.meshed = false; col.dirty.add(1);
world.meshJobs(0, 0, 80, 2);
check("a column with a dirty section is not marked meshed by the scan", !col.meshed);
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all passed");
process.exit(0); // the World keeps a timer or worker alive, so without this the process hangs after the last check
