// Leak harness for Penguin Voxel: N world hops of every kind on a BUILT page; after each hop it records what can only grow when something is not torn down.
// Usage (cwd agents/.scratchpad/tools, one browser at a time, check `uptime` first):
//   NODE_PATH=$PWD/node_modules RUN_TIMEOUT=3000 bash browser_slot.sh node ../../../apps/voxel/tests/leak_hops.cjs --build <dist dir> --hops 20 --out <file.jsonl> [--kinds kettle,home,...] [--check 1] [--warm <hops not measured>] [--shots <dir>]
// A hop is one world start: an Age link (kettle), a seam (the Backrooms, yellowrooms), a portal (the Cinderlands gate world), a demo switch (startWorld of a demo spec),
// a Warp to a place in another world (universe goTo, the Moon), space (the Orbital Station), the Tardis, the Front. Every other hop returns "home", so the page keeps
// coming back to a comparable state. The record of a hop: scene children (direct and all), renderer.info memory (geometries, textures) and programs, JS heap after a forced GC,
// heap of every worker, live workers, live event listeners (by target kind), live intervals/timeouts/animation-frame callbacks, live object URLs, live WebGL contexts.
// --check 1: exit code 1 when the last "home" visit holds more than the first "home" visit AFTER ONE WARM-UP CYCLE by more than the noise floor (see NOISE below). The first visit to each
// kind fills caches that live as long as the page (model geometries, painted textures, compiled programs), so the first cycle is not measured; with fewer than two cycles it is. `--warm N` sets the number of unmeasured hops.
const puppeteer = require("puppeteer");
const http = require("http");
const fs = require("fs");
const path = require("path");

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc, []));
const BUILD = path.resolve(args.build), HOPS = Number(args.hops ?? 20), OUT = path.resolve(args.out ?? "leak_hops.jsonl"), CHECK = Number(args.check ?? 0), PORT = Number(args.port ?? 0);
/** The hop cycle: every kind of world start, each followed by a return home. `demo:` is a startWorld of that demo; `place:` a Warp (universe goTo). Not game limits: a test choice. */
const DEFAULT_KINDS = ["age:kettle", "home", "age:yellowrooms", "home", "age:tardis", "home", "place:moon", "home"];
/** The other kinds, as a second cycle (`--kinds other`): a portal world (cinder), the Front, the Orbital Station (space), a demo switch. */
const OTHER_KINDS = ["age:cinder", "home", "age:front", "home", "age:station", "home", "demo:wanderer", "age:kettle"];
const KINDS = args.kinds === "other" ? OTHER_KINDS : args.kinds ? args.kinds.split(",") : DEFAULT_KINDS;
/**
 * What may differ between two visits home, after the warm-up cycle, without being a leak. A home visit restarts the same saved world, so counts should be equal; each floor says what the slack is for.
 * Measured on the fixed build over 20 hops (agents/reports/leak295.md): scene children +0, geometries +6, textures +6, heap -0.4 MiB, timers +0, workers +0, listeners +0 to +4.
 * Before the fix the same run grew scene children +172, geometries +222, textures +35, timers +35 (and heap +7.7 MiB: the heap is the weakest signal, GC timing moves it by a few MiB).
 *   sceneChildren 4: a pooled sprite or a creature group that comes and goes with chance (the fixed build showed 0).
 *   geometries 20, textures 8: the belt's sky bodies upload one 128 px texture per cube face the first time that face is drawn (6 faces per body, bounded, space/view.js), and model caches
 *     (skins, designer people) upload a geometry the first time a kind is seen.
 *   heapMiB 16: GC timing and caches; not a precise signal.   listeners 6: UI elements that settle (4 div listeners added in the first hops, then flat).
 *   timers 2: a one-shot timeout in flight at the moment of measuring.   workers, objectUrls, contexts 0: nothing may stay alive after a hop.
 */
const NOISE = {sceneChildren: 4, geometries: 20, textures: 8, heapMiB: 16, workers: 0, listeners: 6, timers: 2, objectUrls: 0, contexts: 0};
const LOAD_TIMEOUT_MS = 600000, HOP_TIMEOUT_MS = 900000, SETTLE_MS = 2500, VIEW = {width: 640, height: 360}, VIEW_COLUMNS = 3;  // 3: the smallest view that finishes loading (game.js LOAD_RADIUS)
const MIME = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".opus": "audio/ogg", ".mjs": "text/javascript"};
const wait = ms => new Promise(r => setTimeout(r, ms));

