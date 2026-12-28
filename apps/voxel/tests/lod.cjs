// Far terrain in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:47340/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/lod.cjs [outDir]
// Loads seed "penguin" with far view 512, looks at the horizon from the ground and from y 200, checks that far land is built and
// drawn, hides underground, follows the setting (off, 256 ... 2048), and that the page has no errors. Prints the frame numbers
// (CPU update time, draw calls, triangles, buffer bytes, worker build times). The renderer is SwiftShader on the CPU: frame times
// are only good for comparing with each other. Screenshots go to outDir (default agents/.scratchpad/voxel22/lod/shots).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
/** One page call runs seconds of simulated play under the software renderer: the default 180 s call limit is too short. */
const PROTOCOL_TIMEOUT_MS = 900000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel22/lod/shots"));
fs.mkdirSync(OUT, {recursive: true});

/** Page-side helpers. */
const HELPERS = () => {
  const g = () => __voxel.game;
  /** Game seconds per drawn frame while the test runs the clock. */
  const SIM_STEP = 0.05;
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    frames: (n = 2) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    async sim(seconds) { for (let left = seconds; left > 1e-9; left -= SIM_STEP) { g().advance(Math.min(left, SIM_STEP)); await T.frames(1); } },
    async until(cond, seconds) { for (let t = 0; !cond() && t < seconds; t += SIM_STEP) await T.sim(SIM_STEP); return cond(); },
    async load(spec) {
      g().manualClock = false;
      __voxel.startWorld(spec); g().input.scripted = true;
      const w0 = performance.now(), LOAD_MS = 240000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - w0 > LOAD_MS) throw new Error(`world did not load in ${LOAD_MS} ms`); await T.wait(100); }
      g().manualClock = true;
      await T.sim(0.3);
    },
    /** Waits until far land is built for the current layout and the loaded columns stopped changing. */
    async settle(seconds = 60) {
      const lod = g().farTerrain;
      let last = -1, still = 0;
      return T.until(() => {
        const s = lod.stats(), meshed = [...g().world.columns.values()].filter(c => c.meshes).length;
        still = meshed === last ? still + 1 : 0; last = meshed;
        return s.levels > 0 && !s.pending && lod.requested && still > 20;
      }, seconds);
    },
    /** Average numbers over `n` drawn frames: wall time per frame, far terrain update time, draw calls and triangles of the frame. */
    async measure(n = 20) {
      const info = g().renderer.gl.info, lod = g().farTerrain;
      let ms = 0, upd = 0, calls = 0, tris = 0, t = performance.now();
      for (let i = 0; i < n; i++) {
        await T.sim(0.05);
        const now = performance.now(); ms += now - t; t = now;
        upd += lod.stats().updateMs; calls += info.render.calls; tris += info.render.triangles;
      }
      return {frameMs: +(ms / n).toFixed(1), updateMs: +(upd / n).toFixed(3), drawCalls: Math.round(calls / n), triangles: Math.round(tris / n)};
    },
    look(yaw, pitch) { g().player.yaw = yaw; g().player.pitch = pitch; },
  };
};

