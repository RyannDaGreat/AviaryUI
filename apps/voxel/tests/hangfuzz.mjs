// Hang fuzz test: feeds degenerate numbers (NaN, Infinity, 0, negative, fractions) to every function with a loop whose exit depends on a number (tests/hangfuzz/targets.mjs),
// each call in a worker thread under a hard time budget; a call that does not come back is killed and listed with its input. Finite but absurd inputs (1e9) are tried
// in a second pass that only reports. Deterministic: the sample of a big input space uses a fixed seed per target.
// Run: node tests/hangfuzz.mjs [targetId ...]     Exit code 1 when any call with a degenerate input does not come back (the input is printed).
import {Worker} from "node:worker_threads";
import {TARGETS, DEGENERATE, HUGE} from "./hangfuzz/targets.mjs";

/** Milliseconds one call may take. These are pure functions on tiny inputs: milliseconds in practice, so a call over this is endless or absurd. */
const BUDGET_MS = 400;
/** Milliseconds a worker may take to load its module. */
const LOAD_MS = 60000;
/** An input space up to this many cases is tried whole; a bigger one is sampled (each case costs a message round trip, and a hang costs BUDGET_MS plus a worker restart). */
const FULL_CASES = 6000;
const SAMPLE_CASES = 2500;
/** The second pass (absurd finite inputs) stops a target after this many slow inputs: it is informational, and each slow input costs BUDGET_MS plus a worker restart. */
const SLOW_SHOWN = 3;
/** HANGFUZZ_STOP=n: stop a target after n hangs (running the test on old code, where a target can hang on thousands of inputs and each costs BUDGET_MS). Unset: run every case. */
const STOP_AFTER = Number(process.env.HANGFUZZ_STOP ?? Infinity);
/** Worker heap limit: a runaway loop that fills arrays dies here instead of taking the machine's memory. */
const WORKER_HEAP_MB = 1024;

/** Pure function. Deterministic random numbers in [0, 1) (mulberry32). @example const r = rng(1); r() === rng(1)() // true */
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Pure function. A number from a string, for the seed of a target. */
const seedOf = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

/** Pure function. The argument lists to try: every combination of the pools when there are few, else a seeded sample. @example cases([[1, 2], [3]], 1).length // 2 */
function cases(pools, seed) {
  const total = pools.reduce((n, p) => n * p.length, 1);
  if (total <= FULL_CASES) return Array.from({length: total}, (_, k) => pools.map(p => { const v = p[k % p.length]; k = Math.floor(k / p.length); return v; }));
  const r = rng(seed);
  return Array.from({length: SAMPLE_CASES}, () => pools.map(p => p[Math.floor(r() * p.length)]));
}

/** Command. Starts the worker of a target and waits until its module is loaded. @returns {Promise<Worker>} */
async function start(target) {
  const w = new Worker(new URL("./hangfuzz/call.mjs", import.meta.url), {workerData: {id: target.id}, resourceLimits: {maxOldGenerationSizeMb: WORKER_HEAP_MB}});
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${target.id}: the worker did not load in ${LOAD_MS} ms`)), LOAD_MS);
    w.once("message", () => { clearTimeout(timer); resolve(); });
    w.once("error", err => { clearTimeout(timer); reject(err); });
  });
  return w;
}

/** Command. Runs one case in the worker. @returns {Promise<{outcome: string, message?: string}>} outcome: returned, threw, "over budget" or "worker died" */
function runCase(w, i, args) {
  return new Promise(resolve => {
    const timer = setTimeout(() => { cleanup(); resolve({outcome: "over budget"}); }, BUDGET_MS);
    const onMessage = r => { if (r.i === i) { cleanup(); resolve(r); } };
    const onError = err => { cleanup(); resolve({outcome: "worker died", message: err.message}); };
    const cleanup = () => { clearTimeout(timer); w.off("message", onMessage); w.off("error", onError); };
    w.on("message", onMessage); w.on("error", onError);
    w.postMessage({i, args});
  });
}

/** Command. Runs all cases of a target; a worker that overran is killed and replaced. @returns {Promise<{bad: object[], threw: number, returned: number}>} */
async function fuzz(target, pools, stopAfter = Infinity) {
  let w = await start(target);
  const bad = [];
  let threw = 0, returned = 0;
  const list = cases(pools, seedOf(target.id));
  for (let i = 0; i < list.length; i++) {
    const r = await runCase(w, i, list[i]);
    if (r.outcome === "threw") threw++;
    else if (r.outcome === "returned") returned++;
    else { bad.push({args: list[i], ...r}); if (bad.length >= stopAfter) break; await w.terminate(); w = await start(target); }
  }
  await w.terminate();
  return {bad, threw, returned, total: list.length};
}

const only = process.argv.slice(2), failures = [], slow = [];
const show = args => `(${args.map(a => (typeof a === "number" && !Number.isFinite(a) ? String(a) : JSON.stringify(a))).join(", ")})`;
for (const target of TARGETS.filter(t => !only.length || only.includes(t.id))) {
  const r = await fuzz(target, target.pools, STOP_AFTER);
  console.log(`${r.bad.length ? "HANG" : "ok  "} ${target.id}: ${r.total} degenerate inputs, ${r.returned} returned, ${r.threw} threw an error, ${r.bad.length} did not come back in ${BUDGET_MS} ms`);
  for (const b of r.bad.slice(0, 5)) console.log(`       ${target.id}${show(b.args)}: ${b.outcome}${b.message ? ` (${b.message})` : ""}`);
  if (r.bad.length > 5) console.log(`       ... and ${r.bad.length - 5} more`);
  if (r.bad.length) failures.push(target.id);
  // second pass: finite but absurd values (1e9, 1e-12): a loop that counts to them is slow, not endless; reported, never failing
  if (target.pools.some(p => p === DEGENERATE)) {
    const h = await fuzz(target, target.pools.map(p => (p === DEGENERATE ? [...HUGE, 1, 0.5] : p)), SLOW_SHOWN);
    if (h.bad.length) { slow.push(target.id); console.log(`slow ${target.id}: ${h.bad.length}+ huge inputs took over ${BUDGET_MS} ms (finite, not endless), e.g. ${target.id}${show(h.bad[0].args)}`); }
  }
}
if (slow.length) console.log(`slow with absurd finite inputs (informational): ${slow.join(", ")}`);
console.log(failures.length ? `FAILED: ${failures.join(", ")}` : "ok: no degenerate input hangs");
process.exit(failures.length ? 1 : 0);
