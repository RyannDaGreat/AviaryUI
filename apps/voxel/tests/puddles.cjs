// Rain puddles in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh, a dev server of apps/voxel running):
//   NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/puddles.cjs <url> <outDir> <full|perf>   (VIEW="x,z" overrides the puddle spot, for the old code)
// An arena of stone with a roof over one corner and a shallow pool. It rains until the puddles are full; then: screenshots (rain, mid-splash, wet prints, dried),
// logs of every sound call and splash call, and the frame time at one fixed view (rain with puddles, puddles off, dry) for a before/after comparison.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const URL = process.argv[2], OUT = path.resolve(process.argv[3]), MODE = process.argv[4] ?? "full";
fs.mkdirSync(OUT, {recursive: true});
const PROTOCOL_TIMEOUT_MS = 900000;
/** The first load of a cold dev server transforms every module. */
const GOTO_TIMEOUT_MS = 300000;
/** Perf view size (pixels): small, so each frame is short and the minimum over many frames is a fair measure on a busy machine. */
const PERF_VIEW = {width: 480, height: 270};
/** Frames timed per condition; the median is reported. */
const PERF_FRAMES = 12, PERF_ROUNDS = 4;
/** VIEW="x,z": the puddle spot to look at (the old code has no puddleAt to find one; use the spot a run of the new code printed). */
const VIEW = process.env.VIEW?.split(",").map(Number);

