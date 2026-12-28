// The pool of world workers shrinking when the page's heap grows (world.js adaptPool, pageHeapMiB, poolShrinkText) and a stopped world letting go of its columns (World.release); pageheap295.
// No browser: Worker, performance.memory and navigator are stubbed.
// Run: node tests/pool_adapt.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";

globalThis.Worker = class { constructor() { this.onmessage = null; } addEventListener() {} postMessage() {} terminate() { this.ended = true; } };
const stubNavigator = cores => Object.defineProperty(globalThis, "navigator", {value: {hardwareConcurrency: cores}, configurable: true});
const stubReported = mib => Object.defineProperty(performance, "memory", {value: {usedJSHeapSize: mib * 1048576}, configurable: true});
const {World, pageHeapMiB, poolShrinkText, worldWorkers} = await import("../src/game/world.js");
const {Column} = await import("../src/game/world.js").then(() => import("../src/game/column.js"));

const ok = name => console.log("ok", name);
const lines = [], info = console.info;
console.info = (...a) => lines.push(a.join(" "));
const adaptAll = w => { for (let i = 0; i < 40; i++) w.adaptPool(); };  // one worker per call, so enough calls to reach the target

// the estimate removes what the browser counts that is not V8 heap
assert.equal(pageHeapMiB(300, 80), 166);
assert.equal(pageHeapMiB(125, 0), 71);
assert.equal(pageHeapMiB(20, 80), 0);
ok("pageHeapMiB: the browser's reading minus arrays and its own objects");

// an ordinary page (the owner's 1084 MiB reading was 3 pages left in the tab and 170 MiB of arrays) does not cut the pool
stubNavigator(64);
const start = worldWorkers(64);
{
  const w = new World({seed: "a", workers: start});
  stubReported(300);
  adaptAll(w);
  assert.equal(w.pool.length, start);
  assert.deepEqual(lines, []);
  ok("a page that reads 300 MiB keeps all " + start + " workers and says nothing");
}

// a page whose own heap is over the reserve: cut once, in plain words, to the size that fits; no worker is said to have failed
{
  const w = new World({seed: "a", workers: start});
  stubReported(1400);
  adaptAll(w);
  assert.ok(w.pool.length < start);
  assert.equal(lines.length, 1, "the console is told once for one target, not for every worker stopped: " + lines.join(" | "));
  assert.match(lines[0], new RegExp(`^world workers: ${start} -> ${w.pool.length}\\. This page's JavaScript heap is about 1346 MiB \\(the browser reports 1400 MiB\\)`));
  assert.match(lines[0], /No world worker has run out of memory\.$/);
  assert.ok(!/Infinity/.test(lines[0]));
  const after = w.pool.length;
  adaptAll(w);
  assert.equal(w.pool.length, after);
  assert.equal(lines.length, 1);
  ok("a page over its reserve cuts the pool once and the console says so once");
  stubReported(2200); adaptAll(w);
  assert.ok(w.pool.length < after && lines.length === 2, "a smaller target is told again");
  ok("a smaller target is told again");
}

// a worker that ran out of memory caps the pool and the line says so
{
  lines.length = 0;
  const w = new World({seed: "a", workers: start});
  w.workerCap = 3; stubReported(300);
  adaptAll(w);
  assert.equal(w.pool.length, 3);
  assert.match(lines[0], /A world worker ran out of memory earlier, so the pool is capped at 3\.$/);
  ok("the cap from a failed allocation is named");
}

// the text itself
assert.equal(poolShrinkText({from: 8, to: 7, pageMiB: 960, reportedMiB: 1200, cap: Infinity}), "world workers: 8 -> 7. This page's JavaScript heap is about 960 MiB (the browser reports 1200 MiB), more than the 850 MiB the pool leaves for it, so one world worker was stopped to keep the tab under its 4096 MiB memory limit. No world worker has run out of memory.");
ok("poolShrinkText");

// a stopped world holds no columns
{
  const w = new World({seed: "a", workers: 1});
  w.columns.set(1, new Column(0, 0)); w.results.push({}); w.lamps.set("x", [1]);
  w.dispose(); w.release();
  assert.equal(w.columns.size + w.results.length + w.lamps.size, 0);
  ok("release drops columns, results and lamps");
}

console.info = info;
console.log("pool adapt checks pass");
process.exit(0);  // the watchdogs of the stub workers keep their intervals
