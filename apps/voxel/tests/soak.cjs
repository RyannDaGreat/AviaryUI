// Long-run soak of Penguin Voxel (software or real WebGL): fresh worlds at several seeds and every world era, plus the Moon, a station, Ages and
// the Backrooms, driven by scripted play for N game minutes each (the clock is sped up: game.advance runs the world without drawing).
// Per game minute it plays one phase (long flights to force chunk generation and unloading, walking, armies by /summon, weapons, a vehicle,
// weather and day/night, every UI window, hopping between worlds) and then samples: JS heap, three.js geometries/textures/programs, world
// columns and layer bytes, world workers and their restarts, creature count. It FAILS (exit 1) on: a page error, a console error, a faults
// banner, a world worker restart, a lost WebGL context, a scripted action that threw, a world that did not load. Heap and GPU resources
// are only reported (a leak shows as growth between the first and last samples of a scenario; printed with the slope per game minute).
// Needs a BUILT page served over http (vite build, then any static server): the dev server serves 2400 modules one by one, and under load Chromium refuses the
// storm (ERR_INSUFFICIENT_RESOURCES) so the workers never start. The script only uses `__voxel` (game, startWorld, openDialog, DEMOS, modules). Software GL runs about
// 1 fps: the soak is slow in real time but not in game time (a 10 game minute scenario takes a few real minutes).
//
// Run: cd agents/.scratchpad/tools && RUN_TIMEOUT=7200 bash browser_slot.sh node <repo>/apps/voxel/tests/soak.cjs [outDir]
// Env: VOXEL_URL (default http://localhost:49320/), SOAK_MINUTES (game minutes per scenario, default 10), SOAK_ONLY (comma list of scenario ids),
//      SOAK_DUMPIO=1 (print the browser's own stderr: why a tab died),
//      SOAK_LIST=1 (print the scenario ids and stop), SOAK_STEP (game seconds per advance call, default 0.5).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const {execFileSync} = require("child_process");

const BASE = process.env.VOXEL_URL ?? "http://localhost:49320/";
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/soak"));
const MINUTES = Number(process.env.SOAK_MINUTES ?? 10);
const ONLY = process.env.SOAK_ONLY?.split(",");
/** Game seconds one advance call runs: coarse enough to be quick, fine enough that physics and vehicles do not tunnel (the game slices it at 0.05 s). */
const STEP = Number(process.env.SOAK_STEP ?? 0.5);
/** Real milliseconds given to the event loop after each advance call: the world workers answer through messages, which only arrive between calls. */
const YIELD_MS = 15;
/** Real milliseconds a world may take to load or a worker answer burst to settle before the soak calls it a failure (software GL, loaded machine). */
const LOAD_MS = 600000;
const PROTOCOL_TIMEOUT_MS = 3600000;
/** Game seconds in a minute of the soak. */
const MINUTE = 60;
const SEEDS = ["penguin", "soak-alpha", "soak-bravo"];
const ERAS = [1, 2, 3, 4, 5];
/** Phases, played in turn one per game minute. `hop` only runs in a scenario that lists worlds to hop to. */
const PHASES = ["fly", "summon", "walk", "weapons", "windows", "clock", "vehicle", "hop", "fly"];
/** Game seconds a flight first climbs, to be above the roofs and walls of the spawn. */
const CLIMB_SECONDS = 6;
/** Game seconds a walk first waits for the player to land after a flight (a fall of a hundred blocks takes about five). */
const FALL_SECONDS = 8;
/** Where a long flight goes, in blocks per leg: far past the view distance, so chunks load ahead and unload behind. */
const FLY_LEG_BLOCKS = 1500;
const WINDOW_DIALOGS = [["pack", {tab: "pack"}], ["pack", {tab: "guide"}], ["pack", {tab: "dex"}], ["pack", {tab: "creative"}], ["pack", {tab: "spawn"}], ["items", {}], ["warp", {}], ["places", {}], ["locate", {}], ["settings", {}], ["help", {}]];

