// Page heap probe for Penguin Voxel (pageheap295: the owner's page held 1084 to 1381 MiB of JS heap, agents/reports/pageheap295.md). Loads a BUILT page, starts a world at the
// default view distance, plays a scripted session, hops worlds, and records the MAIN PAGE's JS heap (not the workers') over time and at marked points:
//   reported = performance.memory.usedJSHeapSize (what the player's console line and world.js adaptPool read: V8 heap + array buffers + the browser's objects + every other page of the process), reportedLive after two collections
//   used  = the V8 heap alone (CDP JSHeapUsedSize, garbage not yet collected included)
//   live  = the V8 heap after two forced garbage collections (what the page really keeps)
//   a V8 sampling-heap-profiler profile (live objects by allocation site) at every mark, written to <out>.<mark>.cpuprofile-like json.
// Usage (cwd agents/.scratchpad/tools, one browser at a time, check `uptime` first):
//   NODE_PATH=$PWD/node_modules RUN_TIMEOUT=3000 bash browser_slot.sh node ../../../apps/voxel/tests/page_heap.cjs --build <dist dir> --out <prefix> [--phases 6] [--hops 20] [--view 7] [--check 1] [--stop 1] [--profile 1]
// --check 1: exit 1 when a reading (V8 heap, or the browser-reported heap the console line shows) after 16 hops (last home visit vs the first after warm-up), after the play phases, or after stopWorld (--stop 1, vs the title screen) is over its floor in FLOORS.
// Software GL runs about 1 fps: compare numbers between builds, do not read them as what a real machine holds.
const puppeteer = require("puppeteer");
const http = require("http");
const fs = require("fs");
const path = require("path");

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc, []));
const BUILD = path.resolve(args.build), OUT = path.resolve(args.out ?? "page_heap"), MINUTES = Number(args.phases ?? 6), HOPS = Number(args.hops ?? 0), CHECK = Number(args.check ?? 0), STOP = Number(args.stop ?? 0), PROFILE = Number(args.profile ?? 1);
const VIEW_DISTANCE = args.view === undefined ? null : Number(args.view);  // null: the game's default (settings.js)
const MIB = 1048576;
/**
 * What the live heap may grow by without being a leak (MiB), each with its reason. Measured on the fixed build (agents/reports/pageheap295.md).
 *   hopsMiB: the first visit to each world kind fills caches that live as long as the page (model geometries, painted textures), so the first cycle is not measured; the rest is GC timing.
 *   stoppedMiB: what a page keeps after its world stops, over the title screen, per reading: the tile arrays (6 MiB), the caches that outlive worlds (skins, models, 10 MiB of terrain caches that the per-world systems left standing keep alive). A page the browser keeps in its back/forward cache holds this for as long as the tab lives, one per page left. Measured +27 MiB V8 and +65 reported after the fix; before it a stopped World stayed reachable through deep/biomes/cold.js (+34 MiB of arrays and the columns' objects: about +170 reported).
 *   (V8 / browser-reported readings, MiB; measured over 4 runs of 3 play phases and 16 hops: play +9 to +10 / +33 to +52, hops -0.1 to +0.5 / -92 to +5. The reported reading includes array buffers, which the browser frees late, so its floors are wider.)
 *   playMiB: a few minutes of play stream columns in and out, so the heap holds a different set of columns; more than this is something that only grows.
 */
const FLOORS = {hopsMiB: {liveMiB: 24, reportedLiveMiB: 48}, playMiB: {liveMiB: 32, reportedLiveMiB: 96}, stoppedMiB: {liveMiB: 40, reportedLiveMiB: 100}};
const LOAD_TIMEOUT_MS = 900000, HOP_TIMEOUT_MS = 900000, SAMPLE_EVERY_MS = 2000, SAMPLING_INTERVAL_BYTES = 32768, VIEWPORT = {width: 640, height: 360};
const KINDS = ["age:kettle", "home", "age:yellowrooms", "home", "age:tardis", "home", "place:moon", "home"];  // the leak_hops.cjs cycle
const MIME = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".opus": "audio/ogg", ".mjs": "text/javascript"};
const wait = ms => new Promise(r => setTimeout(r, ms));
const t0 = Date.now(), ts = () => ((Date.now() - t0) / 1000).toFixed(0) + "s";

