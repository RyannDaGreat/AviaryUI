// The memory governor (game/budget/), no browser: the doc examples of its pure functions, the boot mark after a killed run, and simulated stress runs on a fake game: the ledger grows with the
// view distance and the workers the tier allows, and the check is that the tiers are taken in order, one at a time, that what the governor caps follows the table, that the modeled
// footprint ends under the budget in every scenario, and that a page that cannot be brought under it saves, says so and stops asking for land instead of going on.
// The numbers of the model are the measured ones (budget/limits.js, settings.js MESHED_COLUMN_MIB); the real page is measured by apps/voxel's stress runs (agents/.scratchpad/oom295/stress.cjs).
// Run: node tests/memory_governor.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";

const events = [];
globalThis.document = {visibilityState: "visible", addEventListener: (type, fn) => events.push(["document", type, fn])};
globalThis.addEventListener = (type, fn) => events.push(["window", type, fn]);

const {MIB, PHONE_BUDGET_MIB, WORKER_MIB, budgetBytes, phoneClass} = await import("../src/game/budget/limits.js");
const {imageBytes, rtBytes, arrayTextureBytes} = await import("../src/game/budget/gpu.js");
const {Ledger, sumOf, byCategory, ledgerLine} = await import("../src/game/budget/ledger.js");
const {TIERS, LAST_TIER, PHONE_FLOOR_TIER, effective, nextState, OVER_HOLD_S, SETTLE_S, UNDER_HOLD_S, REFUSE_AFTER_S} = await import("../src/game/budget/tiers.js");
const {maxPixelRatio} = await import("../src/game/budget/tiers.js");
const {MemoryGovernor, degradedWords} = await import("../src/game/budget/governor.js");
const {workerBytes} = await import("../src/game/budget/sources.js");
const {bootFloor, beginRun, markRun, BOOT_KEY} = await import("../src/game/crashguard.js");
const {continueLabel} = await import("../src/game/budget/autosave.js");
const {watchWorker, liveWorkers} = await import("../src/game/health.js");
const {DEFAULT_SETTINGS, PHONE_PRESET} = await import("../src/game/settings.js");
const {SOFT_FRACTION} = await import("../src/game/budget/limits.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const eq = (name, got, want) => { let ok = true; try { assert.deepEqual(got, want); } catch { ok = false; } check(name, ok, ok ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };

// ---- limits ----
const IPHONE = {userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)", platform: "iPhone", maxTouchPoints: 5, coarse: true, hover: false};
eq("phoneClass: iPhone", phoneClass(IPHONE), true);
eq("phoneClass: iPad on the desktop site", phoneClass({userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 5, coarse: true, hover: false}), true);
eq("phoneClass: a Mac", phoneClass({userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0, coarse: false, hover: true}), false);
eq("phoneClass: a touch laptop (it has a mouse)", phoneClass({userAgent: "Mozilla/5.0 (Windows NT 10.0)", platform: "Win32", maxTouchPoints: 10, coarse: true, hover: true}), false);
eq("budgetBytes: phone auto, desktop auto, set, none", [budgetBytes(0, true), budgetBytes(0, false), budgetBytes(2048, false), budgetBytes(-1, true)], [PHONE_BUDGET_MIB * MIB, Infinity, 2048 * MIB, Infinity]);
check("the Phone preset carries the phone budget", PHONE_PRESET.memoryBudgetMiB === PHONE_BUDGET_MIB && DEFAULT_SETTINGS.memoryBudgetMiB === 0);

// ---- gpu bytes ----
eq("imageBytes: a half-float screen at an iPhone's native size", imageBytes(1179, 2556, 8), 24108192);
eq("rtBytes: RGBA half float, no depth", rtBytes({width: 100, height: 100, texture: {format: 1023, type: 1016}, depthBuffer: false, depthTexture: null}), 80000);
eq("rtBytes: red byte with depth texture", rtBytes({width: 100, height: 100, texture: {format: 1028, type: 1009}, depthBuffer: true, depthTexture: {}}), 50000);
eq("rtBytes: null", rtBytes(null), 0);
eq("arrayTextureBytes: 2048 layers of 16 x 16", arrayTextureBytes(16, 2048), 1365 * 2048);

// ---- ledger ----
const ledger = new Ledger();
ledger.declare("gpu", "a", () => 10); ledger.declare("gpu", "b", () => 5); ledger.declare("audio", "c", () => 1);
eq("ledger: snapshot totals and categories", [ledger.snapshot().total, ledger.snapshot().byCategory.gpu, ledger.snapshot().byCategory.workers], [16, 15, 0]);
assert.throws(() => ledger.declare("gpu", "a", () => 0), /declared twice/); check("ledger: a name declared twice throws", true);
assert.throws(() => ledger.declare("nowhere", "z", () => 0), /unknown category/); check("ledger: an unknown category throws", true);
eq("ledgerLine: with a budget", ledgerLine({total: 900 * MIB, byCategory: {workers: 520 * MIB, heap: 110 * MIB, arrays: 85 * MIB, gpu: 150 * MIB, audio: 35 * MIB}}, 1400 * MIB, "light"), "Memory 900.0 MiB of 1.37 GiB (light): workers 520.0 MiB, page heap 110.0 MiB, world arrays 85.0 MiB, gpu 150.0 MiB, audio 35.0 MiB");
eq("workerBytes", workerBytes(new Map([["world mesh worker", 2], ["district worker", 1]])), {world: 2 * 260 * MIB, other: 26 * MIB});

// ---- tiers ----
const full = {viewDistance: 7, farDistance: 512, graphics: 2, shadows: 2, rays: true, reflections: 1, volumetricClouds: true, surfaceDetail: true, particles: true, weatherParticles: 1};
eq("effective: tier 0 changes nothing", effective(full, TIERS[0]), full);
const small = effective(full, TIERS[3]);
check("effective: tier 3 caps view, far view, shadows, rays, reflections, clouds, particles, rain", small.viewDistance === 3 && small.farDistance === 128 && small.shadows === 0 && small.rays === false && small.reflections === 0 && !small.volumetricClouds && small.particles === false && small.weatherParticles === 0.25, JSON.stringify(small));
check("effective: off stays off and a low setting stays low", effective({...full, farDistance: 0, viewDistance: 2}, TIERS[4]).farDistance === 0 && effective({...full, viewDistance: 2}, TIERS[4]).viewDistance === 2);
check("tiers are cumulative: no cap is ever lifted going down", TIERS.every((t, i) => i === 0 || Object.keys(t).every(k => typeof t[k] !== "number" || typeof TIERS[i - 1][k] !== "number" || t[k] <= TIERS[i - 1][k])));
check("tier names are in the order of the table", TIERS.map(t => t.name).join() === "full,lean,light,small,minimal");
eq("degradedWords: full says nothing, light names its caps", [degradedWords(TIERS[0]), degradedWords(TIERS[2])], [[], ["2 world workers", "no shadows, rays or reflections", "no volumetric clouds", "less rain and snow"]]);

eq("maxPixelRatio: an iPhone keeps its ratio 3, an iPad gets less than 2, no budget no limit", [maxPixelRatio(1400 * MIB, 393, 852).toFixed(2), maxPixelRatio(1400 * MIB, 1024, 1366).toFixed(2), maxPixelRatio(Infinity, 1280, 720)], ["3.63", "1.77", Infinity]);

// ---- the boot mark ----
eq("bootFloor: first run", bootFloor(null, 2, 4), {floor: 2, killed: false});
eq("bootFloor: killed while playing", bootFloor({state: "running", floor: 2}, 2, 4), {floor: 3, killed: true});
eq("bootFloor: killed at the safest tier", bootFloor({state: "running", floor: 4}, 2, 4), {floor: 4, killed: true});
eq("bootFloor: killed in the background while heavy", bootFloor({state: "hidden", floor: 3, pressure: 0.9}, 2, 4), {floor: 4, killed: true});
eq("bootFloor: an idle tab reclaimed in the background", bootFloor({state: "hidden", floor: 3, pressure: 0.2}, 2, 4), {floor: 3, killed: false});
eq("bootFloor: a clean run gives a step back, never below the device's", [bootFloor({state: "closed", floor: 3}, 2, 4), bootFloor({state: "closed", floor: 2}, 2, 4)], [{floor: 2, killed: false}, {floor: 2, killed: false}]);
const store = (() => { const m = new Map(); return {getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)}; })();
eq("beginRun: first run starts at the base and writes the mark", [beginRun(store, 2, LAST_TIER), JSON.parse(store.getItem(BOOT_KEY)).state], [{floor: 2, killed: false}, "running"]);
eq("beginRun: the next run after no clean exit is one tier safer", beginRun(store, 2, LAST_TIER), {floor: 3, killed: true});
markRun(store, "closed", 3, 0.5);
eq("beginRun: after a pagehide the run before was clean", beginRun(store, 2, LAST_TIER), {floor: 2, killed: false});
store.setItem(BOOT_KEY, "not json");
assert.throws(() => beginRun(store, 2, LAST_TIER), SyntaxError); check("beginRun: a damaged mark throws instead of being ignored", true);