/** Runs in every new document before the game: counts what the page cannot be asked afterwards. */
function installProbes() {
  const P = window.__probe = {workersMade: 0, workersAlive: new Set(), objectUrls: new Set(), intervals: new Set(), timeouts: new Set(), frames: new Set(), contexts: [], nextId: 0, byKind: {}, pairs: new WeakMap(), errors: []};
  const RealWorkerClass = window.Worker, kind = t => t === window ? "window" : t === document ? "document" : t instanceof RealWorkerClass ? "worker" : t instanceof HTMLElement ? t.tagName.toLowerCase() : t?.constructor?.name || "other";
  const add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener;
  const capture = o => typeof o === "boolean" ? o : !!o?.capture;
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    if (fn && !(opts && typeof opts === "object" && (opts.once || opts.signal))) {  // once and abort-signal listeners remove themselves unseen: not counted
      let m = P.pairs.get(this); if (!m) P.pairs.set(this, m = new Set());
      const key = type + "|" + capture(opts) + "|" + (fn.__id ??= ++P.nextId);
      if (!m.has(key)) { m.add(key); const k = kind(this); P.byKind[k] = (P.byKind[k] ?? 0) + 1; }
    }
    return add.call(this, type, fn, opts);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, opts) {
    const m = P.pairs.get(this);
    if (m && fn) { const key = type + "|" + capture(opts) + "|" + fn.__id; if (m.delete(key)) P.byKind[kind(this)]--; }
    return rem.call(this, type, fn, opts);
  };
  const RealWorker = window.Worker;
  window.Worker = class extends RealWorker {
    constructor(url, opts) { super(url, opts); P.workersMade++; P.workersAlive.add(this); }
    terminate() { P.workersAlive.delete(this); return super.terminate(); }
  };
  const cu = URL.createObjectURL.bind(URL), ru = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = o => { const u = cu(o); P.objectUrls.add(u); return u; };
  URL.revokeObjectURL = u => { P.objectUrls.delete(u); return ru(u); };
  const si = window.setInterval, ci = window.clearInterval, st = window.setTimeout, ct = window.clearTimeout, raf = window.requestAnimationFrame, caf = window.cancelAnimationFrame;
  P.sites = new Map();
  const site = () => new Error().stack.split("\n").slice(3, 6).map(l => l.trim().replace(/^at /, "").replace(/\(?https?:\/\/[^/]+/, "(")).join(" < ");
  window.setInterval = (fn, ms, ...a) => { const id = si(fn, ms, ...a); P.intervals.add(id); P.sites.set(id, site()); return id; };
  window.clearInterval = id => { P.intervals.delete(id); return ci(id); };
  window.setTimeout = (fn, ms, ...a) => { const id = st(typeof fn === "function" ? (...x) => { P.timeouts.delete(id); return fn(...x); } : fn, ms, ...a); P.timeouts.add(id); return id; };
  window.clearTimeout = id => { P.timeouts.delete(id); return ct(id); };
  window.requestAnimationFrame = fn => { const id = raf(t => { P.frames.delete(id); fn(t); }); P.frames.add(id); return id; };
  window.cancelAnimationFrame = id => { P.frames.delete(id); return caf(id); };
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) { const c = gc.call(this, type, ...rest); if (c && /webgl/.test(type)) P.contexts.push(new WeakRef(c)); return c; };
  window.addEventListener("error", e => P.errors.push(String(e.message).slice(0, 200)));
}