const SCENARIOS = [
  ...ERAS.flatMap(era => SEEDS.map(seed => ({id: `era${era}_${seed}`, spec: {name: `Soak era ${era}`, seed, era, mode: "creative", time: 0.3}}))),
  {id: "moon", spec: {name: "Soak moon", seed: "penguin", era: 5, mode: "creative", time: 0.3}, hops: ["universe:moon"]},
  {id: "station", spec: {name: "Soak station", seed: "penguin", era: 5, mode: "creative", time: 0.3}, hops: ["universe:station"]},
  {id: "ages", spec: {name: "Soak ages", seed: "soak-ages", era: 5, mode: "creative", time: 0.3}, hops: ["age:kettle", "age:bough", "age:noonwatch", "age:gloam", "age:moor", "age:kilnglass", "age:hushbell", "age:ropeway", "age:mirrormere", "age:saltcellar"]},
  {id: "backrooms", spec: {name: "Soak backrooms", seed: "soak-rooms", era: 5, mode: "creative", time: 0.3}, hops: ["demo:yellowrooms", "demo:yellowrooms_pools", "demo:yellowrooms_vast", "age:chasm", "age:hotel", "age:utility", "age:stacks"]},
  {id: "superstore", spec: {name: "Soak superstore", seed: "penguin", era: 4, mode: "creative", time: 0.3}, hops: ["demo:superstore"]},
];
if (process.env.SOAK_LIST) { console.log(SCENARIOS.map(s => s.id).join("\n")); process.exit(0); }

fs.mkdirSync(OUT, {recursive: true});
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Query. Resident memory (MiB) of the browser process and all its children (renderer, GPU process, workers). */
function browserRssMiB(pid) {
  const rows = execFileSync("ps", ["-eo", "pid=,ppid=,rss="]).toString().trim().split("\n").map(l => l.trim().split(/\s+/).map(Number));
  const kids = new Map(); for (const [p, pp, rss] of rows) kids.set(p, {pp, rss});
  let total = 0;
  for (const [p, {rss}] of kids) { let q = p; while (q && q !== pid) q = kids.get(q)?.pp; if (q === pid) total += rss; }
  return Math.round(total / 1024);
}

/** Pure function. Least-squares slope of ys over xs (units of y per unit of x); NaN with fewer than two points. @example slope([0, 1, 2], [1, 3, 5]) // 2 */
function slope(xs, ys) {
  const n = xs.length; if (n < 2) return NaN;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0; for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  return den ? num / den : NaN;
}