// ---- autosave words ----
eq("continueLabel", [continueLabel({name: "A", savedAt: 0}, 90000), continueLabel({name: "A", savedAt: 0}, 3 * 3600 * 1000), continueLabel({name: "A", savedAt: 0}, 5000)], ["Continue A, saved 1 min ago", "Continue A, saved 3 h ago", "Continue A, saved just now"]);

// ---- nextState ----
const LIM = {soft: SOFT_FRACTION};
eq("nextState: over for 3 s steps once", nextState({tier: 0, over: OVER_HOLD_S - 0.1, under: 0, since: 99, full: 0}, 0.9, 0.2, 0, LIM).tier, 1);
eq("nextState: a step too soon after the last waits", nextState({tier: 1, over: 9, under: 0, since: SETTLE_S - 1, full: 0}, 0.9, 0.5, 0, LIM).tier, 1);
eq("nextState: over the budget does not wait", nextState({tier: 1, over: 0, under: 0, since: 0, full: 0}, 1.1, 1, 0, LIM).tier, 2);
eq("nextState: low for long gives a step back when it would not step down again", nextState({tier: 3, over: 0, under: UNDER_HOLD_S - 0.5, since: 99, full: 0, drops: {3: 0.1}}, 0.6, 1, 2, LIM).tier, 2);
eq("nextState: a step back that costs more than the room left waits", nextState({tier: 3, over: 0, under: UNDER_HOLD_S - 0.5, since: 99, full: 0, drops: {3: 0.3}}, 0.6, 1, 2, LIM).tier, 3);
eq("nextState: never below the floor", nextState({tier: 2, over: 0, under: UNDER_HOLD_S, since: 99, full: 0}, 0.1, 1, 2, LIM).tier, 2);
eq("nextState: what a step saved is measured SETTLE_S after it", (() => { let s = nextState({tier: 2, over: OVER_HOLD_S, under: 0, since: 99, full: 0}, 0.95, 0.5, 2, LIM); s = nextState(s, 0.8, SETTLE_S, 2, LIM); return s.drops[3]; })(), 0.95 - 0.8);
eq("nextState: refusing after the last tier stays over the budget", (() => { let s = {tier: LAST_TIER, over: 0, under: 0, since: 99, full: 0}; for (let i = 0; i < REFUSE_AFTER_S; i++) s = nextState(s, 1.2, 1, 0, LIM); return s.refusing; })(), true);

