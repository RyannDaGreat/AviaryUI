// Crash census for Penguin Voxel (found the tab OOM at world start on 64-core machines, agents/reports/stab295a.md): loads every demo and every Places/Warp row of a BUILT page, plays a short scripted session in each,
// and writes one JSON line per run (crash, pageerror, console errors, GL context loss, shader errors, NaN, worker errors, heap, texture count, longest frame).
// Usage (cwd agents/.scratchpad/tools, one browser at a time):
//   NODE_PATH=$PWD/node_modules RUN_TIMEOUT=3000 bash browser_slot.sh node ../../../apps/voxel/tests/census.cjs --build <dist dir> --label v2317 --out <file.jsonl>
//        [--targets demos|places|all] [--ids a,b,c] [--runs 2] [--seconds 12] [--quality 2] [--port 41873]
// A target is "demo:<id>" or "place:<id>". Places are visited by game.vignettes.visit inside one world (like a player warping around); when a page crashes the census
// opens a fresh page and carries on with the next place. Exit code 1 when any run crashed or had a pageerror.
const puppeteer = require("puppeteer");
const http = require("http");
const fs = require("fs");
const path = require("path");
const {execFileSync} = require("child_process");

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc, []));
const BUILD = path.resolve(args.build), LABEL = args.label ?? "build", OUT = path.resolve(args.out ?? `census_${LABEL}.jsonl`);
const TARGETS = args.targets ?? "all", RUNS = Number(args.runs ?? 2), GAME_SECONDS = Number(args.seconds ?? 12), QUALITY = args.quality === undefined ? null : Number(args.quality);
const REUSE = Number(args.reuse ?? 1), PORT = Number(args.port ?? 0), IDS = args.ids ? args.ids.split(",") : null;  // port 0: the system picks a free one
/** Limits of one run on software GL under load (page load, then each wait for game time). Not game limits: they only stop the harness hanging. */
const LOAD_TIMEOUT_MS = 600000, PLAY_TIMEOUT_MS = 400000, SETTLE_GAME_S = 3, PLACE_WORLD = {name: "census", seed: "penguin", mode: "creative"};
const STATUS_MS = 20000;
const VIEW = {width: 960, height: 540};
const MIME = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".opus": "audio/ogg", ".mjs": "text/javascript"};
/** Query. "id|run" of every run already in the output file, so a restarted census (--resume 1) carries on instead of repeating. */
const alreadyDone = () => new Set(args.resume && fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8").trim().split("\n").filter(Boolean).map(l => { const r = JSON.parse(l); return r.id + "|" + r.run; }) : []);
const wait = ms => new Promise(r => setTimeout(r, ms));

/** Query. Resident memory (MB) of the browser process and all its children (renderer, GPU, workers): the tab OOM is a process total, not a JS heap. */
function treeRssMb(pid) {
  const out = execFileSync("ps", ["-eo", "pid,ppid,rss"], {encoding: "utf8"}).trim().split("\n").slice(1).map(l => l.trim().split(/\s+/).map(Number));
  const kids = new Map(); for (const [p, pp, rss] of out) kids.set(p, {pp, rss});
  let total = 0;
  for (const [p, {pp, rss}] of kids) { let q = p; while (q && q !== pid) q = kids.get(q)?.pp; if (q === pid) total += rss; }
  return Math.round(total / 1024);
}

/** Runs in every new document before the game: records what the page cannot be asked afterwards (context loss, worker errors, frame gaps, uncaught rejections). */
function installProbes() {
  const C = window.__census = {contextLost: 0, contextRestored: 0, workerErrors: [], workersMade: 0, rejections: [], maxFrameMs: 0, frames: 0, longFrames: 0};
  addEventListener("webglcontextlost", () => C.contextLost++, true);
  addEventListener("webglcontextrestored", () => C.contextRestored++, true);
  addEventListener("unhandledrejection", e => C.rejections.push(String(e.reason?.stack ?? e.reason).slice(0, 300)));
  const RealWorker = window.Worker;
  window.Worker = class extends RealWorker {
    constructor(url, opts) {
      super(url, opts); C.workersMade++;
      const name = String(url).split("/").pop();
      this.addEventListener("error", e => C.workerErrors.push(`${name}: ${e.message} (${e.filename}:${e.lineno})`));
      this.addEventListener("messageerror", () => C.workerErrors.push(`${name}: messageerror`));
    }
  };
  let last = performance.now();
  const tick = now => { const d = now - last; last = now; C.frames++; if (d > C.maxFrameMs) C.maxFrameMs = d; if (d > 1000) C.longFrames++; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

/** Runs in the page. A snapshot of the numbers that can grow or go bad: positions (NaN check), GL object counts, mob count, game time. */
function snapshot() {
  const g = __voxel.game, b = g.player.body, cam = g.renderer.camera.position, mem = g.renderer.gl.info.memory;
  const bad = v => !Number.isFinite(v);
  const nanMobs = g.mobs.list.filter(m => [m.body.x, m.body.y, m.body.z].some(bad)).map(m => m.kind);
  return {pos: [b.x, b.y, b.z].map(v => +v.toFixed(2)), nanPlayer: [b.x, b.y, b.z, b.vx, b.vy, b.vz, g.player.health, g.player.yaw, g.player.pitch].some(bad), nanCamera: [cam.x, cam.y, cam.z].some(bad), nanMobs,
    mobs: g.mobs.list.length, textures: mem.textures, geometries: mem.geometries, programs: g.renderer.gl.info.programs?.length ?? null, playTime: g.playTime, health: g.player.health, dead: !!g.dead};
}

/** Runs in the page. Waits until the game clock has advanced `s` game seconds. */
const playFor = s => new Promise((resolve, reject) => { const g = __voxel.game, t = g.playTime + s, dead = setTimeout(() => { clearInterval(id); reject(new Error("game clock stalled: no " + s + " game seconds in 300 s")); }, 300000); const id = setInterval(() => { if (g.playTime >= t) { clearInterval(id); clearTimeout(dead); resolve(); } }, 100); });

/** Runs in the page. The scripted session: walk, look, fly, place and break blocks, open the pack, the trade window, Warp. `s` is the game time of each leg. */
async function session(s) {
  const g = __voxel.game, p = g.player, I = g.input, w = g.world, steps = [];
  const playFor = secs => new Promise((resolve, reject) => { const t = g.playTime + secs, dead = setTimeout(() => { clearInterval(id); reject(new Error("game clock stalled: no " + secs + " game seconds in 300 s")); }, 300000); const id = setInterval(() => { if (g.playTime >= t) { clearInterval(id); clearTimeout(dead); resolve(); } }, 100); });
  /** Game time stops while a dialog is open, so dialog steps wait for drawn frames instead. */
  const frames = n => new Promise((resolve, reject) => { const C = window.__census, f = C.frames + n, dead = setTimeout(() => { clearInterval(id); reject(new Error("no frames drawn in 300 s")); }, 300000); const id = setInterval(() => { if (C.frames >= f) { clearInterval(id); clearTimeout(dead); resolve(); } }, 100); });
  const escape = () => dispatchEvent(new KeyboardEvent("keydown", {code: "Escape", key: "Escape", bubbles: true}));
  I.scripted = true;
  const step = async (name, fn, secs = s) => { steps.push(name); await fn(); await playFor(secs); };
  await step("walk", async () => { I.press("forward"); I.press("sprint"); });
  await step("turn", async () => { I.lookBy(1.2, 0.1); });
  await step("strafe", async () => { I.releaseAction("forward"); I.press("left"); I.press("jump"); });
  I.releaseAction("left"); I.releaseAction("jump"); I.releaseAction("sprint");
  await step("fly", async () => { p.flying = true; I.press("forward"); I.press("jump"); });
  I.releaseAction("jump"); I.releaseAction("forward");
  await step("edit", async () => {
    const b = p.body, x = Math.floor(b.x), y = Math.floor(b.y), z = Math.floor(b.z), ids = [__voxel.ID.stone, __voxel.ID.dirt, __voxel.ID.glass].filter(v => v !== undefined);
    const placed = [];
    for (let i = 0; i < 6; i++) { const at = [x + 2 + (i % 3), y + 1 + (i >> 1), z + 2]; if (w.setBlock(...at, ids[i % ids.length]) !== -1) placed.push(at); }
    for (const at of placed.slice(0, 3)) w.setBlock(...at, 0);
    I.lookBy(0, -0.5); I.press("use"); I.releaseAction("use"); I.press("attack");
  }, s / 2);
  I.releaseAction("attack");
  steps.push("pack"); __voxel.openDialog("pack", {tab: "pack"}); await frames(5); escape(); await frames(2);
  steps.push("trade");
  {
    const m = g.mobs.list.find(x => x.shop);
    if (m) g.emit("trade", {mob: m, offers: g.shops.offersFor(m), shop: m.shop, card: null, readables: []});
    else steps.push("trade:no-shop-mob");
    await frames(5); escape(); await frames(2);
  }
  steps.push("warp"); __voxel.openDialog("places"); await frames(5); escape(); await frames(2);
  return steps;
}

/** Closes whatever dialog is open with Escape (a real player's key). */
async function closeDialogs(page) { await page.keyboard.press("Escape"); await wait(500); await page.keyboard.press("Escape"); await wait(500); }

/** How often the heaps are read (ms): workers come and go within seconds while a world loads. */
const HEAP_SAMPLE_MS = 2000;
/**
 * Command. Reads the JS heap of the page and of every worker (CDP Runtime.getHeapUsage on each worker's session) and keeps the peaks in `heap`. The renderer process has ONE ~4 GiB
 * heap shared by the page and all its workers (world.js TAB_HEAP_MIB), so the peak of the SUM is the number that predicts "Aw, Snap" tab OOM. A worker that ended during the read
 * is counted in sampleErrors (reported, not hidden).
 */
async function sampleHeaps(page, heap) {
  try {
    const workers = page.workers();
    const used = [], committed = [];
    for (const w of workers) {
      try { const h = await w.client.send("Runtime.getHeapUsage"); used.push(h.usedSize / 1048576); committed.push(h.totalSize / 1048576); } catch (e) { heap.sampleErrors.push(String(e.message).slice(0, 100)); }
    }
    const pageMb = (await page.metrics()).JSHeapUsedSize / 1048576, sum = used.reduce((a, b) => a + b, 0);
    heap.workers = workers.length;
    heap.peakWorkerMb = Math.max(heap.peakWorkerMb, ...used); heap.peakSumWorkersMb = Math.max(heap.peakSumWorkersMb, sum);
    heap.peakCommittedMb = Math.max(heap.peakCommittedMb, committed.reduce((a, b) => a + b, 0)); heap.peakPageMb = Math.max(heap.peakPageMb, pageMb); heap.peakTabMb = Math.max(heap.peakTabMb, sum + pageMb);
  } catch (e) { heap.sampleErrors.push(String(e.message).slice(0, 100)); }
}

/** Starts a server for the built folder. */
function serve() {
  const server = http.createServer((req, res) => {
    const file = path.join(BUILD, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
    if (!file.startsWith(BUILD)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.writeHead(200, {"Content-Type": MIME[path.extname(file)] ?? "application/octet-stream"}).end(data); });
  });
  return new Promise(resolve => server.listen(PORT, "127.0.0.1", () => resolve(server)));
}

(async () => {
  const server = await serve();
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"]});
  const pid = browser.process().pid;
  fs.mkdirSync(path.dirname(OUT), {recursive: true});
  const BASE = `http://127.0.0.1:${server.address().port}/index.html`;
  let failed = false;

  /** Command. A fresh page with every monitor attached; `events` collects the console and page errors. */
  const openPage = async events => {
    const page = await browser.newPage();
    await page.setViewport(VIEW);
    await page.evaluateOnNewDocument(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
    await page.evaluateOnNewDocument(installProbes);
    page.on("pageerror", e => { if (args.verbose) console.log("[pageerror]", String(e.message).slice(0, 300)); events.pageerrors.push(String(e.message).slice(0, 400)); });
    page.on("console", m => { if (args.verbose) console.log("[page " + m.type() + "]", m.text().slice(0, 200)); if (m.type() === "error" || m.type() === "warning") events.console.push(`${m.type()}: ${m.text().slice(0, 400)}`); });
    events.crashPromise = new Promise((_, reject) => page.on("error", e => { events.crashed = `Page crashed: ${e.message}`; reject(new Error(events.crashed)); }));  // a crashed tab never answers a wait: the wait races this
    events.crashPromise.catch(() => {});
    page.on("close", () => { events.closed = true; clearInterval(events.sampler); });
    events.heap = {peakWorkerMb: 0, peakSumWorkersMb: 0, peakPageMb: 0, peakTabMb: 0, peakCommittedMb: 0, workers: 0, sampleErrors: []};
    events.sampler = setInterval(() => sampleHeaps(page, events.heap), HEAP_SAMPLE_MS);
    return page;
  };
  /** Command. With --verbose: prints the loading phases every STATUS_MS while a wait lasts, so a hang shows where it stands. */
  const watchLoad = page => { const id = setInterval(() => { page.metrics().then(m => console.log("[metrics]", JSON.stringify({heapMb: Math.round(m.JSHeapUsedSize / 1e6), taskS: +m.TaskDuration.toFixed(1), scriptS: +m.ScriptDuration.toFixed(1), workers: page.workers().length})), e => console.log("[metrics failed]", e.message.slice(0, 100))); page.evaluate(() => { const g = window.__voxel?.game; return JSON.stringify({loading: g?.loading, phases: g?.hud?.loading ?? null, cores: navigator.hardwareConcurrency, time: g?.playTime}); }).then(t => console.log("[status]", t.slice(0, 300)), e => console.log("[status failed]", e.message.slice(0, 100))); }, STATUS_MS); return () => clearInterval(id); };
  const waitReady = async (page, events) => { const stop = args.verbose ? watchLoad(page) : () => {}; try { await Promise.race([events.crashPromise, page.waitForFunction("window.__voxel?.game?.world && !__voxel.game.loading && __voxel.game.hud", {timeout: LOAD_TIMEOUT_MS, polling: 500})]); } finally { stop(); } };
  const measure = async page => ({...(await page.evaluate(snapshot)), heapMb: Math.round((await page.metrics()).JSHeapUsedSize / 1e6), rssMb: treeRssMb(pid)});

  /** Command. One run of one target in an already-ready page. Returns the record (without id/run). */
  const playOne = async (page, events, before) => {
    const steps = await page.evaluate(session, GAME_SECONDS);
    await closeDialogs(page);
    await page.evaluate(playFor, 1);
    const after = await measure(page);
    const c = await page.evaluate(() => window.__census);
    return {steps, before, after, census: c};
  };
  const record = (id, run, events, t0, extra) => {
    const shaderErrors = events.console.filter(t => /shader|program|compile|GLSL/i.test(t));
    const row = {label: LABEL, id, run, seconds: Math.round((Date.now() - t0) / 1000), crashed: events.crashed ?? null, hang: events.hang ?? null, pageerrors: events.pageerrors, consoleErrors: events.console.filter(t => !shaderErrors.includes(t)), shaderErrors, heap: events.heap && Object.fromEntries(Object.entries(events.heap).map(([k, v]) => [k, typeof v === "number" ? Math.round(v) : Array.isArray(v) ? v.slice(0, 3) : v])), ...extra};
    if (events.heap) events.heap.peakWorkerMb = events.heap.peakSumWorkersMb = events.heap.peakPageMb = events.heap.peakTabMb = events.heap.peakCommittedMb = 0; // the next place in the same page starts its own peaks
    row.nan = !!(extra.after && (extra.after.nanPlayer || extra.after.nanCamera || extra.after.nanMobs.length));
    if (row.crashed || row.hang || row.pageerrors.length || row.nan || row.census?.contextLost || row.census?.workerErrors.length) failed = true;
    fs.appendFileSync(OUT, JSON.stringify(row) + "\n");
    console.log(`${row.crashed || row.hang ? "CRASH" : row.pageerrors.length ? "ERR  " : "ok   "} ${LABEL} ${id} run${run} ${row.seconds}s pageerr=${row.pageerrors.length} console=${row.consoleErrors.length} shader=${shaderErrors.length} heap ${row.before?.heapMb}->${row.after?.heapMb} MB peak tab ${row.heap?.peakTabMb} committed workers ${row.heap?.peakCommittedMb} (worker max ${row.heap?.peakWorkerMb}, ${row.heap?.workers} workers) rss ${row.before?.rssMb}->${row.after?.rssMb} maxframe ${Math.round(row.census?.maxFrameMs ?? 0)}ms`);
  };
  /** Command. Runs fn; a crash, protocol hang or page close is recorded instead of thrown (the census must go on), anything else rethrows. */
  const guarded = async (page, events, fn) => {
    try { return await fn(); }
    catch (e) {
      if (events.crashed || events.closed || /Target closed|Session closed|crashed|timed out|Timeout|Navigating frame was detached|Execution context was destroyed/i.test(e.message)) { events.hang = events.crashed ? null : `${e.message.slice(0, 200)}`; return null; }
      throw e;
    }
  };

  const list = await (async () => {
    const events = {pageerrors: [], console: []}, page = await openPage(events);
    console.log("listing: opening title page");
    await page.goto(`${BASE}?scripted=1&backdrop=off`, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
    await page.waitForFunction("window.__voxel", {timeout: LOAD_TIMEOUT_MS});
    const demos = await page.evaluate(() => __voxel.DEMOS.map(d => d.id));
    if (TARGETS === "demos") { await page.close(); return {demos, places: []}; }  // the Places rows need a running world; a census of demos only does not start one
    console.log("listing: starting a world for the Places rows");
    await page.evaluate(world => { __voxel.startWorld(world); }, PLACE_WORLD);
    await waitReady(page, events);
    const places = await page.evaluate(() => __voxel.game.chat.commands.get?.("warp")?.complete(__voxel.game, 0).filter(id => !id.startsWith("demo:")) ?? null);
    await page.close();
    if (TARGETS !== "demos" && !places) throw new Error("cannot list Places rows: chat.commands.get(\"warp\").complete is missing");
    return {demos, places};
  })();
  console.log(`census ${LABEL}: ${list.demos.length} demos, ${list.places.length} places rows`);
  const want = id => !IDS || IDS.includes(id);

  for (let run = 1; run <= RUNS; run++) {
    if (TARGETS === "demos" || TARGETS === "all") {
      // REUSE demos share one page (the next one is started with startWorld, like the Demos menu does in a running game), then a fresh page: the first demo of a page loads the
      // whole bundle, the others only the world, and a player who tries demo after demo in one tab is the memory-growth case.
      let queue = list.demos.filter(d => (want(`demo:${d}`) || want(d)) && !alreadyDone().has(`demo:${d}|${run}`));
      while (queue.length) {
        const events = {pageerrors: [], console: []}, page = await openPage(events), chunk = queue.slice(0, REUSE);
        let current = null;
        await guarded(page, events, async () => {
          for (const [i, id] of chunk.entries()) {
            current = id;
            const t0 = Date.now(), mark = {pageerrors: events.pageerrors.length, console: events.console.length};
            if (i === 0) {
              await page.goto(`${BASE}?demo=${id}&scripted=1&backdrop=off`, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
              await waitReady(page, events);
            } else {
              await page.evaluate(id => { window.__prevWorld = __voxel.game.world; __voxel.startWorld(__voxel.DEMOS.find(d => d.id === id).spec); }, id);
              await Promise.race([events.crashPromise, page.waitForFunction("__voxel.game.world !== window.__prevWorld && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud", {timeout: LOAD_TIMEOUT_MS, polling: 500})]);
            }
            if (QUALITY !== null) await page.evaluate(q => __voxel.game.renderer.setQuality(q), QUALITY);
            await page.evaluate(playFor, SETTLE_GAME_S);
            const before = await measure(page);
            const extra = await playOne(page, events, before);
            record(`demo:${id}`, run, {pageerrors: events.pageerrors.slice(mark.pageerrors), console: events.console.slice(mark.console), heap: events.heap}, t0, extra);
            queue.shift(); current = null;
          }
        });
        if (current) { record(`demo:${current}`, run, events, Date.now(), {}); queue.shift(); }  // crashed or hung while this demo was loading or running
        await page.close().catch(() => {});
      }
    }
    if (TARGETS === "places" || TARGETS === "all") {
      let queue = list.places.filter(id => (want(`place:${id}`) || want(id)) && !alreadyDone().has(`place:${id}|${run}`));
      while (queue.length) {
        const events = {pageerrors: [], console: []}, page = await openPage(events);
        let current = null;
        await guarded(page, events, async () => {
          await page.goto(`${BASE}?scripted=1&backdrop=off`, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
          await page.waitForFunction("window.__voxel", {timeout: LOAD_TIMEOUT_MS});
          await page.evaluate(world => { __voxel.startWorld(world); }, PLACE_WORLD);
          await waitReady(page, events);
          if (QUALITY !== null) await page.evaluate(q => __voxel.game.renderer.setQuality(q), QUALITY);
          while (queue.length) {
            current = queue[0];
            const t0 = Date.now(), before = await measure(page);
            const mark = {pageerrors: events.pageerrors.length, console: events.console.length};
            const visit = await page.evaluate(id => __voxel.game.vignettes.visit(id, {bestTime: true}).then(t => ({said: String(t).slice(0, 120)}), e => ({failed: String(e.message ?? e).slice(0, 200)})), current);
            await page.evaluate(playFor, SETTLE_GAME_S);
            const sub = {pageerrors: events.pageerrors.slice(mark.pageerrors), console: events.console.slice(mark.console), heap: events.heap};
            const extra = await playOne(page, events, before);
            record(`place:${current}`, run, sub, t0, {...extra, visit});
            queue.shift(); current = null;
          }
        });
        if (current) { record(`place:${current}`, run, events, Date.now(), {}); queue.shift(); }  // crashed or hung on this place: it is the one that was being visited
        await page.close().catch(() => {});
      }
    }
  }
  await browser.close();
  server.close();
  process.exitCode = failed ? 1 : 0;
})().catch(e => { console.error("CENSUS SCRIPT ERROR", e); process.exit(2); });