/** Page-side helpers (run in the page once). Every helper that waits throws on a timeout; nothing is swallowed. */
const HELPERS = ({LOAD_MS, YIELD_MS, STEP, FLY_LEG_BLOCKS, MINUTE, CLIMB_SECONDS, FALL_SECONDS}) => {
  const g = () => __voxel.game;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  window.Soak = {
    wait,
    /** Runs the world `seconds` of game time with the clock in our hands; `each` runs before every advance. Throws if the world stands still. */
    async play(seconds, each = () => {}) {
      g().manualClock = true;
      const t0 = g().playTime;
      for (let left = seconds; left > 1e-9; left -= STEP) { each(); g().advance(Math.min(left, STEP)); await wait(YIELD_MS); if (g().loading) await Soak.settle("while playing"); }
      if (seconds > 0 && g().playTime === t0 && !g().live) throw new Error(`play time stands still: dead ${g().player.dead}, uiOpen ${g().uiOpen}, loading ${g().loading}`);
    },
    /** Lets the game run on its own (real time) until loading is over, then takes the clock back. */
    async settle(label = "") {
      g().manualClock = false;
      const w0 = performance.now();
      let n = 0;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - w0 > LOAD_MS) throw new Error(`world did not finish loading in ${LOAD_MS} ms ${label}`); await wait(100); if (++n % 100 === 0) console.log(`soak: still loading ${label} (${Math.round((performance.now() - w0) / 1000)} s, progress ${JSON.stringify(g().world?.progress?.())})`); }
      g().manualClock = true;
    },
    async start(spec) {
      g().manualClock = false;
      if (g().settings.camera !== 0) g().setSettings({camera: 0});
      console.log("soak: startWorld");
      __voxel.startWorld(spec); g().input.scripted = true;
      console.log("soak: started, waiting for the load");
      await Soak.settle("at start");
      g().player.mode = "creative";
    },
    /** Runs a chat command as the player typed it, minus the echo; a refused command (unknown kind, bad count) throws its own message, so a wrong soak script is loud. */
    chat(line) { return [...g().chat.commands.run(line, g())]; },
    /** One reading of everything that could leak or grow. */
    sample() {
      const G = g(), info = G.renderer.gl.info, mem = G.world.memory(), pool = G.world.pool ?? [];
      return {
        t: G.playTime, heapMiB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
        geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length ?? 0,
        columns: mem.columns, blocksMiB: Math.round(mem.blocks / 1048576), lightMiB: Math.round(mem.light / 1048576), layersMiB: Math.round(mem.layers / 1048576),
        workers: pool.length, restarts: pool.reduce((a, w) => a + w.restarts, 0), mobs: G.mobs.list.length, fps: Math.round(G.fps * 10) / 10,
      };
    },
    /** Flies the player on a straight leg of about `blocks` blocks (creative flight, sprint), looking along the heading. */
    async fly(yaw, blocks = FLY_LEG_BLOCKS) {
      const p = g().player, b = p.body, x0 = b.x, z0 = b.z;
      p.flying = true; p.yaw = yaw; p.pitch = 0;
      g().input.press("jump"); try { await Soak.play(CLIMB_SECONDS); } finally { g().input.releaseAction("jump"); } // climb out of any building or hollow the spawn is in
      g().input.press("forward"); g().input.press("sprint");
      try { await Soak.play(MINUTE, () => { if (Math.hypot(b.x - x0, b.z - z0) >= blocks) g().input.releaseAction("forward"); else { g().input.press("forward"); g().input.press("sprint"); } }); }
      finally { g().input.releaseAction("forward"); g().input.releaseAction("sprint"); }
      return `${Math.round(Math.hypot(b.x - x0, b.z - z0))} (flying ${p.flying}, mode ${p.mode}, locked ${!!p.locked}, at ${b.x.toFixed(0)},${b.y.toFixed(0)},${b.z.toFixed(0)}, ${g().player.dead ? "dead" : "alive"})`;
    },
    async walk(yaw) {
      const p = g().player, b = p.body, x0 = b.x, z0 = b.z;
      p.flying = false; p.yaw = yaw; p.pitch = 0;
      await Soak.play(FALL_SECONDS, () => { b.vx = b.vz = 0; }); // land first: a walk that starts in the air measures the fall
      const x1 = b.x, z1 = b.z;
      let n = 0;
      try { await Soak.play(MINUTE, () => { g().input.press("forward"); g().input.press("sprint"); if (++n % 8 === 0) g().input.press("jump"); else g().input.releaseAction("jump"); }); }
      finally { for (const a of ["forward", "sprint", "jump"]) g().input.releaseAction(a); }
      return `${Math.round(Math.hypot(b.x - x1, b.z - z1))} (ground ${b.onGround}, at ${b.x.toFixed(0)},${b.y.toFixed(0)},${b.z.toFixed(0)})`;
    },
    async fire(seconds) {
      const G = g(), p = G.player;
      for (const it of ["pebble_pistol", "bolt_slinger", "spore_popper"]) Soak.chat(`/give ${it} 1`);
      for (const it of ["pebble", "bolt", "spore"]) Soak.chat(`/give ${it} 99`);
      let n = 0, shots = 0;
      await Soak.play(seconds, () => {
        if (n % 40 === 0) { G.inventory.selected = (G.inventory.selected + 1) % 9; p.yaw += 1.3; }
        G.input.press("attack"); if (n % 3 === 0) G.input.releaseAction("attack"); else shots++; n++;
      });
      G.input.releaseAction("attack");
      return shots;
    },
    /** Opens a dialog as the game does, lets it draw, closes it with the Escape key (the real close path). */
    async dialog(name, data) { __voxel.openDialog(name, data); await wait(1500); },
    drawFrames: n => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
  };
};