// ---- a fake game for the governor ----
const COLUMN_MIB = {blocks: 0.08, light: 0.03, layers: 0.82};  // settings.js MESHED_COLUMN_MIB: per meshed column
const OTHER_WORKERS = [["far terrain worker", 1], ["district worker", 1], ["belt texture worker", 1], ["assembly mesh worker", 2], ["plan worker", 1]];
const REAL_WORKER = () => ({addEventListener() {}, terminate() {}});

/** A game whose arrays follow the effective view distance and whose world workers follow the cap: the model of the ledger the page really declares. */
function fakeGame({settings, budgetMiB, keepMark = false}) {
  if (!keepMark) store.removeItem(BOOT_KEY); // every fake game is a first run unless its test left a mark
  const g = {
    settings: {...DEFAULT_SETTINGS, ...settings, memoryBudgetMiB: budgetMiB}, said: [], saved: [], applied: 0, resized: 0, viewNow: 0, workerList: [], planner: true, assemblyWorkers: 2,
    say(t) { this.said.push(t); },
    applySettings() { this.applied++; this.viewNow = this.memory.effective(this.settings).viewDistance; this.trimWorkers(); },
    resize() { this.resized++; },
    audio: {setSampleIdle() {}, sampleBytes: () => 0}, canvas: {clientWidth: 393, clientHeight: 852},
    farTerrain: {stats: () => ({bufferBytes: 7 * MIB, maskBytes: 0})},
    renderer: {gpuMemory: () => ({framebuffer: 5 * MIB, post: 0, shadow: 0, portal: 0, warp: 0, tiles: 6 * MIB}), onContext: null},
    autosave: {now: why => { g.saved.push(why); return Promise.resolve(true); }},
    trimWorkers() { while (this.workerList.filter(w => w.label === "world mesh worker").length > Math.min(this.memory.caps.workers, this.world.governorCap)) this.workerList.find(w => w.label === "world mesh worker").worker.terminate(), this.workerList = this.workerList.filter(w => w.live !== false); },
    spawn(label) { const worker = REAL_WORKER(), entry = {label, worker}; watchWorker(worker, label); const t = worker.terminate; worker.terminate = () => { t(); entry.live = false; }; this.workerList.push(entry); },
  };
  g.world = {
    pausedUntil: 0, governorCap: Infinity, keepRing: 4, scout: {setIdle(ms) { g.idleMs = ms; }}, evicted: 0, evictLayers(r) { this.evicted++; },
    memory() { const cols = (2 * g.viewNow + 1) ** 2; return {columns: cols, blocks: cols * COLUMN_MIB.blocks * MIB, light: cols * COLUMN_MIB.light * MIB, layers: cols * COLUMN_MIB.layers * MIB, sites: 0, shelf: 0, workers: {held: 30 * MIB, queued: 0, count: 0}}; },
  };
  g.assemblies = {mesher: {memory: () => ({held: 0, queued: 0, workers: 2}), trim() {}}};
  g.memory = new MemoryGovernor(g, {storage: store, env: IPHONE});
  g.viewNow = g.memory.effective(g.settings).viewDistance;
  return g;
}