/** Runs in the page. The numbers of one measurement. */
function measure() {
  const g = __voxel.game, P = window.__probe, sc = g.renderer.scene, mem = g.renderer.gl.info.memory;
  let all = 0, emptyGroups = 0; sc.traverse(o => { all++; if (o.type === "Group" && o.children.length === 0 && o.parent === sc) emptyGroups++; });
  const byName = {}; for (const c of sc.children) { const k = c.type + (c.name ? ":" + c.name : ""); byName[k] = (byName[k] ?? 0) + 1; }
  return {sceneChildren: sc.children.length, sceneObjects: all, emptyGroups, geometries: mem.geometries, textures: mem.textures, programs: g.renderer.gl.info.programs?.length ?? null,
    listeners: Object.entries(P.byKind).filter(([k]) => k !== "worker").reduce((a, [, b]) => a + b, 0),  listenerKinds: {...P.byKind}, intervals: P.intervals.size, intervalSites: Object.entries([...P.intervals].reduce((a, id) => { const k = P.sites.get(id); a[k] = (a[k] ?? 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 12), timeouts: P.timeouts.size, frames: P.frames.size, objectUrls: P.objectUrls.size,
    workersMade: P.workersMade, workersAlive: P.workersAlive.size, contexts: P.contexts.filter(r => r.deref()).length, errors: P.errors.length, byName};
}

/** Runs in the page. One hop; resolves when the new world is up (not loading, a new World object). */
async function hop(spec) {
  const g = __voxel.game, before = g.world;
  const [kind, id] = spec.split(":");
  if (kind === "home" && g.ages.id === null) return false; // a demo or a new world is the home world already: Ages.link("home") does nothing there
  if (kind === "home") await g.ages.link("home");
  else if (kind === "age") await g.ages.link(id);
  else if (kind === "demo") __voxel.startWorld(__voxel.DEMOS.find(d => d.id === id).spec);
  else if (kind === "place") await __voxel.modules.universe.goTo(g, id);
  else throw new Error("unknown hop kind " + spec);
  const dead = Date.now() + 800000;
  while (g.world === before || g.loading || !g.hud) { if (Date.now() > dead) throw new Error("world did not come up after " + spec); await new Promise(r => setTimeout(r, 250)); }
  g.setSettings({viewDistance: 3});
  return true;
}

(async () => {
  const server = http.createServer((q, r) => { const f = path.join(BUILD, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404).end(); return; } r.writeHead(200, {"Content-Type": MIME[path.extname(f)] ?? "application/octet-stream"}).end(d); }); });
  await new Promise(r => server.listen(PORT, "127.0.0.1", r));
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 1800000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const page = await browser.newPage();
  await page.setViewport(VIEW);
  let crashed = false;
  page.on("error", e => { crashed = true; console.log("CRASH", e.message); });
  page.on("pageerror", e => console.log("PAGEERROR", e.message.slice(0, 300)));
  await page.evaluateOnNewDocument(installProbes);
  const cdp = await page.createCDPSession();
  await cdp.send("Performance.enable"); await cdp.send("HeapProfiler.enable");
  const heapMiB = async () => { await cdp.send("HeapProfiler.collectGarbage"); await cdp.send("HeapProfiler.collectGarbage"); const m = (await cdp.send("Performance.getMetrics")).metrics.find(x => x.name === "JSHeapUsedSize"); return m.value / 1048576; };
  const workerHeaps = async () => { const out = []; for (const w of page.workers()) out.push(Math.round((await w.client.send("Runtime.getHeapUsage")).usedSize / 1048576)); return out; };
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?seed=leak295&mode=creative&scripted=1&backdrop=off`, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
  await page.waitForFunction("window.__voxel && __voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud", {timeout: LOAD_TIMEOUT_MS, polling: 500});
  await page.evaluate(() => { __voxel.game.setSettings({viewDistance: 3}); __voxel.game.input.scripted = true; });
  fs.writeFileSync(OUT, "");
  const records = [];
  const record = async (label, i) => {
    await wait(SETTLE_MS);
    const r = {i, hop: label, ...(await page.evaluate(measure)), heapMiB: +(await heapMiB()).toFixed(1), workerHeapsMiB: await workerHeaps(), pageWorkers: page.workers().length, t: Date.now()};
    if (args.shots) { fs.mkdirSync(args.shots, {recursive: true}); await page.screenshot({path: path.join(args.shots, String(i).padStart(2, "0") + "_" + label.replace(/\W+/g, "_") + ".png")}); }
    records.push(r); fs.appendFileSync(OUT, JSON.stringify(r) + "\n");
    console.log(`#${i} ${label}: scene ${r.sceneChildren} (all ${r.sceneObjects}, empty groups ${r.emptyGroups}) geom ${r.geometries} tex ${r.textures} prog ${r.programs} heap ${r.heapMiB} MiB listeners ${r.listeners} timers ${r.intervals}/${r.timeouts}/${r.frames} urls ${r.objectUrls} workers made ${r.workersMade} alive ${r.workersAlive}/${r.pageWorkers} ctx ${r.contexts} workerheaps ${r.workerHeapsMiB.join(",")}`);
  };
  await record("start", 0);
  for (let i = 1; i <= HOPS && !crashed; i++) {
    const spec = KINDS[(i - 1) % KINDS.length];
    const moved = await page.evaluate(hop, spec);
    await record(moved ? spec : spec + " (already there)", i);
  }
  const warm = args.warm !== undefined ? Number(args.warm) : HOPS >= 2 * KINDS.length ? KINDS.length : 0, homes = records.filter(r => r.i > warm && r.hop.startsWith("home"));
  let failed = crashed;
  if (CHECK && homes.length >= 2) {
    const a = homes[0], b = homes[homes.length - 1], grow = {sceneChildren: b.sceneChildren - a.sceneChildren, geometries: b.geometries - a.geometries, textures: b.textures - a.textures, heapMiB: b.heapMiB - a.heapMiB,
      workers: b.pageWorkers - a.pageWorkers, listeners: b.listeners - a.listeners, timers: b.intervals + b.timeouts + b.frames - a.intervals - a.timeouts - a.frames, objectUrls: b.objectUrls - a.objectUrls, contexts: b.contexts - a.contexts};
    for (const [k, n] of Object.entries(grow)) if (n > NOISE[k]) { failed = true; console.log(`LEAK ${k}: first home ${n >= 0 ? "+" : ""}${n.toFixed(1)} over (noise floor ${NOISE[k]})`); }
    console.log("growth first home -> last home:", JSON.stringify(grow));
  }
  await browser.close().catch(() => {}); server.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log("FAILED", e.stack.slice(0, 600)); process.exit(1); });
