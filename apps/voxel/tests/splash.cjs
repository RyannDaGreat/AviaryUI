// Splashes in the real game (software WebGL, real audio graph). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/splash.cjs [outDir]
// A pool is dug in a level arena. The player walks in, sprints in and falls in from 2, 5 and 20 blocks; an item and a creature drop in; the player climbs out
// and drips. Every sound call is logged (name, volume, whether the head was under water, the master filter's cutoff) and the loudness at the end of the audio
// graph is measured with an analyser (after the underwater filter): the splash must be audible against the quiet before it, and louder for a harder entry.
// Screenshots of each entry go to outDir (default agents/.scratchpad/feedback/splash).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const PROTOCOL_TIMEOUT_MS = 900000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/feedback/splash"));
fs.mkdirSync(OUT, {recursive: true});
/** A splash must be at least this many times louder (peak) than the quiet just before it. */
const AUDIBLE_RATIO = 3;

/** Page-side helpers. */
const HELPERS = () => {
  const g = () => __voxel.game;
  const STEP = 1 / 30;
  window.L = {plays: [], events: [], fx: [], meter: []};
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    frames: (n = 1) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    /** Runs the game `seconds` of game time, one step per STEP of real time (the audio graph runs in real time). */
    async real(seconds) { for (let left = seconds; left > 1e-9; left -= STEP) { g().advance(Math.min(left, STEP)); await T.wait(STEP * 1000); } },
    async load(spec) {
      g().manualClock = false;
      if (g().settings.camera !== 0) g().setSettings({camera: 0});
      __voxel.startWorld(spec); g().input.scripted = true;
      const w0 = performance.now(), LOAD_MS = 240000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - w0 > LOAD_MS) throw new Error(`world did not load in ${LOAD_MS} ms`); await T.wait(100); }
      g().manualClock = true;
      await T.real(0.3);
    },
    /** Logs every sound call, player event, splash picture and the loudness at the end of the audio graph. */
    instrument() {
      const game = g(), A = game.audio;
      A.startContext();
      const play = A.play;
      A.play = (name, o) => { L.plays.push({t: performance.now(), name, volume: o?.volume ?? 1, pitch: o?.pitch ?? 1, underwater: game.player.underwater, cutoff: A.space?.master.frequency.value ?? null}); return play(name, o); };
      const ev = game.playerEvent.bind(game);
      game.playerEvent = (type, data) => { L.events.push({t: performance.now(), type, data: {...data}}); return ev(type, data); };
      const water = game.fx.water, splash = water.splash.bind(water);
      water.splash = (x, y, z, s) => { L.fx.push({t: performance.now(), x, y, z, strength: s, sprites: game.fx.sprites.count ?? null}); return splash(x, y, z, s); };
      const {ctx, bus} = A.internals, an = ctx.createAnalyser();
      an.fftSize = 1024; bus.master.connect(an);
      const buf = new Float32Array(an.fftSize);
      setInterval(() => { an.getFloatTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v)); L.meter.push({t: performance.now(), peak}); }, 20);
      return {state: ctx.state};
    },
    mark() { return {p: L.plays.length, e: L.events.length, f: L.fx.length, t: performance.now()}; },
    /** What happened since a mark: the sounds, the events, the pictures, the quiet before (peak) and the loudest peak within 0.9 s of the first splash sound. */
    since(m) {
      const plays = L.plays.slice(m.p), events = L.events.slice(m.e), fx = L.fx.slice(m.f);
      const first = plays.find(p => /^splash|^water_drip/.test(p.name));
      const before = L.meter.filter(x => x.t > m.t - 500 && x.t < m.t).reduce((a, x) => Math.max(a, x.peak), 0);
      const after = first ? L.meter.filter(x => x.t >= first.t && x.t < first.t + 900).reduce((a, x) => Math.max(a, x.peak), 0) : 0;
      return {plays: plays.map(p => ({name: p.name, volume: +p.volume.toFixed(2), underwater: p.underwater, cutoff: p.cutoff && Math.round(p.cutoff), dt: Math.round(p.t - m.t)})), events: events.map(e => ({type: e.type, vy: e.data.vy && +e.data.vy.toFixed(1), speed: e.data.speed && +e.data.speed.toFixed(1)})), fx: fx.map(f => +f.strength.toFixed(2)), before: +before.toFixed(4), after: +after.toFixed(4)};
    },
  };
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"]});
  let failed = 0;
  const check = (label, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", label, detail); if (!ok) failed++; };
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    page.on("console", m => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 300)); });
    page.on("pageerror", e => console.log("[pageerror]", e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")));
    page.on("error", e => console.log("[tab crashed]", e.message));
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:46173/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(HELPERS);
    const shot = name => page.screenshot({path: `${OUT}/${name}.png`});
    const setup = await page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.3});
      const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body;
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      // the arena: stone to y0-1 and air above, x0-8..x0+8 and z0-24..z0+6; a pool (water y0-6..y0-1) at x0-6..x0+6, z0-20..z0-1, the bank at z >= z0
      for (let x = x0 - 8; x <= x0 + 8; x++) for (let z = z0 - 24; z <= z0 + 6; z++) {
        for (let y = y0 - 8; y < y0; y++) g.world.setBlock(x, y, z, ID.stone);
        for (let y = y0; y < y0 + 26; y++) g.world.setBlock(x, y, z, 0);
      }
      for (let x = x0 - 6; x <= x0 + 6; x++) for (let z = z0 - 20; z <= z0 - 1; z++) for (let y = y0 - 6; y < y0; y++) g.world.setBlock(x, y, z, ID.water_8);
      window.P = {x0, y0, z0};
      g.player.teleport(x0 + 0.5, y0, z0 + 2.5);
      await T.real(1.5);
      return {...T.instrument(), P};
    });
    console.log("setup", JSON.stringify(setup));
    // out of the water, quiet: the player on the bank, the state of the last scenario cleared
    const reset = async () => page.evaluate(async () => {
      const g = __voxel.game; g.input.releaseAction("forward"); g.input.releaseAction("sprint");
      g.player.teleport(P.x0 + 0.5, P.y0, P.z0 + 2.5); g.player.yaw = 0; g.player.pitch = 0; g.player.dripTime = 0; g.player.sprinting = false; g.player.tapSprint = false;
      await T.real(1.2);
    });
    const results = {};
    const scenario = async (name, fn, seconds, shotAt) => {
      await reset();
      const r = await page.evaluate(async (fnSrc, seconds, name) => {
        const m = T.mark();
        await (new Function("return " + fnSrc))()();
        await T.real(seconds);
        return T.since(m);
      }, typeof fn === "string" ? fn : fn.toString(), seconds, name);
      results[name] = r;
      console.log(name, JSON.stringify(r));
      return r;
    };
    const fall = h => `async () => { const g = __voxel.game; g.player.teleport(P.x0 + 0.5, P.y0 + ${h}, P.z0 - 8.5); g.player.yaw = 0; g.player.pitch = 0; }`; // source text: a closure cannot cross into the page
    await scenario("walk in", async () => { const g = __voxel.game; g.player.teleport(P.x0 + 0.5, P.y0, P.z0 + 1.2); g.input.press("forward"); }, 2.5);
    await scenario("sprint in", async () => { const g = __voxel.game; g.player.teleport(P.x0 + 0.5, P.y0, P.z0 + 3.5); g.input.press("sprint"); g.input.press("forward"); }, 2.5);
    await scenario("fall 2", fall(2), 2.5);
    await scenario("fall 5", fall(5), 2.5);
    await scenario("fall 20", fall(20), 2.5);
    await scenario("item drops in", async () => { const g = __voxel.game; g.player.teleport(P.x0 + 0.5, P.y0, P.z0 + 2.5); g.drop("stone", 1, P.x0 + 2.5, P.y0 + 4, P.z0 - 6.5); }, 2.5);
    await scenario("creature drops in", async () => { const g = __voxel.game; g.player.teleport(P.x0 + 0.5, P.y0, P.z0 + 2.5); const m = g.mobs.spawn("cow", P.x0 + 2.5, P.y0 + 3, P.z0 - 6.5); if (!m) throw new Error("no cow spawned"); }, 3);
    await scenario("climb out and drip", async () => {
      const g = __voxel.game, p = g.player; p.teleport(P.x0 + 0.5, P.y0 - 3, P.z0 - 2.5); // in the water near the bank
      p.yaw = Math.PI; p.pitch = 0; await T.real(1.5); g.input.press("jump"); g.input.press("forward");
      const t0 = performance.now(); while (!p.body.onGround || p.body.y < P.y0 - 0.01) { await T.real(0.1); if (performance.now() - t0 > 20000) throw new Error("did not climb out"); }
      g.input.releaseAction("jump"); g.input.releaseAction("forward");
    }, 3.5);
    await shot("final");
    // checks
    const first = (r, re) => r.plays.find(p => re.test(p.name));
    check("walk in: a plop", first(results["walk in"], /^splash_plop$/));
    check("sprint in: a splash or a plop", first(results["sprint in"], /^splash/));
    check("fall 2: a splash", first(results["fall 2"], /^splash$/));
    check("fall 5: a big splash", first(results["fall 5"], /^splash_big$/));
    check("fall 20: a big splash", first(results["fall 20"], /^splash_big$/));
    for (const n of ["walk in", "sprint in", "fall 2", "fall 5", "fall 20"]) {
      const r = results[n];
      check(`${n}: a splash picture`, r.fx.length >= 1, JSON.stringify(r.fx));
      check(`${n}: audible after the underwater filter`, r.after >= AUDIBLE_RATIO * Math.max(r.before, 0.001), `before ${r.before} after ${r.after}`);
    }
    check("item: a plop", first(results["item drops in"], /^splash/) && results["item drops in"].fx.length >= 1);
    check("creature: a splash", first(results["creature drops in"], /^splash/) && results["creature drops in"].fx.length >= 1);
    check("climbing out: the water pours and drips", results["climb out and drip"].events.some(e => e.type === "leave_water") && results["climb out and drip"].plays.filter(p => p.name === "water_drip").length >= 3);
    const peak = n => results[n].after;
    check("a harder fall is louder", peak("fall 20") > peak("walk in"), `walk ${peak("walk in")}, fall 20 ${peak("fall 20")}`);
    fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