/** The checks, in order; each returns numbers for the log and throws on a failure. */
async function run(page, shot) {
  const r = {};
  r.load = await page.evaluate(async () => {
    const g = __voxel.game;
    g.setSettings({farDistance: 512, viewDistance: 6, weather: false, camera: 0});
    await T.load({name: "far", seed: "penguin", mode: "creative", time: 0.2});
    g.player.flying = true;
    const ok = await T.settle();
    const s = g.farTerrain.stats();
    if (!ok || !s.shown || s.levels === 0 || s.triangles === 0) throw new Error(`far land not built on the ground: ${JSON.stringify(s)}`);
    // above the tree tops (the spawn stands in a wood), looking at the horizon
    const b = g.player.body; g.player.teleport(b.x, g.world.terrain.lodSample(Math.floor(b.x), Math.floor(b.z)).h + 16, b.z);
    T.look(0.6, -0.02);
    await T.settle(20);
    await T.sim(0.3);
    return {stats: s, eye: g.player.eye.map(v => +v.toFixed(1)), fog: [g.renderer.fog.near, g.renderer.fog.far], cameraFar: g.renderer.camera.far};
  });
  await shot("ground-horizon");
  await page.evaluate(async () => { T.look(0.6 + Math.PI, -0.02); await T.sim(0.3); });
  await shot("ground-horizon-back");

  r.high = await page.evaluate(async () => {
    const g = __voxel.game, b = g.player.body;
    g.player.teleport(b.x, 200, b.z); g.player.flying = true;
    T.look(0.6, -0.22);
    await T.settle();
    return {stats: g.farTerrain.stats(), eye: g.player.eye.map(v => +v.toFixed(1))};
  });
  await shot("high-horizon");
  await page.evaluate(async () => { T.look(0.6, -0.75); await T.sim(0.3); });
  await shot("high-down-seam");

  r.frames = await page.evaluate(async () => {
    const g = __voxel.game, out = {};
    T.look(0.6, -0.22);
    for (const d of [256, 512, 1024, 2048]) {
      g.setSettings({farDistance: d});
      await T.settle();
      const s = g.farTerrain.stats();
      out[d] = {...(await T.measure()), levels: s.levels, cells: s.cells, lodTriangles: s.triangles, lodDrawn: s.drawCalls, bufferMB: +(s.bufferBytes / 1048576).toFixed(2), maskBytes: s.maskBytes,
        fullBuild: s.fullBuild && {samples: s.fullBuild.samples, sampleMs: +s.fullBuild.sampleMs.toFixed(1), meshMs: +s.fullBuild.meshMs.toFixed(1), waitMs: +s.fullBuild.waitMs.toFixed(1), perLevel: s.fullBuild.perLevel.map(l => `${l.cell}:${l.n}:${l.sampleMs.toFixed(0)}+${l.meshMs.toFixed(0)}ms`).join(" ")}};
    }
    g.setSettings({farDistance: 0});
    await T.sim(0.5);
    out.off = {...(await T.measure()), shown: g.farTerrain.stats().shown, levels: g.farTerrain.stats().levels, fogFar: g.renderer.fog.far};
    if (out.off.shown || out.off.levels !== 0) throw new Error(`far view off still draws: ${JSON.stringify(out.off)}`);
    return out;
  });
  await shot("high-horizon-off");

  r.back = await page.evaluate(async () => {
    const g = __voxel.game;
    g.setSettings({farDistance: 512});
    await T.settle();
    // a step: level 0 snaps and only a few levels are rebuilt
    const b = g.player.body, id0 = g.farTerrain.stats().build.id; g.player.teleport(b.x + 9, b.y, b.z);
    const moved = await T.until(() => !g.farTerrain.stats().pending && g.farTerrain.stats().build.id > id0, 20);
    const s = g.farTerrain.stats(), step = s.build;
    if (!moved || step.samples === 0 || step.samples >= s.cells) throw new Error(`a 9 block step should resample only new rows: ${JSON.stringify(step)}`);
    return {shown: s.shown, step: {levels: step.levels, samples: step.samples, sampleMs: +step.sampleMs.toFixed(1), meshMs: +step.meshMs.toFixed(1), waitMs: +step.waitMs.toFixed(1)}};
  });
  await shot("high-horizon-on-again");

  // the light follows the time of day, and the Fancy level (post pass, screen-space water) draws far land too
  await page.evaluate(async () => { const g = __voxel.game; g.timeOfDay = 0.5; await T.sim(0.3); });
  await shot("high-sunset");
  await page.evaluate(async () => { const g = __voxel.game; g.timeOfDay = 0.75; await T.sim(0.3); });
  await shot("high-night");
  r.fancy = await page.evaluate(async () => {
    const g = __voxel.game;
    g.timeOfDay = 0.25; g.setSettings({graphics: 2, shadows: 2, rays: true, reflections: 1, softEdges: true});
    await T.sim(0.5);
    const m = await T.measure(10);
    g.setSettings({graphics: 1, shadows: 1, rays: false, reflections: 0, softEdges: true});
    return m;
  });
  await page.evaluate(async () => { const g = __voxel.game; g.setSettings({graphics: 2, shadows: 2, rays: true, reflections: 1, softEdges: true}); await T.sim(0.3); });
  await shot("high-fancy");
  await page.evaluate(async () => { const g = __voxel.game; g.setSettings({graphics: 1, shadows: 1, rays: false, reflections: 0, softEdges: true}); await T.sim(0.3); });

  r.underground = await page.evaluate(async () => {
    const g = __voxel.game, b = g.player.body, surface = g.world.terrain.lodSample(Math.floor(b.x), Math.floor(b.z)).h;
    g.player.teleport(b.x, surface - 70, b.z);
    await T.sim(0.3);
    const deep = {shown: g.farTerrain.stats().shown, fogFar: g.renderer.fog.far};
    g.player.teleport(b.x, surface + 3, b.z);
    await T.sim(0.3);
    const up = {shown: g.farTerrain.stats().shown, fogFar: g.renderer.fog.far};
    if (deep.shown || !up.shown) throw new Error(`underground hiding wrong: deep ${JSON.stringify(deep)}, up ${JSON.stringify(up)}`);
    return {surface, deep, up};
  });
  return r;
}

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const errors = [];
  let failed = false;
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    page.on("console", m => { if (m.type() === "error") { errors.push(m.text().slice(0, 300)); console.log("[console]", m.text().slice(0, 300)); } });
    page.on("pageerror", e => { errors.push(e.message); console.log("[pageerror]", e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")); });
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:47340/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 120000});
    await page.evaluate(HELPERS);
    const shot = async name => { await page.screenshot({path: `${OUT}/${name}.png`}); console.log("shot", `${OUT}/${name}.png`); };
    const result = await run(page, shot);
    console.log(JSON.stringify(result, null, 1));
    if (errors.length) { failed = true; console.log("FAIL: page errors", errors.length); }
    else console.log("lod.cjs: all checks passed");
  } catch (err) {
    failed = true;
    console.log("FAIL:", err.message);
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
