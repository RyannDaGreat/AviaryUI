// Memory (game/memory.js and what uses it), no browser: the scratch pool, named allocation failures, the worker's retry after one and its
// report after two, reused mesh builders and light arrays giving the same results as fresh ones, empty neighbour columns (null) giving the
// same mesh as zero filled ones, the watchdog text, and a real World dropping the mesh layers of far columns and getting them back on a change.
// Run: node tests/memory.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {CS} from "../src/game/constants.js";

const jobs = [], replies = [];
let current = null;
const posted = [];
globalThis.self = {postMessage: (data, transfer) => { posted.push({data, transfer}); const w = current; replies.push(() => { w?.onmessage({data}); }); }};
globalThis.Worker = class {
  constructor() { this.onmessage = null; this.onerror = null; this.listeners = new Map(); }
  addEventListener() {}
  postMessage(m) { jobs.push(() => { current = this; self.onmessage({data: m}); }); }
  terminate() {}
};
await import("../src/game/worker.js");
const {scratch, Scratch, allocate, AllocationError, isAllocationFailure, formatBytes, grownCapacity, shouldShrink, arraysBytes, layerArrays, oomText, memoryLines} = await import("../src/game/memory.js");
const {computeLight, RW, RSY} = await import("../src/game/light.js");
const {meshColumn, builderBytes} = await import("../src/game/mesher.js");
const {World, describeJobs} = await import("../src/game/world.js");
const {ID} = await import("../src/game/blocks.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

// ---- pure helpers (the doc examples) ----
check("isAllocationFailure: Chrome, Firefox, Safari texts", ["Array buffer allocation failed", "Invalid typed array length: 4294967296", "allocation size overflow", "Out of memory"].every(t => isAllocationFailure(new RangeError(t))));
check("isAllocationFailure: other errors are not", !isAllocationFailure(new RangeError("Invalid array length")) && !isAllocationFailure(new TypeError("Array buffer allocation failed")) && !isAllocationFailure("x"));
check("formatBytes", formatBytes(512) === "512 B" && formatBytes(1536) === "1.5 KiB" && formatBytes(5 * 2 ** 20) === "5.0 MiB" && formatBytes(3 * 2 ** 30) === "3.00 GiB");
check("grownCapacity doubles until it fits", grownCapacity(2048, 2049) === 4096 && grownCapacity(2048, 9000) === 16384 && grownCapacity(2048, 100) === 2048);
check("shouldShrink", shouldShrink(65536, 32768) && !shouldShrink(32768, 32768));
{ const a = new Uint8Array(10); check("arraysBytes counts a buffer once", arraysBytes([a, a.subarray(2), null, new Float32Array(2)]) === 18); }
check("layerArrays lists five arrays of each layer", layerArrays([{op: {pos: 1, uvw: 2, lt: 3, ed: 4, idx: 5}, bl: null}]).join() === "1,2,3,4,5");
check("oomText names the job, the column and the size", oomText({type: "mesh", cx: 3, cz: -4, what: "light queue", bytes: 5 * 2 ** 20, label: "world mesh worker"}) === "Out of memory in the world mesh worker (mesh job for column 3, -4 asked for 5.0 MiB of light queue): lower the view distance in Settings.");
check("memoryLines", /^memory 387\.2 MiB of arrays on 1225 columns: blocks 206\.9 MiB/.test(memoryLines({columns: 1225, blocks: 217e6, light: 114e6, layers: 75e6, sites: 0, world: {held: 20e6, queued: 1e6, count: 10}, assembly: {held: 2e6, queued: 0, count: 2}, far: 30e6, heap: 99e6})));
check("describeJobs: the oldest job and the error", describeJobs(new Map([[7, {type: "mesh", cx: 3, cz: -4, t0: 1000}], [8, {type: "gen", cx: 4, cz: -4, t0: 2000}]]), 36000, null) === "oldest of 2 jobs in flight: mesh for column 3, -4, running 35 s; the worker raised no error"
  && describeJobs(new Map(), 5, "RangeError: Array buffer allocation failed") === "no job in flight; last error of the worker: RangeError: Array buffer allocation failed");

// ---- Scratch ----
{
  const s = new Scratch();
  const a = s.get("q", Int32Array, 100);
  a.fill(7);
  const b = s.get("q", Int32Array, 60);
  check("scratch: a smaller ask reuses the array (exact length view, old contents kept)", b.length === 60 && b.buffer === a.buffer && b[0] === 7 && s.made === 1 && s.reused === 1);
  const z = s.get("q", Int32Array, 60, {zero: true});
  check("scratch: zero clears what is handed out", z.every(v => v === 0));
  const c = s.get("q", Int32Array, 200);
  check("scratch: a bigger ask makes a new zeroed array and gives up the old one", c.length === 200 && c.buffer !== a.buffer && c.every(v => v === 0) && s.bytes() === 800 && s.made === 2);
  s.get("r", Uint8Array, 50);
  check("scratch: peak and release", s.peak === 850 && s.release() === 850 && s.bytes() === 0);
}

// ---- named allocation failure ----
{
  const Failing = class extends Float32Array { constructor(n) { if (n > 4) throw new RangeError("Array buffer allocation failed"); super(n); } };
  let caught = null;
  try { allocate(Failing, 8, "mesh positions"); } catch (e) { caught = e; }
  check("allocate: names what and how many bytes", caught instanceof AllocationError && caught.what === "mesh positions" && caught.bytes === 32 && /mesh positions, 32 B/.test(caught.message) && isAllocationFailure(caught), caught?.message);
  const Other = class extends Float32Array { constructor() { throw new TypeError("not a size problem"); } };
  assert.throws(() => allocate(Other, 8, "x"), TypeError);
  check("allocate: other errors pass through unchanged", true);
}

// ---- light and mesher scratch: reused arrays give the results of fresh ones ----
const H_SMALL = 3 * CS, H_BIG = 5 * CS;
/** A region of h layers with a stone floor in the middle and a torch-free cave: checkerboard stone in the middle section of the centre column. */
function makeRegion(h, checker) {
  const region = new Uint16Array(RSY * h);
  for (let y = 0; y < 8; y++) for (let z = 0; z < RW; z++) for (let x = 0; x < RW; x++) region[(y * RW + z) * RW + x] = ID.stone;
  if (checker) for (let y = CS; y < 2 * CS; y++) for (let z = CS; z < 2 * CS; z++) for (let x = CS; x < 2 * CS; x++) if ((x + y + z) % 2 === 0) region[(y * RW + z) * RW + x] = ID.stone;
  return region;
}
const lightOf = (region, h) => { const {sky, blk} = computeLight(region, h, null, 8); return {sky: sky.slice(), blk: blk.slice()}; };
{
  const small = makeRegion(H_SMALL, false), big = makeRegion(H_BIG, true);
  big[(10 * RW + 24) * RW + 24] = ID.torch; // block light in the bigger job
  const first = lightOf(small, H_SMALL);
  lightOf(big, H_BIG);                    // a bigger job fills the scratch arrays with other data
  const again = lightOf(small, H_SMALL);  // the small job again, on dirty scratch
  check("light: a job after a bigger one gives the same light as the first (nothing stale)", Buffer.compare(first.sky, again.sky) === 0 && Buffer.compare(Buffer.from(first.blk.buffer), Buffer.from(again.blk.buffer)) === 0);
  const made = scratch.made;
  lightOf(small, H_SMALL); lightOf(small, H_SMALL);
  check("light: repeated jobs of one size allocate nothing", scratch.made === made);
}
{
  const region = makeRegion(H_BIG, true), top = 8;
  const {sky, blk} = computeLight(region, H_BIG, null, top);
  const span = {y0: 0, syLo: 1, syHi: 1, floorY: 0, cx: 0, cz: 0};
  const snapshot = r => JSON.stringify(r.map(s => ({sy: s.sy, op: s.op && Object.fromEntries(Object.entries(s.op).map(([k, v]) => [k, Array.from(v)])), bl: s.bl && Object.keys(s.bl)})));
  const one = snapshot(meshColumn(region, sky, blk, span));
  const bytesAfterBig = builderBytes();
  const two = snapshot(meshColumn(region, sky, blk, span));
  check("mesher: a section meshed twice with reused builders is the same geometry", one === two && one.length > 1000);
  const empty = new Uint16Array(RSY * H_BIG), e = computeLight(empty, H_BIG, null, -1);
  meshColumn(empty, e.sky, e.blk, span); // an empty section after a heavy one: soft edge bytes must be back to "none"
  const three = snapshot(meshColumn(region, e.sky === sky ? sky : computeLight(region, H_BIG, null, top).sky, computeLight(region, H_BIG, null, top).blk, span));
  check("mesher: builders keep a bounded size (a checkerboard section of ~49k vertices does not stay)", builderBytes() <= bytesAfterBig && builderBytes() < 8 * 2 ** 20, `${formatBytes(builderBytes())}`);
  check("mesher: reuse after an empty section is still the same geometry", three === one);
}

// ---- the worker: null columns, held bytes, the retry and the report ----
/** Command. Runs one worker message and returns what the worker posted for it. */
function ask(m) {
  posted.length = 0;
  self.onmessage({data: m});
  return posted.at(-1);
}
const floorColumn = () => { const c = new Uint16Array(CS * CS * H_SMALL); c.fill(ID.stone, 0, CS * CS * 5); return c; };
{
  const meshJob = cols => ({type: "mesh", id: 1, cx: 0, cz: 0, cols, y0: 0, h: H_SMALL, syLo: 0, syHi: 2, floorY: 0, skyFloor: 9});
  const withNulls = Array.from({length: 9}, (_, i) => i === 4 ? floorColumn() : null);
  const withZeros = Array.from({length: 9}, (_, i) => i === 4 ? floorColumn() : new Uint16Array(CS * CS * H_SMALL));
  const a = ask(meshJob(withNulls)), b = ask(meshJob(withZeros));
  const geom = r => JSON.stringify(r.data.sections.map(s => [s.sy, s.op && Array.from(s.op.pos), s.op && Array.from(s.op.idx)]));
  check("worker: empty (null) neighbour columns mesh like zero filled ones", a.data.type === "mesh" && geom(a) === geom(b) && Buffer.compare(Buffer.from(a.data.light.buffer), Buffer.from(b.data.light.buffer)) === 0 && a.data.sections.length > 0);
  check("worker: every answer says how long it took and what the worker holds", typeof a.data.ms === "number" && a.data.held.scratch > 0 && a.data.held.builders > 0, JSON.stringify(a.data.held));

  // one allocation failure: scratch is given back and the job runs again
  const RealU16 = globalThis.Uint16Array, warn = console.warn, warnings = [];
  console.warn = (...t) => warnings.push(t.join(" "));
  let failsLeft = 1;
  globalThis.Uint16Array = class extends RealU16 { constructor(...args) { if (failsLeft > 0 && args[0] === RSY * H_SMALL) { failsLeft--; throw new RangeError("Array buffer allocation failed"); } super(...args); } };
  scratch.release();
  const retried = ask(meshJob(withNulls));
  check("worker: one allocation failure is retried and the job still answers", retried.data.type === "mesh" && geom(retried) === geom(b) && warnings.some(w => /trying once more/.test(w)) && failsLeft === 0, warnings.join(" | "));

  // two failures: the page is told which job and how big
  failsLeft = 2; scratch.release();
  const oom = ask(meshJob(withNulls));
  globalThis.Uint16Array = RealU16; console.warn = warn;
  check("worker: two failures send an oom report naming the job, the column, the array and the bytes", oom.data.type === "oom" && oom.data.job === "mesh" && oom.data.cx === 0 && oom.data.what === "region" && oom.data.bytes === RSY * H_SMALL * 2 && oom.data.id === 1, JSON.stringify(oom.data));
  assert.throws(() => ask({type: "nope"}), /unknown worker message/);
  check("worker: other errors are not swallowed", true);
  const ok = ask(meshJob(withNulls));
  check("worker: it takes jobs again after an oom report", ok.data.type === "mesh");
}

// ---- a real World: far columns give back their mesh layers, and get them back when something changes ----
const settle = (world, x, y, z, steps = 4000) => {
  for (let i = 0; i < steps; i++) {
    world.update(x, y, z);
    if (!jobs.length && !replies.length && !world.results.length) { world.update(x, y, z); if (!jobs.length) return i; }
    while (jobs.length) jobs.shift()();
    while (replies.length) replies.shift()();
  }
  throw new Error("the world did not settle");
};
{
  const world = new World({seed: "penguin", workers: 2});
  world.viewDistance = 5;
  const emitted = new Map();
  world.on("mesh", (col, r) => emitted.set(`${col.cx},${col.cz}`, r.sections.length));
  settle(world, 8, 80, 8);
  const m0 = world.memory();
  const far = [...world.columns.values()].find(c => c.meshed && world.ringOf(c) === 5);
  const sectionsBefore = emitted.get(`${far.cx},${far.cz}`);
  check("world: the setup meshed columns with layers", m0.layers > 0 && sectionsBefore > 0, formatBytes(m0.layers));
  const freed = world.evictLayers(2);
  const m1 = world.memory();
  check("world: evictLayers frees the layers of far columns and keeps the near ones", freed > 0 && m1.layers < m0.layers && [...world.columns.values()].every(c => world.ringOf(c) > 2 ? c.meshSecs.size === 0 : true) && [...world.columns.values()].some(c => world.ringOf(c) <= 2 && c.meshSecs.size > 0), `${formatBytes(m0.layers)} -> ${formatBytes(m1.layers)}`);
  check("world: an evicted column remembers which sections it showed", far.evicted.size > 0);
  // a change in the far column: all its sections are meshed again, and the geometry is replaced once, with every section
  emitted.delete(`${far.cx},${far.cz}`);
  const x = far.cx * CS + 8, z = far.cz * CS + 8, y = far.top + 1;
  world.setBlock(x, y, z, ID.stone);
  settle(world, 8, 80, 8);
  // (the column is beyond the keep ring, so its layers are dropped again right after the geometry went out: `evicted` lists every section it showed)
  const after = emitted.get(`${far.cx},${far.cz}`);
  check("world: a change to an evicted column meshes it whole again and emits every section", after >= sectionsBefore && far.evicted?.size === after && far.meshSecs.size === 0 && [...far.evicted].every(sy => !far.dirty.has(sy)) && !far.jobOf.size, `emitted ${after} (before ${sectionsBefore}), evicted ${far.evicted?.size}`);
  // an oom report: layers are given back, a fault is shown, no job goes out for a while
  const {onFault, health} = await import("../src/game/health.js");
  const faults = [];
  const log = console.error; console.error = () => {};
  onFault(f => faults.push(f));
  world.onOom({busy: 0, jobs: new Map(), held: {scratch: 0, builders: 0}}, {type: "mesh", cx: 1, cz: 2, id: 99, what: "light queue", bytes: 2 ** 22}, null);
  console.error = log;
  check("world: an oom report shows the message and pauses new jobs", faults.length > 0 && /Out of memory in the world mesh worker \(mesh job for column 1, 2 asked for 4\.0 MiB of light queue\): lower the view distance in Settings/.test(faults.at(-1).text) && world.pausedUntil > performance.now(), faults.at(-1)?.text);
  health.fault = null;
  // the stall restart: the jobs the old worker held are asked for again
  const entry = world.pool[0];
  const col = world.column(0, 0);
  col.requested = true; entry.jobs.set(500, {type: "gen", cx: col.cx, cz: col.cz, t0: 0}); entry.busy = 1;
  col.deep[3] = 1; entry.jobs.set(501, {type: "deep", cx: col.cx, cz: col.cz, k: 3, t0: 0});
  col.jobOf.set(2, 502); entry.jobs.set(502, {type: "mesh", cx: col.cx, cz: col.cz, lo: 2, hi: 2, t0: 0});
  console.error = () => {};
  world.restartWorker(entry, "world mesh worker stopped answering (silent for 35 s; test)");
  console.error = log;
  check("world: a restarted worker is a new pool entry and its jobs are asked for again", world.pool[0] !== entry && world.pool[0].restarts === 1 && col.requested === false && col.deep[3] === 0 && col.dirty.has(2) && !col.jobOf.has(2) && /restarted/.test(health.fault.text), health.fault?.text);
  world.dispose();
}

console.log(failed ? `${failed} FAILED` : "all memory checks passed");
process.exit(failed ? 1 : 0);
