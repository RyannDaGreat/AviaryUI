// Health (game/health.js): the main script of an index.html, worker faults, a stalled worker, and a stale fault that stays. No browser.
// Run: node tests/health.mjs
import assert from "node:assert/strict";
import {createTerrain} from "../src/game/terrain.js";
import {health, mainScriptOf, onFault, reportFault, watchWorker} from "../src/game/health.js";

const sleep = ms => new Promise(r => setTimeout(r, ms));
const quietly = async fn => { const log = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = log; } };

assert.equal(mainScriptOf('<head><script type="module" crossorigin src="./assets/index-C3RRnWG-.js"></script></head>'), "./assets/index-C3RRnWG-.js");
assert.equal(mainScriptOf("<html><body>no script</body></html>"), null);

/** A stand-in for a Worker: events, and a terminate that counts calls. */
const fakeWorker = () => Object.assign(new EventTarget(), {terminated: 0, terminate() { this.terminated++; }});
const seen = [];
onFault(f => seen.push(f));

await quietly(async () => {
  // an error event with a message becomes an error fault with the text
  const worker = fakeWorker();
  watchWorker(worker, "test worker");
  worker.dispatchEvent(Object.assign(new Event("error"), {message: "boom", filename: "w.js", lineno: 3}));
  assert.equal(seen.at(-1).kind, "error");
  assert.match(seen.at(-1).text, /test worker failed: boom at w.js:3/);

  // a busy worker that stays silent is reported once; an idle one never is
  health.stallMs = 10;
  const idle = fakeWorker(), stuck = fakeWorker(), gone = fakeWorker();
  const before = seen.length;
  const stopIdle = watchWorker(idle, "idle worker", () => false);
  const stopStuck = watchWorker(stuck, "stuck worker", () => true);
  watchWorker(gone, "terminated worker", () => true); gone.terminate(); // a terminated worker stops being watched: no report, and no interval left behind
  assert.equal(gone.terminated, 1, "the real terminate still runs");
  await sleep(5500); // the watchdog looks every 5 s
  stopIdle(); stopStuck();
  const texts = seen.slice(before).map(f => f.text);
  assert.equal(texts.length, 1, texts.join(" | "));
  assert.match(texts[0], /stuck worker stopped answering/);

  // the same error again is one fault with a counter; a different one starts at 1 and keeps its report
  health.fault = null;
  reportFault("error", "same", "stack text"); reportFault("error", "same"); reportFault("error", "same");
  assert.equal(health.fault.count, 3);
  assert.equal(health.fault.report, "stack text");
  reportFault("error", "other");
  assert.equal(health.fault.count, 1);

  // a stale fault is the root cause: no later error replaces it
  reportFault("stale", "Penguin Voxel was updated.");
  const count = seen.length;
  reportFault("error", "later noise");
  assert.equal(seen.length, count);
  assert.equal(health.fault.kind, "stale");
});

// the generator gives the worker something to beat on: column generation calls `onProgress` at least once per cell of the column (so a slow column is never silent)
let calls = 0;
createTerrain("penguin").generateColumn(0, 0, [], () => { calls++; });
assert.ok(calls >= 256, `generateColumn called onProgress ${calls} times`);
console.log("ok  health: script name, worker error, stall, beating worker is not stalled, generator progress, stale stays");
process.exit(0);