/** Command (page-side + node-side). Plays one phase; returns a short note. Throws when the phase's action throws. */
async function playPhase(page, name, scenario, minute) {
  const yaw = (minute * 2.399) % (2 * Math.PI); // golden-angle heading: each minute goes somewhere new
  switch (name) {
    case "fly": return `flew ${await page.evaluate((y, n) => Soak.fly(y, n), yaw, FLY_LEG_BLOCKS)}`;
    case "walk": return `walked ${await page.evaluate(y => Soak.walk(y), yaw)}`;
    case "weapons": return `${await page.evaluate(() => Soak.fire(60))} shots`;
    case "summon": return await page.evaluate(async () => {
      const g = __voxel.game; g.player.flying = true;
      for (const line of ["/summon tank 12 grid friendly", "/summon tank 12 grid enemy", "/summon jeep 6 ring enemy", "/summon wolf 10 scatter", "/summon fighter 4 line enemy", "/summon gnome 10 scatter"]) Soak.chat(line);
      await Soak.play(60);
      return `${g.mobs.list.length} creatures after the armies`;
    });
    case "vehicle": return await page.evaluate(async () => {
      const g = __voxel.game, p = g.player; p.flying = false; p.pitch = -Math.PI / 3; Soak.chat("/summon jeep 1 friendly");
      await Soak.play(3); g.input.press("vehicle"); await Soak.play(0.2); g.input.releaseAction("vehicle");
      const rode = !!(p.locked || g.assemblies?.helm);
      let n = 0; await Soak.play(40, () => { g.input.press("forward"); if (++n % 30 === 0) p.yaw += 0.6; });
      g.input.releaseAction("forward"); g.input.press("vehicle"); await Soak.play(0.2); g.input.releaseAction("vehicle");
      return rode ? "rode a jeep" : "no vehicle boarded";
    });
    case "clock": return await page.evaluate(async () => {
      const g = __voxel.game, seen = [];
      for (const [t, w] of [["midnight", "rain"], ["sunrise", "storm"], ["noon", "snow"], ["sunset", "clear"]]) { Soak.chat(`/time set ${t}`); Soak.chat(`/weather ${w}`); await Soak.play(15); seen.push(`${t}/${w}`); }
      return seen.join(" ");
    });
    case "windows": {
      const opened = [];
      for (const [d, data] of WINDOW_DIALOGS) {
        await page.evaluate((d, data) => Soak.dialog(d, data), d, data);
        await page.keyboard.press("Escape"); await sleep(400);
        const stack = await page.evaluate(() => __voxel.escapeStack());
        if (stack.length) throw new Error(`Escape left layers open after the ${d} window (${JSON.stringify(data)}): ${stack.join(" > ")}`);
        opened.push(data.tab ?? d);
      }
      return `opened ${opened.join(", ")}`;
    }
    case "hop": {
      const hops = scenario.hops ?? [];
      if (!hops.length) return "no hop";
      const done = [];
      for (const hop of hops) {
        await page.evaluate(async hop => {
          const [kind, id] = hop.split(":"), g = __voxel.game;
          if (kind === "age") await g.ages.link(id);
          else if (kind === "universe") await __voxel.modules.universe.goTo(g, id);
          else if (kind === "demo") { const d = __voxel.DEMOS.find(x => x.id === id); if (!d) throw new Error(`no demo ${id}`); __voxel.startWorld(d.spec); g.input.scripted = true; }
          await Soak.settle(`after hop ${hop}`); g.player.mode = "creative"; await Soak.play(20);
        }, hop);
        done.push(hop);
      }
      await page.evaluate(async () => { await __voxel.game.ages.link("home"); await Soak.settle("back home"); });
      return `hopped ${done.join(", ")} and home`;
    }
    default: throw new Error(`unknown phase ${name}`);
  }
}

