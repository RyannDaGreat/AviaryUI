// Reactive effects in the real game (software WebGL): petals and leaves blown by a runner, wading ripples, a helicopter over water, and the CPU cost per frame.
// Run: RUN_TIMEOUT=300 bash browser_slot.sh node reactive.cjs <build dir> <port> <out dir>
// The game is stepped by hand (`advance`), so game time does not depend on the slow software renderer.
const puppeteer = require("puppeteer");
const http = require("http");
const path = require("path");
const fs = require("fs");
const [BUILD, PORT, OUT] = process.argv.slice(2);
const MIME = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".woff2": "font/woff2", ".svg": "image/svg+xml"};
const server = http.createServer((req, res) => {
  const file = path.join(BUILD, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); res.end(); return; } res.writeHead(200, {"Content-Type": MIME[path.extname(file)] ?? "application/octet-stream"}); res.end(data); });
});
fs.mkdirSync(OUT, {recursive: true});
const STEP = 1 / 30, X0 = 4000, Z0 = 4000, Y0 = 70;
(async () => {
  await new Promise(r => server.listen(Number(PORT), "127.0.0.1", r));
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 600000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let failed = 0;
  const check = (label, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", label, detail); if (!ok) failed++; };
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 960, height: 540});
    page.on("pageerror", e => { failed++; console.log("pageerror", e.message.slice(0, 400)); });
    page.on("console", m => { if (m.type() === "error") console.log("console error", m.text().slice(0, 300)); });
    await page.goto(`http://127.0.0.1:${PORT}/index.html?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 120000});

    await page.evaluate(async (X0, Y0, Z0) => {
      window.T = {
        wait: ms => new Promise(r => setTimeout(r, ms)),
        run(seconds, step = 1 / 30) { const g = __voxel.game; for (let t = 0; t < seconds - 1e-9; t += step) g.advance(step); },
        paint: () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))),
        /** Leaves with react at random spots in a box in front of the player. */
        leaves(n, cx, cy, cz, spread) {
          const fx = __voxel.game.fx;
          for (let k = 0; k < n; k++) fx.sprites.add({p: [cx + (Math.random() - 0.5) * spread, cy + Math.random() * 1.5, cz + (Math.random() - 0.5) * spread], v: [0, 0, 0], rgb: k % 2 ? [0.9, 0.55, 0.7] : [0.95, 0.8, 0.85], alpha: 1, size: 0.1, life: 40, grav: 0.05, drag: 2.2, sway: 0.2, wind: 0, react: 1});
        },
      };
      __voxel.startWorld({name: "react", seed: "penguin", mode: "creative", time: 0.4, player: {x: X0, y: Y0, z: Z0, yaw: 0, pitch: 0}});
      while (!__voxel.game?.world || __voxel.game.loading || !__voxel.game.hud) await T.wait(200);
      const g = __voxel.game; g.input.scripted = true; g.manualClock = true; g.fx.reactive.auto = false;
      const ID = __voxel.ID, w = g.world;
      for (let x = X0 - 20; x <= X0 + 20; x++) for (let z = Z0 - 30; z <= Z0 + 10; z++) {
        for (let y = Y0 - 8; y < Y0; y++) w.setBlock(x, y, z, ID.stone);
        w.setBlock(x, Y0 - 1, z, ID.grass);
        for (let y = Y0; y < Y0 + 30; y++) w.setBlock(x, y, z, 0);
      }
      for (let x = X0 - 8; x <= X0 + 8; x++) for (let z = Z0 - 28; z <= Z0 - 8; z++) for (let y = Y0 - 6; y < Y0; y++) w.setBlock(x, y, z, ID.water_8);
      for (let x = X0 - 3; x <= X0 + 3; x++) for (let z = Z0 - 6; z <= Z0 + 6; z++) if ((x + z) % 2 === 0) w.setBlock(x, Y0, z, ID.petals_pink);
      g.player.teleport(X0 + 0.5, Y0, Z0 + 8.5); g.player.yaw = 0; g.player.pitch = -0.15;
      T.run(0.5);
    }, X0, Y0, Z0);
    await new Promise(r => setTimeout(r, 8000)); // the edited columns are meshed on workers, in real time
    const shot = async name => { await page.evaluate(() => T.paint()); await page.screenshot({path: path.join(OUT, name)}); console.log("shot", name); };
    const num = (label, expr) => page.evaluate(expr);

    // ---- A: running through petals ----
    await page.evaluate((X0, Y0, Z0) => { const g = __voxel.game; g.player.teleport(X0 + 0.5, Y0, Z0 + 8.5); g.player.yaw = 0; g.player.pitch = -0.15; T.leaves(500, X0 + 0.5, Y0 + 0.2, Z0 + 2, 6); T.run(1); }, X0, Y0, Z0);
    await shot("A0_petals_at_rest.png");
    const before = await page.evaluate(() => { const s = __voxel.game.fx.sprites; let sum = 0; for (let i = 0; i < s.n; i++) sum += Math.hypot(s.vel[i * 3], s.vel[i * 3 + 1], s.vel[i * 3 + 2]); return {n: s.n, meanSpeed: sum / s.n}; });
    await page.evaluate(() => { const g = __voxel.game; g.input.press("sprint"); g.input.press("forward"); T.run(1.0); });
    const during = await page.evaluate(() => { const s = __voxel.game.fx.sprites; let sum = 0; for (let i = 0; i < s.n; i++) sum += Math.hypot(s.vel[i * 3], s.vel[i * 3 + 1], s.vel[i * 3 + 2]); return {n: s.n, meanSpeed: sum / s.n, z: __voxel.game.player.body.z}; });
    await shot("A1_runner_in_petals.png");
    await page.evaluate(() => { const g = __voxel.game; g.input.releaseAction("sprint"); g.input.releaseAction("forward"); T.run(3); });
    const after = await page.evaluate(() => { const s = __voxel.game.fx.sprites; let sum = 0; for (let i = 0; i < s.n; i++) sum += Math.hypot(s.vel[i * 3], s.vel[i * 3 + 1], s.vel[i * 3 + 2]); return {n: s.n, meanSpeed: sum / s.n}; });
    console.log("petal speeds", JSON.stringify({before, during, after}));
    check("a runner blows petals about", during.meanSpeed > before.meanSpeed * 3 + 0.05, `${before.meanSpeed.toFixed(3)} -> ${during.meanSpeed.toFixed(3)}`);
    check("petals settle again after", after.meanSpeed < during.meanSpeed * 0.5, `${after.meanSpeed.toFixed(3)}`);
    await shot("A2_petals_settled.png");

    // ---- B: wading ripples and a shot into the pool ----
    await page.evaluate((X0, Y0, Z0) => { const g = __voxel.game; g.player.teleport(X0 + 0.5, Y0, Z0 - 5.5); g.player.yaw = 0; g.player.pitch = -0.55; g.input.press("forward"); T.run(1.2); }, X0, Y0, Z0);
    await page.evaluate((X0, Y0, Z0) => { const g = __voxel.game; g.projectiles.fire({pos: [X0 + 3.5, Y0 + 4, Z0 - 14.5], vel: [-4, -8, 3], gravity: 9, damage: 0, owner: "player", look: "pebble"}); T.run(0.3); }, X0, Y0, Z0);
    const rings = await page.evaluate(() => { const s = __voxel.game.fx.ripples.slots; let n = 0; for (let i = 6; i < 12; i++) if (s[i * 2 + 1].x > 0) n++; return n; });
    check("wading and a shot start rings", rings >= 2, `${rings} ring slots busy`);
    await page.evaluate((X0, Y0, Z0) => { const g = __voxel.game; g.input.releaseAction("forward"); g.player.flying = true; g.player.teleport(X0 + 0.5, Y0 + 4, Z0 - 8.5); g.player.yaw = 0; g.player.pitch = -1.2; }, X0, Y0, Z0);
    await shot("B0_wading_rings.png");
    await page.evaluate(() => __voxel.game.input.releaseAction("forward"));

    // ---- C: helicopter over water ----
    const heli = await page.evaluate((X0, Y0, Z0) => {
      const g = __voxel.game; g.player.teleport(X0 + 8.5, Y0 + 5, Z0 - 6.5); g.player.flying = true; g.player.yaw = 0.63; g.player.pitch = -0.3;
      const asm = g.fleet.spawnFlyer({type: "helicopter", team: "player", name: "heli", x: X0 + 0.5, y: Y0 + 5, z: Z0 - 17.5, yaw: 0, speed: 0, brain: null});
      window.heli = asm; asm.controller.throttle = 1;
      T.leaves(300, X0 + 0.5, Y0 + 0.2, Z0 - 6, 10);
      for (let t = 0; t < 2.5; t += 1 / 30) { asm.setPose([X0 + 0.5, Y0 + 5, Z0 - 17.5]); g.advance(1 / 30); }
      return {washRadius: asm.washRadius, kind: asm.kind};
    }, X0, Y0, Z0);
    console.log("heli", JSON.stringify(heli));
    check("the helicopter has a rotor wash radius", heli.washRadius === 6);
    const wrings = await page.evaluate(() => { const s = __voxel.game.fx.ripples.slots; let n = 0; for (let i = 6; i < 12; i++) if (s[i * 2 + 1].x > 0) n++; return n; });
    check("the helicopter stirs the water", wrings >= 1, `${wrings}`);
    await shot("C0_helicopter_over_water.png");

    // ---- D: CPU cost of one fx.update, reactive on and off, same scene ----
    const cost = await page.evaluate((X0, Y0, Z0) => {
      const g = __voxel.game, fx = g.fx, out = {};
      g.input.releaseAction("forward"); g.player.flying = false; g.player.teleport(X0 + 0.5, Y0, Z0 + 8.5);
      const measure = (label, n) => { fx.sprites.clear(); T.leaves(600, X0 + 0.5, Y0 + 0.2, Z0 + 2, 6); g.input.press("sprint"); g.input.press("forward"); for (let i = 0; i < 30; i++) g.advance(1 / 60);
        const t0 = performance.now(); for (let i = 0; i < n; i++) fx.update(1 / 60); out[label] = (performance.now() - t0) / n; g.input.releaseAction("sprint"); g.input.releaseAction("forward"); g.player.teleport(X0 + 0.5, Y0, Z0 + 8.5); };
      g.setSettings({fxReactive: true}); measure("on_ms", 400);
      g.setSettings({fxReactive: false}); measure("off_ms", 400);
      g.setSettings({fxReactive: true});
      const t0 = performance.now(); for (let i = 0; i < 400; i++) fx.reactive.update(1 / 60); out.reactiveOnly_ms = (performance.now() - t0) / 400;
      out.bodies = fx.reactive.disturb.n; out.sprites = fx.sprites.n; out.mobs = g.mobs.list.length; out.assemblies = g.assemblies.list.length;
      return out;
    }, X0, Y0, Z0);
    console.log("cost per frame (ms of CPU, fx.update): " + JSON.stringify(cost));
  } finally { await browser.close(); server.close(); }
  console.log("failed:", failed);
  if (failed) process.exit(1);
})().catch(e => { console.log("SCRIPT ERROR", e.message); process.exit(1); });
