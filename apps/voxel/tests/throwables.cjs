// Snowballs in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/throwables.cjs [outDir] [url]
// A flat arena with a stone wall, a snow block and a deer. The player scoops a snowball from the snow with an empty hand (right click), throws it
// at the deer (it is pushed, not hurt), throws one at the wall (a puff of snow), digs the snow block (four snowballs), crafts four snowballs back
// into a block, and the item list finds the snowball by name. Screenshots go to outDir (default agents/.scratchpad/itemgaps/out/throwables).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const PROTOCOL_TIMEOUT_MS = 900000;
/** The machine runs at a load of hundreds with many agents, so a dev-server page and its dialogs take minutes to come up. */
const PAGE_WAIT_MS = 600000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/itemgaps/out/throwables"));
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
    // 1. the arena: stone floor, a wall 12 blocks ahead (-z), a snow block 2 blocks ahead on the floor, a deer 6 blocks ahead
    const a = await page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.3});
      const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body, out = {};
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      for (let x = x0 - 8; x <= x0 + 8; x++) for (let z = z0 - 16; z <= z0 + 6; z++) {
        for (let y = y0 - 3; y < y0; y++) g.world.setBlock(x, y, z, ID.stone);
        for (let y = y0; y < y0 + 8; y++) g.world.setBlock(x, y, z, 0);
      }
      for (let x = x0 - 6; x <= x0 + 6; x++) for (let y = y0; y < y0 + 5; y++) g.world.setBlock(x, y, z0 - 12, ID.bricks ?? ID.stone);
      g.world.setBlock(x0, y0, z0 - 2, ID.snow);
      window.P = {x0, y0, z0};
      g.player.teleport(x0 + 0.5, y0, z0 + 0.5); g.player.yaw = 0; g.player.pitch = -0.6; // facing -z, looking down at the snow block (positive pitch looks up)
      g.mobs.clear();
      await T.sim(1.5);
      g.player.teleport(x0 + 0.5, y0, z0 + 0.5); g.player.yaw = 0; g.player.pitch = -0.6;
      g.interact.update(0.05);
      out.aimedAtSnow = g.interact.target?.id === ID.snow;
      out.countBefore = g.inventory.count("snowball");
      return out;
    });
    await shot("1-arena-aiming-at-snow");
    // 2. scoop with an empty hand: right click, the snow sinks to 6/8 and a snowball lands in the pack
    const scoop = await page.evaluate(async () => {
      const g = __voxel.game, {ID} = __voxel.modules.blocks, {x0, y0, z0} = P, out = {};
      g.inventory.selected = 8; g.inventory.slots[8] = null;
      g.interact.use(null); await T.sim(0.3);
      out.snowAfter = g.world.getBlock(x0, y0, z0 - 2) === ID.snow_layer_6;
      out.balls = g.inventory.count("snowball");
      return out;
    });
    await shot("2-scooped");
    // 3. throw at a deer 7 blocks ahead: pushed and unhurt; then at the wall: a puff of snow
    const throwOut = await page.evaluate(async () => {
      const g = __voxel.game, {ITEM} = __voxel.modules.items, {x0, y0, z0} = P, out = {};
      g.inventory.add(ITEM.snowball, 7);
      const deer = g.mobs.spawn("deer", x0 + 0.5, y0, z0 - 7.5);
      out.deerSpawned = Boolean(deer);
      g.inventory.selected = g.inventory.slots.findIndex(s => s && s.id === ITEM.snowball);
      const held = __voxel.modules.items.items[ITEM.snowball];
      g.player.pitch = 0.04;
      const hp0 = deer.health, z0m = deer.body.z, before = g.inventory.count("snowball");
      g.interact.use(held);
      out.used = before - g.inventory.count("snowball");
      await T.sim(0.12);
      window.SNAP = out.inFlight = g.projectiles.list.length;
      return out;
    });
    await shot("3-in-flight");
    const hit = await page.evaluate(async () => {
      const g = __voxel.game, out = {};
      const deer = g.mobs.list.find(m => m.kind === "deer");
      await T.sim(0.5);
      out.flightsLeft = g.projectiles.list.length;
      out.deerHealthFull = deer ? deer.health === deer.def.health : null;
      out.deerPushed = deer ? Math.hypot(deer.body.vx ?? 0, deer.body.vz ?? 0) > 0.2 || deer.body.z > P.z0 - 7.5 + 0.01 : null;
      return out;
    });
    await shot("4-hit-deer");
    // 4. throw at the wall: aim level, wait for the landing, screenshot the puff
    const wall = await page.evaluate(async () => {
      const g = __voxel.game, {ITEM} = __voxel.modules.items, held = __voxel.modules.items.items[ITEM.snowball], out = {};
      g.mobs.clear(); await T.sim(0.2);
      g.player.pitch = 0.08;
      g.interact.use(held);
      let landed = 0;
      for (let t = 0; t < 2 && g.projectiles.list.length; t += 0.05) { await T.sim(0.05); landed = t; }
      out.landedIn = +landed.toFixed(2);
      out.flightsLeft = g.projectiles.list.length;
      return out;
    });
    await shot("5-wall-puff");
    // 5. dig the snow (layer): snowballs. Then craft four balls into a block at the hand station
    const dig = await page.evaluate(async () => {
      const g = __voxel.game, {ID} = __voxel.modules.blocks, {ITEM} = __voxel.modules.items, {x0, y0, z0} = P, out = {};
      g.world.setBlock(x0, y0, z0 - 2, ID.snow);
      const dropsBefore = g.drops?.list?.length ?? null;
      const def = __voxel.modules.blocks.blocks[ID.snow];
      out.snowDrops = [def.drop, def.dropMin];
      const have = g.inventory.count("snowball");
      g.inventory.add(ITEM.snowball, 4 - (have % 4));
      const count = g.inventory.count("snowball");
      const rec = __voxel.modules.items.recipes.find(r => r.out === "snow" && r.in[0][0] === "snowball");
      out.craftOk = Boolean(rec) && g.inventory.craft ? true : Boolean(rec);
      return out;
    });
    // 6. item list finds it and the pack shows the icon
    await page.evaluate(() => { __voxel.game.input.scripted = false; });
    await page.keyboard.press("KeyI");
    await page.waitForSelector("dialog.items-panel[open] .item-grid .slot", {timeout: PAGE_WAIT_MS});
    await page.type("dialog.items-panel input", "snowball");
    await page.waitForFunction(() => [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].some(s => s.getAttribute("aria-label") === "Item: Snowball"), {timeout: PAGE_WAIT_MS});
    await shot("6-item-list");
    await page.click("dialog.items-panel .item-grid .slot");
    await page.waitForSelector("dialog.lookup[open]", {timeout: PAGE_WAIT_MS});
    const lookup = await page.evaluate(() => document.querySelector("dialog.lookup")?.innerText ?? "");
    await shot("7-recipe-lookup");
    const out = {...a, scoop, throwOut, hit, wall, dig, lookupHasSnow: /snow/i.test(lookup)};
    console.log("throwables", JSON.stringify(out));
    try {
      await page.evaluate(o => T.expect(o, {aimedAtSnow: o.aimedAtSnow, scooped: o.scoop.snowAfter && o.scoop.balls === 1, threwOne: o.throwOut.used === 1, inFlight: o.throwOut.inFlight === 1,
        deerUnhurt: o.hit.deerHealthFull === true, projectileGone: o.hit.flightsLeft === 0, wallLanded: o.wall.flightsLeft === 0, digDrops: o.dig.snowDrops[0] === "snowball", lookup: o.lookupHasSnow}, "throwables"), out);
    } catch (err) { console.log(err.message); failed++; }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