/** Runs a fake game one second at a time. Returns the series of totals and tiers. The caller says how many world workers there are at the start. */
function run(g, seconds, {worldWorkers}) {
  for (let i = 0; i < worldWorkers; i++) g.spawn("world mesh worker");
  for (const [label, n] of OTHER_WORKERS) for (let i = 0; i < n; i++) g.spawn(label);
  g.memory.apply();
  const series = [];
  for (let t = 0; t < seconds; t++) { g.memory.update(1); series.push({t, ...g.memory.snapshot()}); }
  return series;
}

store.removeItem(BOOT_KEY);
const PHONE_SETTINGS = {viewDistance: 7, farDistance: 512, graphics: 2, shadows: 2, rays: true, reflections: 1, volumetricClouds: true, surfaceDetail: true, particles: true, weatherParticles: 1};

// scenario 1: a phone-class device at the default budget, a high view distance asked for, 5 world workers (an iPhone reports 6 cores)
{
  const before = liveWorkers().get("world mesh worker") ?? 0;
  const g = fakeGame({settings: PHONE_SETTINGS, budgetMiB: 0});
  const series = run(g, 120, {worldWorkers: 5});
  const budget = PHONE_BUDGET_MIB * MIB, tiers = series.map(s => s.tier);
  check("phone: starts at the phone floor tier", series[0].tier >= PHONE_FLOOR_TIER, `tier ${series[0].tier}`);
  check("phone: tiers only ever go one step at a time", tiers.every((t, i) => i === 0 || Math.abs(t - tiers[i - 1]) <= 1));
  check("phone: the governor capped the world workers to the tier's number", liveWorkers().get("world mesh worker") - before <= Math.min(TIERS[g.memory.tier].workers, 5), `now ${liveWorkers().get("world mesh worker") - before}`);
  const peak = Math.max(...series.slice(30).map(s => s.total));
  check("phone: after settling, the modeled footprint stays under the budget", peak <= budget, `peak ${(peak / MIB).toFixed(0)} MiB of ${PHONE_BUDGET_MIB}`);
  check("phone: the view distance asked for (7) was capped by the tier, not by changing the saved setting", g.viewNow <= TIERS[g.memory.tier].view && g.settings.viewDistance === 7, `view ${g.viewNow}, setting ${g.settings.viewDistance}`);
  check("phone: the planner is told to stop when idle", Number.isFinite(g.idleMs), `idle ${g.idleMs}`);
  check("phone: no refusing and no save were needed", g.saved.length === 0 && g.world.pausedUntil === 0, g.saved.join());
}