/** Runs in the page. One hop (see leak_hops.cjs). */
async function hop(spec) {
  const g = __voxel.game, before = g.world, [kind, id] = spec.split(":");
  if (kind === "home" && g.ages.id === null) return false;
  if (kind === "home") await g.ages.link("home");
  else if (kind === "age") await g.ages.link(id);
  else if (kind === "place") await __voxel.modules.universe.goTo(g, id);
  else throw new Error("unknown hop kind " + spec);
  const dead = Date.now() + 800000;
  while (g.world === before || g.loading || !g.hud) { if (Date.now() > dead) throw new Error("world did not come up after " + spec); await new Promise(r => setTimeout(r, 250)); }
  return true;
}

/** Game seconds one advance call runs (soak.cjs STEP: coarse enough to be quick, fine enough that physics does not tunnel), and the real ms the event loop gets after each so the workers' answers arrive. */
const ADVANCE_STEP_S = 0.5, YIELD_MS = 15;
/** Game seconds in one play phase. Blocks a flight covers per phase: far past the view distance so columns stream in and out. */
const SUMMON_PITCH = -1.2;  // looking down at the ground: /summon refuses a view with no ground in it
const PHASE_S = 60, FLY_BLOCKS = 1500, CLIMB_S = 6, LAND_S = 8;
/** The armies of soak.cjs: many creatures, vehicles and people at once. */
const ARMIES = ["/summon tank 12 grid friendly", "/summon tank 12 grid enemy", "/summon jeep 6 ring enemy", "/summon wolf 10 scatter", "/summon fighter 4 line enemy", "/summon gnome 10 scatter"];
/** The play phases, in turn (soak.cjs PHASES without windows, vehicle and hop). */
const PHASES = ["fly", "summon", "walk", "weapons", "clock", "windows", "fly", "hop"];
/** The windows of soak.cjs, each opened as the game does and closed with Escape: the item lists, the field guide and the pack draw icons and lists that may stay in memory. */
const WINDOW_DIALOGS = [["pack", {tab: "pack"}], ["pack", {tab: "guide"}], ["pack", {tab: "dex"}], ["pack", {tab: "creative"}], ["pack", {tab: "spawn"}], ["items", {}], ["warp", {}], ["places", {}], ["locate", {}], ["settings", {}], ["help", {}]];
const WINDOW_DRAW_MS = 1500, WINDOW_CLOSE_MS = 400;

/** Runs in the page. One play phase on the game clock (the world moves only through advance, as in soak.cjs: a minute of game time takes seconds, not minutes, on software GL). Resolves with a note. */
async function phase({name, yaw, SUMMON_PITCH, ADVANCE_STEP_S, YIELD_MS, PHASE_S, FLY_BLOCKS, CLIMB_S, LAND_S, ARMIES}) {
  const g = __voxel.game, p = g.player, I = g.input, b = p.body, wait = ms => new Promise(r => setTimeout(r, ms));
  const settle = async () => { g.manualClock = false; while (!g.world || g.loading || !g.hud) await wait(100); g.manualClock = true; };
  const play = async (seconds, each = () => {}) => { g.manualClock = true; for (let left = seconds; left > 1e-9; left -= ADVANCE_STEP_S) { each(); g.advance(Math.min(left, ADVANCE_STEP_S)); await wait(YIELD_MS); if (g.loading) await settle(); } };
  const chat = line => [...g.chat.commands.run(line, g)];
  I.scripted = true;
  const refused = [];
  if (name === "fly") {
    const x0 = b.x, z0 = b.z; p.flying = true; p.yaw = yaw; p.pitch = 0;
    I.press("jump"); await play(CLIMB_S); I.releaseAction("jump");
    await play(PHASE_S, () => { if (Math.hypot(b.x - x0, b.z - z0) >= FLY_BLOCKS) I.releaseAction("forward"); else { I.press("forward"); I.press("sprint"); } });
    I.releaseAction("forward"); I.releaseAction("sprint");
  } else if (name === "walk") {
    p.flying = false; p.yaw = yaw; p.pitch = 0; await play(LAND_S, () => { b.vx = b.vz = 0; });
    let n = 0; await play(PHASE_S, () => { I.press("forward"); I.press("sprint"); if (++n % 8 === 0) I.press("jump"); else I.releaseAction("jump"); });
    for (const a of ["forward", "sprint", "jump"]) I.releaseAction(a);
  } else if (name === "summon") {
    p.flying = true; p.pitch = SUMMON_PITCH; for (const line of ARMIES) { try { chat(line); } catch (e) { refused.push(line + ": " + e.message); } } await play(PHASE_S);  // a refused army (no loaded ground in view) is reported, not fatal: the armies are load, not the thing measured
  } else if (name === "weapons") {
    for (const it of ["pebble_pistol", "bolt_slinger", "spore_popper"]) chat("/give " + it + " 1");
    for (const it of ["pebble", "bolt", "spore"]) chat("/give " + it + " 99");
    let n = 0; await play(PHASE_S, () => { if (n % 40 === 0) { g.inventory.selected = (g.inventory.selected + 1) % 9; p.yaw += 1.3; } I.press("attack"); if (n % 3 === 0) I.releaseAction("attack"); n++; });
    I.releaseAction("attack");
  } else if (name === "clock") {
    for (const [t, w] of [["midnight", "rain"], ["sunrise", "storm"], ["noon", "snow"], ["sunset", "clear"]]) { chat("/time set " + t); chat("/weather " + w); await play(15); }
  } else throw new Error("unknown phase " + name);
  return {mobs: g.mobs.list.length, refused};
}

