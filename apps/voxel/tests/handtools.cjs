// Hand tools in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/handtools.cjs [outDir] [url]
// A flat arena. The player tills grass with a hoe, lights a plank wall 4 blocks ahead (within reach) with flint and steel, reads the clock and the depth meter on the HUD, zooms
// with the spyglass, uses the magic mirror from a spot away from the spawn, and finds the renamed bucket in the item list by its old name.
// Screenshots go to outDir (default agents/.scratchpad/itemgaps/out/handtools).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const PROTOCOL_TIMEOUT_MS = 900000;
/** The machine runs at a load of hundreds with many agents, so a dev-server page and its dialogs take minutes to come up. */
const PAGE_WAIT_MS = 600000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/itemgaps/out/handtools"));
const BASE_URL = process.argv[3] ?? process.env.VOXEL_URL; // the dev server; no default so a remote run can see the port on the command line
if (!BASE_URL) throw new Error("pass the dev server URL as the second argument or in VOXEL_URL");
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
    /** Selects the hotbar slot holding an item key (adds it when missing) and runs interact.update so the aimed block is current. */
    hold(key) {
      const {ITEM} = __voxel.modules.items, inv = g().inventory;
      if (!inv.count(key)) inv.add(ITEM[key], 1);
      inv.selected = inv.slots.findIndex(s => s && s.id === ITEM[key]);
      g().interact.update(0.001);
      return __voxel.modules.items.items[ITEM[key]];
    },
  };
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let failed = 0;
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    page.on("console", m => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 300)); });
    page.on("pageerror", e => console.log("[pageerror]", e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")));
    page.on("error", e => console.log("[tab crashed]", e.message));
    await page.goto(`${BASE_URL}?theme=dark&backdrop=off`, {waitUntil: "load", timeout: PAGE_WAIT_MS});
    await page.waitForFunction("window.__voxel", {timeout: PAGE_WAIT_MS});
    await page.evaluate(HELPERS);
    const shot = name => page.screenshot({path: `${OUT}/${name}.png`});
    // 1. the arena: a stone floor with a grass patch two blocks ahead and a wall of planks eight blocks ahead
    await page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.3});
      const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body;
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      for (let x = x0 - 10; x <= x0 + 10; x++) for (let z = z0 - 14; z <= z0 + 14; z++) {
        for (let y = y0 - 3; y < y0; y++) g.world.setBlock(x, y, z, y === y0 - 1 && z <= z0 - 1 && z >= z0 - 3 ? ID.grass : ID.stone);
        for (let y = y0; y < y0 + 8; y++) g.world.setBlock(x, y, z, 0);
      }
      for (let x = x0 - 3; x <= x0 + 3; x++) for (let y = y0; y < y0 + 3; y++) g.world.setBlock(x, y, z0 - 4, ID.oak_planks);
      window.P = {x0, y0, z0};
      g.player.teleport(x0 + 0.5, y0, z0 + 0.5); g.player.yaw = 0; g.player.pitch = -0.6; // negative pitch looks down
      g.mobs.clear();
      await T.sim(1.5);
      g.player.teleport(x0 + 0.5, y0, z0 + 0.5); g.player.yaw = 0; g.player.pitch = -0.6; // negative pitch looks down
    });
    await shot("1-arena");
    // 2. the hoe on grass
    const till = await page.evaluate(async () => {
      const g = __voxel.game, {ID} = __voxel.modules.blocks, {x0, y0, z0} = P, out = {};
      const hoe = T.hold("iron_hoe"); g.interact.update(0.05);
      out.aimedAtGrass = g.interact.target?.id === ID.grass;
      const t = g.interact.target, wear0 = g.inventory.held?.dur;
      g.interact.use(hoe); await T.sim(0.4);
      out.tilled = g.world.getBlock(t.x, t.y, t.z) === ID.tilled;
      out.worn = wear0 - g.inventory.held.dur;
      return out;
    });
    await shot("2-tilled");
    // 3. flint and steel on the plank wall
    const fire = await page.evaluate(async () => {
      const g = __voxel.game, out = {};
      g.player.pitch = 0.05;
      const steel = T.hold("flint_steel"); g.interact.update(0.05);
      out.aimedAtWall = g.interact.target?.id === __voxel.modules.blocks.ID.oak_planks;
      g.interact.use(steel); await T.sim(1.2);
      out.fires = g.weather.fires.count;
      return out;
    });
    await shot("3-fire");
    // 4. clock and depth meter on the HUD
    const readouts = await page.evaluate(async () => {
      const g = __voxel.game, out = {};
      T.hold("clock"); await T.sim(0.5); await T.wait(300);
      out.clock = document.querySelector('[aria-label="Readout"]')?.textContent ?? null;
      return out;
    });
    await shot("4-clock");
    readouts.depth = await page.evaluate(async () => {
      T.hold("depth_meter"); await T.sim(0.5); await T.wait(300);
      return document.querySelector('[aria-label="Readout"]')?.textContent ?? null;
    });
    await shot("5-depth-meter");
    // 5. spyglass: hold the use button, the view closes in
    const spy = await page.evaluate(async () => {
      const g = __voxel.game, out = {};
      g.player.pitch = 0.02;
      T.hold("spyglass"); await T.sim(0.2);
      out.before = +g.interact.zoom.toFixed(2);
      g.input.press("use"); await T.sim(0.6);
      out.during = +g.interact.zoom.toFixed(2);
      return out;
    });
    await shot("6-spyglass");
    spy.after = await page.evaluate(async () => { __voxel.game.input.releaseAction("use"); await T.sim(0.6); return +__voxel.game.interact.zoom.toFixed(2); });
    // 6. magic mirror: walk 12 blocks off, use it, stand still, arrive at the spawn
    const mirror = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, out = {};
      const mirror = T.hold("magic_mirror");
      g.player.spawn = [x0 - 8.5, y0, z0 + 8.5];
      g.player.teleport(x0 + 6.5, y0, z0 - 2.5);
      await T.sim(0.5);
      g.interact.use(mirror);
      await T.sim(0.8);
      out.midGlow = !!g.gaps.handtools.recall;
      await T.sim(1.2);
      const b = g.player.body;
      out.arrived = Math.hypot(b.x - (x0 - 8.5), b.z - (z0 + 8.5)) < 2;
      out.glowOver = !g.gaps.handtools.recall;
      return out;
    });
    await shot("7-mirror-arrived");
    // 7. the item list finds the bucket by its old name and shows the new one
    await page.evaluate(() => { __voxel.game.input.scripted = false; });
    await page.keyboard.press("KeyI");
    await page.waitForSelector("dialog.items-panel[open] .item-grid .slot", {timeout: PAGE_WAIT_MS});
    await page.type("dialog.items-panel input", "pail");
    await page.waitForFunction(() => document.querySelectorAll("dialog.items-panel .item-grid .slot").length < 12, {timeout: PAGE_WAIT_MS});
    const labels = await page.evaluate(() => [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].map(s => s.getAttribute("aria-label")));
    await shot("8-item-list-pail");
    const out = {till, fire, readouts, spy, mirror, labels};
    console.log("handtools", JSON.stringify(out));
    try {
      await page.evaluate(o => T.expect(o, {
        hoe: o.till.aimedAtGrass && o.till.tilled && o.till.worn === 1, fire: o.fire.aimedAtWall && o.fire.fires > 0,
        clock: /\d\d:\d\d/.test(o.readouts.clock ?? ""), depth: /surface|below|above/.test(o.readouts.depth ?? ""),
        zoom: o.spy.before === 1 && o.spy.during < 0.3 && o.spy.after === 1,
        mirror: o.mirror.midGlow && o.mirror.arrived && o.mirror.glowOver,
        oldName: o.labels.includes("Item: Bucket"),
      }, "handtools"), out);
    } catch (err) { console.log(err.message); failed++; }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