// scenario 2: a desktop with no budget is never touched
{
  const g = fakeGame({settings: PHONE_SETTINGS, budgetMiB: 0});
  g.memory.phone = false; g.memory.floor = 0; g.memory.state = {tier: 0, over: 0, under: 0, since: 0, full: 0, refusing: false};
  g.memory.update(1); g.memory.update(1);
  check("desktop: tier 0, nothing applied, no budget", g.memory.tier === 0 && g.memory.budget === Infinity && g.memory.snapshot().pressure === 0);
}

// scenario 3: a budget so small that even the last tier does not fit: the page saves, says so and refuses land
{
  const g = fakeGame({settings: PHONE_SETTINGS, budgetMiB: 400});
  const series = run(g, 200, {worldWorkers: 5});
  check("hopeless: reaches the last tier", g.memory.tier === LAST_TIER, `tier ${g.memory.tier}`);
  check("hopeless: refuses new land (pausedUntil) and saved a copy, once", g.world.pausedUntil === Infinity && g.saved.filter(w => w === "memory").length === 1, `saved ${g.saved.join()}`);
  check("hopeless: told the player", g.said.some(t => /Memory is full/.test(t)));
  check("hopeless: the steps were taken in order", [...new Set(series.map(s => s.tier))].every((t, i, all) => i === 0 || t === all[i - 1] + 1));
}

// scenario 4: a graphics context lost drops a tier at once and saves
{
  const g = fakeGame({settings: PHONE_SETTINGS, budgetMiB: 0});
  const was = g.memory.tier;
  g.renderer.onContext("lost");
  check("context lost: one tier down, saved, told", g.memory.tier === Math.min(LAST_TIER, was + 1) && g.saved.includes("context lost") && g.said.some(t => /graphics memory/.test(t)));
  g.renderer.onContext("restored");
  check("context restored: resized and told", g.resized >= 1 && g.said.some(t => /graphics are back/.test(t)));
}

// scenario 5: a killed run starts at a safer tier and says so once
{
  store.setItem(BOOT_KEY, JSON.stringify({state: "running", floor: PHONE_FLOOR_TIER, pressure: 0.9}));
  const g = fakeGame({settings: PHONE_SETTINGS, budgetMiB: 0, keepMark: true});
  check("killed before: starts one tier safer", g.memory.floor === PHONE_FLOOR_TIER + 1 && g.memory.killedBefore);
  g.memory.worldStarted(); g.memory.worldStarted();
  check("killed before: the player is told once", g.said.filter(t => /closed the game last time/.test(t)).length === 1, g.said.join(" | "));
}

console.log(failed ? `${failed} memory governor check(s) failed` : "all memory governor checks passed");
process.exit(failed ? 1 : 0);