(async () => {
  const server = http.createServer((q, r) => { const f = path.join(BUILD, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404).end(); return; } r.writeHead(200, {"Content-Type": MIME[path.extname(f)] ?? "application/octet-stream"}).end(d); }); });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 1800000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const page = await browser.newPage();
  await page.setViewport(VIEWPORT);
  let crashed = false;
  page.on("error", e => { crashed = true; console.log(ts(), "CRASH", e.message); });
  page.on("pageerror", e => console.log(ts(), "PAGEERROR", e.message.slice(0, 300)));
  const cdp = await page.createCDPSession();
  await cdp.send("Performance.enable"); await cdp.send("HeapProfiler.enable");
  const jsHeap = async () => (await cdp.send("Performance.getMetrics")).metrics.find(x => x.name === "JSHeapUsedSize").value / MIB;
  const liveHeap = async () => { await cdp.send("HeapProfiler.collectGarbage"); await cdp.send("HeapProfiler.collectGarbage"); return jsHeap(); };
  const workerHeaps = async () => { let sum = 0; for (const w of page.workers()) sum += (await w.client.send("Runtime.getHeapUsage")).totalSize / MIB; return {workers: page.workers().length, committedMiB: +sum.toFixed(0)}; };
  const series = [], marks = [];
  /** The heap the page reports without a collection, every SAMPLE_EVERY_MS: its high and low since the last mark show the sawtooth (garbage between major collections) that adaptPool reads. */
  let sinceMark = [];
  const sampler = setInterval(() => { jsHeap().then(v => { series.push({t: Date.now() - t0, usedMiB: +v.toFixed(1)}); sinceMark.push(v); }).catch(e => console.log(ts(), "heap sample failed:", e.message)); }, SAMPLE_EVERY_MS);
  const reported = () => page.evaluate(() => performance.memory.usedJSHeapSize / 1048576).then(v => +v.toFixed(1));
  const mark = async name => {
    const reportedUnforced = await reported(), used = +(await jsHeap()).toFixed(1), live = +(await liveHeap()).toFixed(1), reportedLive = await reported(), w = await workerHeaps(), g = await page.evaluate(() => { const G = __voxel.game; return G && G.world ? {columns: G.world.columns.size, pool: G.world.pool.length, geometries: G.renderer.gl.info.memory.geometries, textures: G.renderer.gl.info.memory.textures} : {}; });
    const r = {mark: name, t: Date.now() - t0, reportedMiB: reportedUnforced, reportedLiveMiB: reportedLive, usedMiB: used, liveMiB: live, usedLowMiB: sinceMark.length ? +Math.min(...sinceMark).toFixed(1) : null, usedHighMiB: sinceMark.length ? +Math.max(...sinceMark).toFixed(1) : null, ...w, ...g}; sinceMark = [];
    if (PROFILE) fs.writeFileSync(`${OUT}.${name}.heapprofile`, JSON.stringify((await cdp.send("HeapProfiler.getSamplingProfile")).profile));
    marks.push(r); console.log(ts(), "MARK", JSON.stringify(r));
    return r;
  };
  const url = `http://127.0.0.1:${server.address().port}/index.html?scripted=1&backdrop=off`;
  await page.goto(url, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
  await page.waitForFunction("window.__voxel", {timeout: LOAD_TIMEOUT_MS});
  if (PROFILE) await cdp.send("HeapProfiler.startSampling", {samplingInterval: SAMPLING_INTERVAL_BYTES});
  await mark("title");
  page.evaluate(v => { __voxel.startWorld({name: "pageheap", seed: "penguin", mode: "creative"}); }, VIEW_DISTANCE).catch(e => console.log(ts(), "startWorld evaluate failed:", e.message));
  await page.waitForFunction("__voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud", {timeout: LOAD_TIMEOUT_MS, polling: 500});
  if (VIEW_DISTANCE !== null) await page.evaluate(v => __voxel.game.setSettings({viewDistance: v}), VIEW_DISTANCE);
  console.log(ts(), "world up; view distance", await page.evaluate(() => __voxel.game.settings.viewDistance));
  await wait(3000);
  const start = await mark("start");
  let hopCount = 0;
  for (let i = 0; i < MINUTES && !crashed; i++) {
    const name = PHASES[i % PHASES.length], yaw = (i * 2.399) % (2 * Math.PI);  // golden-angle heading: each phase goes somewhere new
    if (name === "hop") {
      const spec = KINDS[hopCount++ % KINDS.length];
      await page.evaluate(() => { __voxel.game.manualClock = false; }); await page.evaluate(hop, spec); await page.evaluate(async () => { const g = __voxel.game; g.manualClock = false; while (g.loading || !g.hud) await new Promise(r => setTimeout(r, 100)); g.manualClock = true; });
      await wait(WINDOW_CLOSE_MS); await mark("p" + (i + 1) + "_hop_" + spec.replace(/\W+/g, "_")); continue;
    }
    if (name === "windows") {
      for (const [d, data] of WINDOW_DIALOGS) { await page.evaluate((d, data) => __voxel.openDialog(d, data), d, data); await wait(WINDOW_DRAW_MS); await page.keyboard.press("Escape"); await wait(WINDOW_CLOSE_MS); }
      await mark("p" + (i + 1) + "_windows"); continue;
    }
    const r = await page.evaluate(phase, {name, yaw, SUMMON_PITCH, ADVANCE_STEP_S, YIELD_MS, PHASE_S, FLY_BLOCKS, CLIMB_S, LAND_S, ARMIES});
    await mark(`p${i + 1}_${name}`); console.log(ts(), "phase", i + 1, name, JSON.stringify(r));
  }
  const played = await mark("played");
  let hopsFirst = null, hopsLast = null;
  const homes = [];
  for (let i = 1; i <= HOPS && !crashed; i++) {
    const spec = KINDS[(i - 1) % KINDS.length];
    await page.evaluate(() => { __voxel.game.manualClock = false; });  // loading needs the game to run on its own
    const moved = await page.evaluate(hop, spec);
    if (VIEW_DISTANCE !== null) await page.evaluate(v => __voxel.game.setSettings({viewDistance: v}), VIEW_DISTANCE);
    await wait(2500);
    const r = await mark(`hop${i}_${spec.replace(/\W+/g, "_")}`);
    if (moved && spec === "home" && i > KINDS.length) homes.push(r);
  }
  let stopped = null;
  if (STOP) { await page.evaluate(() => __voxel.game.stopWorld()); await wait(2500); stopped = await mark("stopped"); }
  clearInterval(sampler);
  fs.writeFileSync(`${OUT}.series.json`, JSON.stringify({series, marks}, null, 1));
  let failed = crashed;
  if (CHECK) {
    const fail = text => { failed = true; console.log("LEAK " + text); };
    for (const [what, key] of [["V8 heap", "liveMiB"], ["browser-reported heap", "reportedLiveMiB"]]) {
      const playGrow = played[key] - start[key];
      console.log(`${what} over play: ${start[key]} -> ${played[key]} MiB (${playGrow >= 0 ? "+" : ""}${playGrow.toFixed(1)}, floor ${FLOORS.playMiB[key]})`);
      if (playGrow > FLOORS.playMiB[key]) fail(`play: ${what} grew ${playGrow.toFixed(1)} MiB over ${MINUTES} play phases (floor ${FLOORS.playMiB[key]})`);
      if (homes.length >= 2) {
        const grow = homes[homes.length - 1][key] - homes[0][key];
        console.log(`${what} over hops: ${homes[0][key]} -> ${homes[homes.length - 1][key]} MiB (${grow >= 0 ? "+" : ""}${grow.toFixed(1)}, floor ${FLOORS.hopsMiB[key]})`);
        if (grow > FLOORS.hopsMiB[key]) fail(`hops: ${what} grew ${grow.toFixed(1)} MiB between the first and last home visit after warm-up (floor ${FLOORS.hopsMiB[key]})`);
      }
      if (stopped) {
        const kept = stopped[key] - marks.find(m => m.mark === "title")[key];
        console.log(`${what} of the stopped world over the title screen: ${kept >= 0 ? "+" : ""}${kept.toFixed(1)} MiB (floor ${FLOORS.stoppedMiB[key]})`);
        if (kept > FLOORS.stoppedMiB[key]) fail(`stop: a stopped world still holds ${kept.toFixed(1)} MiB of ${what} over the title screen (floor ${FLOORS.stoppedMiB[key]})`);
      }
    }
  }
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log("FAILED", e.stack.slice(0, 800)); process.exit(1); });