/** Command. Runs one scenario: start, MINUTES phases, a sample after each. Returns {samples, errors}. */
async function runScenario(browser, scenario) {
  const page = await browser.newPage();
  const errors = [], samples = [], log = [];
  const note = (kind, text) => { errors.push({kind, text}); console.log(`  !! ${kind}: ${text.slice(0, 400)}`); };
  await page.setViewport({width: 960, height: 540});
  page.on("pageerror", e => note("pageerror", `${e.message} ${(e.stack || "").split("\n").slice(0, 3).join(" | ")}`));
  page.on("console", m => { if (m.type() === "error") note("console.error", m.text()); else if (m.text().startsWith("soak:") || process.env.SOAK_VERBOSE) console.log(`  [page] ${m.text().slice(0, 300)}`); });
  page.on("error", e => note("page crashed", e.message)); // the tab itself died (out of memory)
  // The hang watchdog worker (src/game/hangwatch/) logs "HANG: main thread stuck in <step> ..." when the page gives no sign of life for 5 s: that fails the soak, and the page is
  // paused through the debugger for a moment so the JS call stack at the stall (the function that is stuck) is printed, then it runs on.
  const cdp = await page.createCDPSession(); await cdp.send("Debugger.enable");
  page.on("workercreated", w => w.on("console", async m => {
    if (!m.text().startsWith("HANG:")) return;
    note("main thread stall", m.text());
    const paused = new Promise(res => cdp.once("Debugger.paused", res));
    await cdp.send("Debugger.pause"); const ev = await paused;
    for (const f of ev.callFrames.slice(0, 20)) console.log(`     at ${f.functionName || "(anonymous)"} ${f.url.split("/").pop()}:${f.location.lineNumber}:${f.location.columnNumber}`);
    await cdp.send("Debugger.resume");
  }));
  page.on("requestfailed", r => note("request failed", `${r.url()} ${r.failure()?.errorText}`));
  page.on("response", r => { if (r.status() >= 400) note("http " + r.status(), r.url()); });
  await page.evaluateOnNewDocument(() => { document.addEventListener("webglcontextlost", () => { window.__ctxLost = (window.__ctxLost ?? 0) + 1; }, true); });
  const pid = browser.process().pid;
  // A crashed tab never answers an evaluate: every page call races against the crash, so it fails at once instead of hanging the soak.
  const crashed = new Promise((_, reject) => page.on("error", e => reject(new Error(`the tab crashed: ${e.message}`))));
  crashed.catch(() => {}); // only silences the unhandled-rejection warning when nothing is racing; the race below surfaces it
  for (const call of ["evaluate", "waitForFunction"]) { const raw = page[call].bind(page); page[call] = (...args) => Promise.race([raw(...args), crashed]); }
  try {
    await page.goto(`${BASE}?theme=dark&backdrop=off`, {waitUntil: "load", timeout: LOAD_MS});
    await page.waitForFunction("window.__voxel && __voxel.game", {timeout: LOAD_MS});
    await page.evaluate(HELPERS, {LOAD_MS, YIELD_MS, STEP, FLY_LEG_BLOCKS, MINUTE, CLIMB_SECONDS, FALL_SECONDS});
    console.log("  page loaded, starting the world");
    await page.evaluate(spec => Soak.start(spec), scenario.spec);
    console.log("  world started");
    for (let minute = 0; minute < MINUTES; minute++) {
      const phase = PHASES[minute % PHASES.length], t0 = Date.now();
      let result;
      try { result = await playPhase(page, phase, scenario, minute); }
      catch (e) { result = `THREW ${e.message}`; note("action", `${phase}: ${e.message}`); await page.evaluate(() => { __voxel.game.setUiOpen(false); }).catch(x => note("recover", x.message)); }
      const s = await page.evaluate(() => Soak.sample());
      s.rssMiB = browserRssMiB(pid); s.minute = minute + 1; s.phase = phase; s.ctxLost = await page.evaluate(() => window.__ctxLost ?? 0);
      samples.push(s);
      if (s.restarts) note("worker restarts", `${s.restarts} at minute ${s.minute}`);
      if (s.ctxLost) note("webgl context lost", `${s.ctxLost} at minute ${s.minute}`);
      const fault = await page.evaluate(() => document.querySelector("[role=alert], .fault, .error-banner")?.textContent ?? "");
      if (fault) note("fault banner", fault);
      log.push(`${s.minute}. ${phase}: ${result} | heap ${s.heapMiB} MiB, geo ${s.geometries}, tex ${s.textures}, columns ${s.columns}, mobs ${s.mobs}, rss ${s.rssMiB} MiB (${((Date.now() - t0) / 1000).toFixed(0)} s real)`);
      console.log(`  ${log[log.length - 1]}`);
      fs.writeFileSync(path.join(OUT, `${scenario.id}.json`), JSON.stringify({scenario: scenario.id, samples, errors, log}, null, 1));
      if (errors.some(e => e.kind === "page crashed")) break;
    }
  } catch (e) { note("scenario threw", e.stack ?? e.message); }
  finally { await page.screenshot({path: path.join(OUT, `${scenario.id}.png`)}).catch(e => console.log("  (no final screenshot:", e.message, ")")); await page.close(); }
  return {samples, errors};
}

(async () => {
  const browser = await puppeteer.launch({headless: "new", dumpio: !!process.env.SOAK_DUMPIO, protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const rows = []; let failed = 0;
  try {
    for (const scenario of SCENARIOS) {
      if (ONLY && !ONLY.includes(scenario.id)) continue;
      console.log(`== ${scenario.id}`);
      const {samples, errors} = await runScenario(browser, scenario);
      const xs = samples.map(s => s.minute), heap = samples.map(s => s.heapMiB), rss = samples.map(s => s.rssMiB), geo = samples.map(s => s.geometries), tex = samples.map(s => s.textures);
      const row = {id: scenario.id, minutes: samples.length, errors: errors.length, heapSlope: slope(xs, heap), rssSlope: slope(xs, rss), geoSlope: slope(xs, geo), texSlope: slope(xs, tex), heapEnd: heap.at(-1), rssEnd: rss.at(-1)};
      rows.push(row); if (errors.length || samples.length < MINUTES) failed++;
      console.log(`   -> ${JSON.stringify(row)}`);
    }
  } finally { await browser.close(); }
  console.log("\nscenario | game minutes | errors | heap slope MiB/min | rss slope MiB/min | geometries/min | textures/min | heap end | rss end");
  for (const r of rows) console.log([r.id, r.minutes, r.errors, r.heapSlope.toFixed(1), r.rssSlope.toFixed(1), r.geoSlope.toFixed(1), r.texSlope.toFixed(1), r.heapEnd, r.rssEnd].join(" | "));
  fs.writeFileSync(path.join(OUT, "summary.json"), JSON.stringify(rows, null, 1));
  process.exit(failed ? 1 : 0);
})();