const HELPERS = () => {
  const g = () => __voxel.game;
  const STEP = 1 / 30;
  window.L = {plays: [], fx: [], events: []};
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    async real(seconds) { for (let left = seconds; left > 1e-9; left -= STEP) { g().advance(Math.min(left, STEP)); await T.wait(STEP * 1000); } },
    /** Runs game time without waiting for real time (weather and wetness only). */
    sim(seconds, dt = 0.5) { for (let t = 0; t < seconds; t += dt) g().advance(dt); },
    async load(spec) {
      g().manualClock = false;
      if (g().settings.camera !== 0) g().setSettings({camera: 0});
      __voxel.startWorld(spec); g().input.scripted = true;
      const w0 = performance.now(), LOAD_MS = 240000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - w0 > LOAD_MS) throw new Error(`world did not load in ${LOAD_MS} ms`); await T.wait(100); }
      g().manualClock = true;
      await T.real(0.3);
    },
    instrument() {
      const game = g(), A = game.audio;
      A.startContext();
      const play = A.play;
      A.play = (name, o) => { L.plays.push({t: performance.now(), name, volume: o?.volume ?? 1}); return play(name, o); };
      const water = game.fx.water, splash = water.splash.bind(water);
      water.splash = (x, y, z, s, size) => { L.fx.push({x, y, z, strength: s, size}); return splash(x, y, z, s, size); };
      const fp = game.fx.footprints, step = fp.step.bind(fp);
      fp.step = (...a) => { L.events.push({type: "print", material: a[2], wet: a[5], count: fp.mesh.count}); return step(...a); };
    },
    /** Time of n draws (ms) at the current view; each ends with a 1 pixel read, which waits until the (software) GPU has finished the frame. Returns the minimum and the median. */
    frameMs(n) {
      const game = g(), gl = game.renderer.gl.getContext(), px = new Uint8Array(4), times = [];
      for (let i = 0; i < n; i++) {
        const t0 = performance.now();
        game.draw(1 / 60);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        times.push(performance.now() - t0);
      }
      times.sort((x, y) => x - y);
      return {median: times[times.length >> 1], min: times[0], max: times[times.length - 1]};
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
    await page.goto(`${URL}?theme=dark&backdrop=off`, {waitUntil: "load", timeout: GOTO_TIMEOUT_MS});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(HELPERS);
    /** A screenshot with the error banner of the (dev server's) mesh worker dismissed first, so it does not cover the picture. */
    const shot = async name => { await page.evaluate(() => { for (const b of document.querySelectorAll("button")) if (b.textContent.trim() === "DISMISS") b.click(); }); await page.screenshot({path: `${OUT}/${name}.png`}); };

    const setup = await page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.35});
      const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body;
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      // arena: stone to y0-1 (top face at y0), air above; a roof of planks at y0+4 over x0+1..x0+12, z0-12..z0-3; a shallow pool (one block deep) at x0-11..x0-5, z0+2..z0+9
      for (let x = x0 - 12; x <= x0 + 12; x++) for (let z = z0 - 12; z <= z0 + 12; z++) {
        for (let y = y0 - 6; y < y0; y++) g.world.setBlock(x, y, z, ID.stone);
        for (let y = y0; y < y0 + 12; y++) g.world.setBlock(x, y, z, 0);
      }
      for (let x = x0 + 1; x <= x0 + 12; x++) for (let z = z0 - 12; z <= z0 - 3; z++) g.world.setBlock(x, y0 + 4, z, ID.planks ?? ID.oak_planks);
      for (let x = x0 - 11; x <= x0 - 5; x++) for (let z = z0 + 2; z <= z0 + 9; z++) g.world.setBlock(x, y0 - 1, z, ID.water_8);
      window.P = {x0, y0, z0};
      g.player.teleport(x0 + 0.5, y0, z0 + 11.5);
      await T.real(1.5);
      T.instrument();
      g.weather.set("rain");
      T.sim(20);
      g.weather.damp = 1; g.weather.puddle = 1; // rain holds them there
      T.sim(2);
      return {P, puddle: g.weather.puddle, damp: g.weather.damp, active: g.weather.active, kind: g.weather.status()};
    });
    console.log("setup", JSON.stringify(setup));

    // a puddle cell far from the roof, with the most puddle cells around it
    const spot = VIEW ? {best: {x: VIEW[0], z: VIEW[1]}, roofed: false} : await page.evaluate(() => {
      const g = __voxel.game, {x0, y0, z0} = P, w = g.weather;
      let best = null;
      for (let x = x0 - 4; x <= x0 + 11; x += 0.25) for (let z = z0 - 2; z <= z0 + 10; z += 0.25) {
        if (!w.puddleAt(x, y0, z)) continue;
        let n = 0;
        for (let dx = -1; dx <= 1; dx += 0.25) for (let dz = -1; dz <= 1; dz += 0.25) if (w.puddleAt(x + dx, y0, z + dz)) n++;
        if (!best || n > best.n) best = {x, z, n};
      }
      const roofed = w.puddleAt(x0 + 5, y0, z0 - 8), shareOpen = (() => { let n = 0, t = 0; for (let x = x0 - 4; x <= x0 + 11; x += 0.25) for (let z = z0 - 2; z <= z0 + 10; z += 0.25) { t++; if (w.puddleAt(x, y0, z)) n++; } return n / t; })();
      return {best, roofed, shareOpen};
    });
    console.log("spot", JSON.stringify(spot));
    check("a puddle cell exists on open ground", spot.best !== null);
    check("no puddle under the roof", spot.roofed === false);
    const view = async (dx, dz, yaw, pitch) => page.evaluate(async (dx, dz, yaw, pitch) => {
      const g = __voxel.game, {x0, y0, z0} = P, p = g.player;
      p.teleport(dx, y0, dz); p.yaw = yaw; p.pitch = pitch; p.body.vx = p.body.vz = 0; p.dripTime = 0;
      await T.real(1.0);
    }, dx, dz, yaw, pitch);

    // fixed view for the screenshots and the timing: standing 3.5 blocks south of the best puddle cell, looking north and down
    const sx = spot.best.x, sz = spot.best.z + 3.5;
    await view(sx, sz, 0, -0.55);
    await shot("1_rain_puddles");
    // timing: the conditions take turns for PERF_ROUNDS rounds (the machine is busy with other jobs: only an interleaved ratio means anything)
    const hasSetting = await page.evaluate(() => __voxel.game.settings.puddles !== undefined);
    const CONDITIONS = hasSetting ? ["rainPuddles", "puddlesOff", "dry"] : ["rainPuddles", "dry"];
    await page.setViewport(PERF_VIEW);
    await page.evaluate(() => T.real(0.5));
    const samples = Object.fromEntries(CONDITIONS.map(c => [c, []]));
    for (let round = 0; round < PERF_ROUNDS; round++) for (const cond of CONDITIONS) {
      await page.evaluate(async cond => {
        const g = __voxel.game;
        if (cond === "dry") { g.weather.set("clear"); g.weather.damp = 0; g.weather.puddle = 0; }
        else { g.weather.set("rain"); g.weather.damp = 1; g.weather.puddle = 1; }
        if (g.settings.puddles !== undefined) g.setSettings({puddles: cond !== "puddlesOff"});
        T.sim(0.5); await T.real(0.2);
      }, cond);
      const r = await page.evaluate(n => T.frameMs(n), PERF_FRAMES);
      samples[cond].push(r);
      if (round === 0 && cond === "puddlesOff") await shot("1b_puddles_off");
    }
    const perf = Object.fromEntries(CONDITIONS.map(c => [c, {medianOfMedians: samples[c].map(r => r.median).sort((x, y) => x - y)[samples[c].length >> 1], bestMin: Math.min(...samples[c].map(r => r.min)), rounds: samples[c].map(r => Math.round(r.median))}]));
    await page.setViewport({width: 1280, height: 720});
    await page.evaluate(() => T.real(0.5));
    console.log("perf", JSON.stringify(perf));
    fs.writeFileSync(`${OUT}/perf.json`, JSON.stringify(perf, null, 1));
    if (MODE !== "full") { await browser.close(); return; }

    // back to rain: a step in the puddle, a sprint through it, a step under the roof with wet feet, a step in the pool
    await page.evaluate(() => { const g = __voxel.game; g.weather.set("rain"); T.sim(5); g.weather.damp = 1; g.weather.puddle = 1; T.sim(1); });
    const stepIn = async (x, z, how) => page.evaluate(async (x, z, how) => {
      const g = __voxel.game, {y0} = P, p = g.player, m = {p: L.plays.length, f: L.fx.length, e: L.events.length};
      p.teleport(x, y0, z); p.body.vx = p.body.vz = 0; p.sprinting = how.sprint; p.sneaking = false;
      g.playerEvent("step", {material: "stone"});
      await T.real(0.2);
      p.sprinting = false;
      return {plays: L.plays.slice(m.p).map(q => q.name + "@" + q.volume.toFixed(2)), fx: L.fx.slice(m.f), prints: L.events.slice(m.e)};
    }, x, z, how);
    await view(sx, sz, 0, -0.55);
    const walk = await stepIn(spot.best.x, spot.best.z, {sprint: false});
    console.log("puddle walk step", JSON.stringify(walk));
    check("puddle step: the wet step sound", walk.plays.some(n => n.startsWith("step_puddle")));
    check("puddle step: a splash picture, small", walk.fx.length === 1 && walk.fx[0].size < 1, JSON.stringify(walk.fx));
    check("puddle step: no print in the puddle itself", walk.prints.length === 0);
    // mid-splash screenshot: the foot lands in the puddle, the camera looks down at it
    await page.evaluate(async (sx0, sz0) => {
      const g = __voxel.game, {y0} = P, p = g.player;
      p.teleport(sx0, y0, sz0); p.yaw = 0; p.pitch = 0; p.body.vx = p.body.vz = 0;
      await T.real(0.5);
      g.playerEvent("step", {material: "stone"}); g.playerEvent("land", {material: "stone", fall: 3});
      g.advance(0.12); // the drops are in the air
      p.teleport(sx0, y0, sz0 + 2.2); p.pitch = -0.5; // step back to see the puddle
      await T.wait(150);
    }, spot.best.x, spot.best.z);
    await shot("2_mid_splash");
    await page.evaluate(() => T.real(1.2));
    const sprint = await stepIn(spot.best.x, spot.best.z, {sprint: true});
    console.log("puddle sprint step", JSON.stringify(sprint));
    check("sprint step: a bigger splash than a walking step", sprint.fx.length === 1 && sprint.fx[0].strength > walk.fx[0].strength);
    const dripping = await page.evaluate(() => __voxel.game.player.dripTime);
    check("a sprint through a puddle makes the player drip", dripping > 0, `dripTime ${dripping}`);
    // wet feet: the next step on dry floor under the roof leaves a dark print
    const under = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, p = g.player, m = {p: L.plays.length, e: L.events.length};
      p.yaw = 0; p.body.vx = p.body.vz = 0;
      for (let i = 0; i < 5; i++) { p.teleport(x0 + 5.5, y0, z0 - 5.5 - i); g.playerEvent("step", {material: "stone"}); await T.real(0.1); } // five steps north under the roof
      p.teleport(x0 + 5.5, y0, z0 - 2.0); p.pitch = -0.45; p.yaw = 0;
      await T.real(0.4);
      return {plays: L.plays.slice(m.p).map(q => q.name), prints: L.events.slice(m.e)};
    });
    console.log("under the roof", JSON.stringify(under));
    check("under the roof: the normal stone step, no puddle sound", under.plays.every(n => n !== "step_puddle") && under.plays.some(n => n === "step_stone"));
    check("under the roof: wet feet leave wet prints", under.prints.length >= 1 && under.prints.every(e => e.material === "stone" && e.wet === true), JSON.stringify(under.prints));
    await shot("3_wet_prints");

    // shallow water: a step in the one block pool
    const pool = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, p = g.player, m = {p: L.plays.length, f: L.fx.length};
      p.teleport(x0 - 8.5, y0 - 1, z0 + 5.5); p.yaw = 0; p.pitch = -0.6; p.body.vx = p.body.vz = 0;
      await T.real(0.6);
      g.playerEvent("step", {material: "stone"});
      await T.real(0.2);
      return {plays: L.plays.slice(m.p).map(q => q.name), fx: L.fx.slice(m.f), y: p.body.y, inWater: p.inWater};
    });
    console.log("shallow water step", JSON.stringify(pool));
    check("shallow water: a step splashes (droplets and a ring)", pool.fx.length === 1, JSON.stringify(pool.fx));
    await shot("3b_shallow_water");

    // a creature walking through the puddle splashes
    const mobSplash = await page.evaluate(async (sx0, sz0) => {
      const g = __voxel.game, {y0} = P, m0 = L.fx.length;
      const m = g.mobs.spawn("sheep", sx0, y0, sz0 + 3);
      if (!m) return {error: "no sheep spawned"};
      m.body.vz = -2.2; m.body.vx = 0; m.body.onGround = true;
      for (let i = 0; i < 6; i++) { m.body.vz = -2.2; await T.real(0.3); }
      const fx = L.fx.slice(m0);
      m.dead = true;
      return {fx: fx.length};
    }, spot.best.x, spot.best.z);
    console.log("creature in puddle", JSON.stringify(mobSplash));

    // drying
    const dryingSamples = [];
    await page.evaluate(() => { const g = __voxel.game; g.weather.set("clear"); });
    for (let k = 0; k < 6; k++) {
      dryingSamples.push(await page.evaluate(() => { const g = __voxel.game; T.sim(30); return {puddle: +g.weather.puddle.toFixed(3), damp: +g.weather.damp.toFixed(3)}; }));
    }
    console.log("drying", JSON.stringify(dryingSamples));
    check("the puddles dry out after the rain", dryingSamples[dryingSamples.length - 1].puddle < dryingSamples[0].puddle && dryingSamples[dryingSamples.length - 1].puddle < 0.15);
    await page.evaluate(() => { const g = __voxel.game; g.weather.puddle = 0.2; g.weather.damp = 0.3; T.sim(0.1); });
    await view(sx, sz, 0, -0.55);
    await shot("4_drying");
    await page.evaluate(() => { const g = __voxel.game; T.sim(60); });
    await shot("5_dried");
    const cpuCost = await page.evaluate(() => {
      const g = __voxel.game, w = g.weather, {y0} = P; w.puddle = 1;
      const N = 20000, t0 = performance.now(); let hits = 0;
      for (let i = 0; i < N; i++) if (w.puddleAt(P.x0 + (i % 100) * 0.1, y0, P.z0 + (i / 100 | 0) * 0.05)) hits++;
      return {callsPerMs: N / (performance.now() - t0), hits};
    });
    console.log("puddleAt cost", JSON.stringify(cpuCost));
    console.log(failed ? `${failed} FAILED` : "all ok");
  } finally {
    await browser.close();
  }
  process.exit(failed ? 1 : 0);
})();
