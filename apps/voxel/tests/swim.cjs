// Fast swimming in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/swim.cjs [outDir]
// A pool is dug in a level arena with a one-block-high tunnel of water through a stone wall and a low bank. The player double-taps forward in the
// water: lies flat (eye and body low), swims where they look, through the tunnel, up to the surface and out onto the bank. Screenshots of the swim
// in first person (under water) and third person (the flat pose) go to outDir (default agents/.scratchpad/voxel2/tests/swim).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const PROTOCOL_TIMEOUT_MS = 900000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/swim"));
fs.mkdirSync(OUT, {recursive: true});

/** Page-side helpers. */
const HELPERS = () => {
  const g = () => __voxel.game;
  const SIM_STEP = 0.05;
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    frames: (n = 1) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    async sim(seconds) { for (let left = seconds; left > 1e-9; left -= SIM_STEP) { g().advance(Math.min(left, SIM_STEP)); await T.frames(1); } },
    expect(out, conds, label) { const bad = Object.entries(conds).filter(([, ok]) => !ok).map(([k]) => k); if (bad.length) throw new Error(`${label} check failed: ${bad.join(", ")} ${JSON.stringify(out)}`); },
    async load(spec) {
      g().manualClock = false;
      if (g().settings.camera !== 0) g().setSettings({camera: 0});
      __voxel.startWorld(spec); g().input.scripted = true;
      const w0 = performance.now(), LOAD_MS = 240000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - w0 > LOAD_MS) throw new Error(`world did not load in ${LOAD_MS} ms`); await T.wait(100); }
      g().manualClock = true;
      await T.sim(0.3);
    },
  };
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let failed = 0;
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    page.on("console", m => { if (m.type() === "error" || m.text().startsWith("[swim]")) console.log("[console]", m.text().slice(0, 300)); });
    page.on("pageerror", e => console.log("[pageerror]", e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")));
    page.on("error", e => console.log("[tab crashed]", e.message));
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:49320/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(HELPERS);
    const shot = name => page.screenshot({path: `${OUT}/${name}.png`});
    // 1. the pool and a double tap
    const a = await page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.3});
      const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body, out = {};
      // pool: x -3..3, z -24..3, water from y0 - 6 to y0 - 1 (surface level with the ground at y0), a stone wall at z -10..-12 with a one-block tunnel at x 0, y0 - 4;
      // beyond z -24 a bank of stone level with the water
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      for (let x = x0 - 4; x <= x0 + 4; x++) for (let z = z0 - 28; z <= z0 + 4; z++) {
        for (let y = y0 - 7; y < y0; y++) g.world.setBlock(x, y, z, ID.stone);
        for (let y = y0; y < y0 + 4; y++) g.world.setBlock(x, y, z, 0);
      }
      for (let x = x0 - 3; x <= x0 + 3; x++) for (let z = z0 - 24; z <= z0 + 3; z++) for (let y = y0 - 6; y < y0; y++) {
        const wall = z <= z0 - 10 && z >= z0 - 12, tunnel = x === x0 && y === y0 - 4;
        g.world.setBlock(x, y, z, wall && !tunnel ? ID.stone : ID.water_8);
      }
      window.P = {x0, y0, z0};
      g.player.teleport(x0 + 0.5, y0 - 4 + 0.2, z0 + 0.5); g.player.yaw = 0; g.player.pitch = 0; // in the water at tunnel depth, facing -z (the wall)
      await T.sim(1.5); // the water settles, the columns remesh
      g.player.teleport(x0 + 0.5, y0 - 4 + 0.2, z0 + 0.5); g.player.yaw = 0; g.player.pitch = 0;
      out.treading = {swimming: g.player.swimming, h: b.h};
      g.input.press("forward"); await T.sim(0.05); g.input.releaseAction("forward"); await T.sim(0.05); g.input.press("forward"); await T.sim(0.05);
      out.swimming = g.player.swimming; out.h = b.h;
      await T.sim(0.6);
      out.eye = +g.player.eyeHeight.toFixed(2); out.speed = +Math.hypot(b.vx, b.vy, b.vz).toFixed(2); out.underwater = g.player.underwater;
      return out;
    });
    await shot("1-swimming-first-person");
    // 2. third person: the flat pose of the penguin
    const pose = await page.evaluate(async () => {
      const g = __voxel.game;
      g.setSettings({camera: 1}); await T.sim(0.3);
      const lean = g.selfView?.me?.model?.parts?.lean?.rotation?.x ?? null;
      return {lean: lean === null ? null : +lean.toFixed(2)};
    });
    await shot("2-swimming-third-person");
    // 3. through the tunnel, then up to the surface and out onto the bank at the far end
    const c = await page.evaluate(async () => {
      const g = __voxel.game, b = g.player.body, out = {}, SWIM_EYE = 0.4; // swim.js SWIM.eye
      g.setSettings({camera: 0});
      let minH = Infinity, inTunnel = false;
      const note = (label, t) => console.log(`[swim] ${label} t ${t.toFixed(2)} pos ${[b.x, b.y, b.z].map(v => v.toFixed(2)).join(' ')} h ${b.h} swimming ${g.player.swimming} heap ${Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6)} MB`);
      // aim like a player: the eye on a line through the middle of the hole (the flat body then fills the lower part of the one-block tunnel), level once inside
      const aim = () => { const p = g.player, e = p.eye, tz = Math.min(b.z - 2, P.z0 - 13), ty = P.y0 - 4 + SWIM_EYE + 0.15; p.yaw = 0; p.pitch = b.z > P.z0 - 9 ? Math.atan2(ty - e[1], e[2] - tz) : 0; };
      for (let t = 0; t < 8 && b.z > P.z0 - 14; t += 0.05) { aim(); await T.sim(0.05); minH = Math.min(minH, b.h); if (b.z < P.z0 - 10.5 && b.z > P.z0 - 11.5) inTunnel = true; if (Math.round(t * 20) % 10 === 0) note('tunnel', t); }
      out.throughTunnel = b.z < P.z0 - 13; out.inTunnel = inTunnel; out.flatInTunnel = minH < 1;
      g.player.pitch = 0.6; // up to the surface and on to the far bank
      for (let t = 0; t < 12 && b.y < P.y0 - 0.01; t += 0.05) await T.sim(0.05);
      out.surfaced = b.y > P.y0 - 1.2;
      g.player.pitch = 0;
      for (let t = 0; t < 8 && !(b.onGround && b.y >= P.y0 - 1e-3); t += 0.05) await T.sim(0.05);
      out.onBank = b.onGround && b.y >= P.y0 - 1e-3 && b.z < P.z0 - 24; out.standing = b.h === 1.8; out.end = [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2)];
      g.input.releaseAction("forward"); await T.sim(0.3);
      return out;
    });
    await shot("3-out-on-the-bank");
    const out = {...a, ...pose, ...c};
    console.log("swim", JSON.stringify(out));
    try {
      await page.evaluate(o => T.expect(o, {treading: !o.treading.swimming && o.treading.h === 1.8, doubleTapSwims: o.swimming, flatBody: o.h === 0.6, eyeLow: o.eye < 0.6, moving: o.speed > 3, underwater: o.underwater, flatPose: o.lean !== null && o.lean < -1.2, throughTunnel: o.throughTunnel, flatInTunnel: o.flatInTunnel, surfaced: o.surfaced, onBank: o.onBank, standing: o.standing}, "swim"), out);
    } catch (err) { console.log(err.message); failed++; }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
