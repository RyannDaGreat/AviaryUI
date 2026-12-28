// Fishing in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/fishing.cjs [outDir] [url]
// A stone arena with a pond ahead. The player holds the rod (a screenshot of the held model), casts at the water (the bobber in flight, then floating),
// waits for the bite (a dipped bobber and the HUD pill), reels in a fish, casts again with bait on the hook, cooks and eats a fish, finds the rod in the
// item list and the worm by its other name, and digs dirt for a worm. It also measures the cost of the frame with a line out.
// Screenshots go to outDir (default agents/.scratchpad/itemgaps/out/fishing).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const PROTOCOL_TIMEOUT_MS = 900000;
/** The machine runs at a load of hundreds with many agents, so a dev-server page and its dialogs take minutes to come up. */
const PAGE_WAIT_MS = 600000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/itemgaps/out/fishing"));
fs.mkdirSync(OUT, {recursive: true});
const BASE_URL = process.argv[3] ?? process.env.VOXEL_URL; // the dev server; no default so a remote run can see the port on the command line
if (!BASE_URL) throw new Error("pass the dev server URL as the second argument or in VOXEL_URL");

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
    /** Looks along pitches until a cast would land on water (the farthest water with `far`, else the nearest); returns whether one did. */
    aimAtWater(far = false) {
      const STEP = 0.05, LIMIT = 0.9;
      for (let k = 0; k <= 2 * LIMIT / STEP; k++) { g().player.pitch = far ? LIMIT - k * STEP : -LIMIT + k * STEP; if (g().gaps.fishing.aim()) return true; }
      return false;
    },
    /** Mean milliseconds a frame takes over n frames (the page's own frames, simulation included). */
    async frameMs(n) { const t0 = performance.now(); for (let i = 0; i < n; i++) { g().advance(SIM_STEP); await T.frames(1); } return (performance.now() - t0) / n; },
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
    // 1. the arena: a stone floor, a pond 13 blocks wide and 12 long starting 3 blocks ahead, three deep, a dirt patch beside the player
    await page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.3});
      const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body;
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      for (let x = x0 - 12; x <= x0 + 12; x++) for (let z = z0 - 16; z <= z0 + 8; z++) {
        for (let y = y0 - 5; y < y0; y++) g.world.setBlock(x, y, z, ID.stone);
        for (let y = y0; y < y0 + 12; y++) g.world.setBlock(x, y, z, 0);
      }
      for (let x = x0 - 6; x <= x0 + 6; x++) for (let z = z0 - 14; z <= z0 - 3; z++) for (let y = y0 - 3; y < y0; y++) g.world.setBlock(x, y, z, ID.water_8);
      for (let x = x0 + 2; x <= x0 + 4; x++) for (let z = z0 + 2; z <= z0 + 4; z++) g.world.setBlock(x, y0 - 1, z, ID.dirt);
      window.P = {x0, y0, z0};
      g.player.teleport(x0 + 0.5, y0, z0 + 0.5); g.player.yaw = 0;
      g.mobs.clear();
      await T.sim(1.5);
      g.player.teleport(x0 + 0.5, y0, z0 + 0.5); g.player.yaw = 0;
    });
    // 2. the rod in the hand, no line yet
    const held = await page.evaluate(async () => {
      const rod = T.hold("fishing_rod"), g = __voxel.game;
      g.player.pitch = 0.1; await T.sim(0.6);
      return {rod: rod.name, category: __voxel.modules.hand.categoryOf(rod), aimsAtWater: T.aimAtWater()};
    });
    await shot("1-rod-held");
    // 3. cast: shortly after the click (the bobber in the air), then landed
    const cast = await page.evaluate(async () => {
      const g = __voxel.game, rod = T.hold("fishing_rod"), out = {};
      T.aimAtWater();
      out.pitch = +g.player.pitch.toFixed(2);
      g.interact.use(rod);
      await T.sim(0.2);
      out.flying = g.gaps.fishing.out && g.gaps.fishing.line.flight < 1;
      return out;
    });
    await shot("2-cast-flying");
    cast.landed = await page.evaluate(async () => {
      const g = __voxel.game, f = g.gaps.fishing;
      await T.sim(0.6);
      return {out: f.out, flight: f.line.flight, phase: f.line.state.phase, at: [f.line.x, f.line.surface, f.line.z].map(v => +v.toFixed(2)), readout: document.querySelector('[aria-label="Readout"]')?.textContent ?? null};
    });
    await shot("3-bobber-floating");
    // 4. the bite: the wait is cut short for the test; the bobber dips, the pill says so
    const bite = await page.evaluate(async () => {
      const g = __voxel.game, f = g.gaps.fishing, out = {};
      f.line.state.left = 0.2;
      await T.sim(0.5);
      out.phase = f.line.state.phase;
      await T.wait(300);
      out.readout = document.querySelector('[aria-label="Readout"]')?.textContent ?? null;
      return out;
    });
    await shot("4-bite");
    // 5. reel in: something comes up, the rod wears
    const reel = await page.evaluate(async () => {
      const g = __voxel.game, rod = T.hold("fishing_rod"), {ITEM} = __voxel.modules.items, inv = g.inventory, out = {};
      const catchKeys = ["raw_fish", "raw_salmon", "stick", "pebble", "hide", "bone", "string", "gnome_coin", "glow_dust", "lens", "iron_ingot", "sunstone"];
      const have = () => catchKeys.reduce((n, k) => n + inv.count(k), 0), wear0 = inv.held.dur, before = have();
      g.interact.use(rod);
      await T.sim(0.2);
      out.gained = have() - before;
      out.worn = wear0 - inv.held.dur;
      out.out = g.gaps.fishing.out;
      out.toast = g.toast?.text ?? null;
      return out;
    });
    await shot("5-caught");
    // 6. cast with bait on the hook: one bait is used, the wait is short
    const bait = await page.evaluate(async () => {
      const g = __voxel.game, {ITEM} = __voxel.modules.items, inv = g.inventory, out = {};
      inv.add(ITEM.bait, 3);
      const rod = T.hold("fishing_rod");
      T.aimAtWater(true);
      g.interact.use(rod);
      await T.sim(0.7);
      const f = g.gaps.fishing;
      out.baitLeft = inv.count("bait");
      out.distance = +Math.hypot(f.line.x - g.player.eye[0], f.line.z - g.player.eye[2]).toFixed(1);
      out.baited = f.line.state.baited;
      out.waitLeft = +f.line.state.left.toFixed(1);
      return out;
    });
    await shot("6-bait-cast");
    // 7. the frame with a line out against the frame without: the cost of the group
    const cost = await page.evaluate(async () => {
      const g = __voxel.game, f = g.gaps.fishing, out = {};
      await T.frameMs(10);
      out.withLine = +(await T.frameMs(60)).toFixed(1);
      out.updateMicros = (() => { const t0 = performance.now(); for (let i = 0; i < 2000; i++) f.update(0.0001); return +((performance.now() - t0) / 2000 * 1000).toFixed(1); })();
      f.remove();
      await T.frameMs(10);
      out.noLine = +(await T.frameMs(60)).toFixed(1);
      out.updateNoLineMicros = (() => { const t0 = performance.now(); for (let i = 0; i < 20000; i++) f.update(0.0001); return +((performance.now() - t0) / 20000 * 1000).toFixed(2); })();
      return out;
    });
    // 8. cooking and eating: the recipes work at a furnace, and the cooked fish feeds
    const food = await page.evaluate(async () => {
      const g = __voxel.game, {ITEM, recipes} = __voxel.modules.items, inv = g.inventory, out = {};
      inv.add(ITEM.raw_fish, 1); inv.add(ITEM.raw_salmon, 1);
      for (const [raw, cooked] of [["raw_fish", "cooked_fish"], ["raw_salmon", "cooked_salmon"]]) {
        const r = recipes.find(x => x.out === cooked);
        out[`${cooked}NoStation`] = inv.canCraft(r, new Set());
        out[`${cooked}AtKiln`] = inv.canCraft(r, new Set(["kiln"]));
        inv.craft(r);
        out[`${cooked}Made`] = inv.count(cooked);
      }
      g.player.hunger = 4;
      T.hold("cooked_salmon");
      g.player.pitch = 0.1;
      await T.sim(0.8);
      return out;
    });
    await shot("7-cooked-held");
    food.hunger = await page.evaluate(async () => {
      const g = __voxel.game;
      g.interact.use(T.hold("cooked_salmon"));
      await T.sim(1.2);
      return g.player.hunger;
    });
    // 9. digging dirt turns up a worm now and then: with the dice rolled low, breaking dirt drops one
    const worm = await page.evaluate(async () => {
      const g = __voxel.game, {ID} = __voxel.modules.blocks, {x0, y0, z0} = P, dropped = [], orig = g.drop.bind(g), rand = Math.random;
      g.drop = (key, n, ...rest) => { dropped.push(key); return orig(key, n, ...rest); };
      Math.random = () => 0;
      T.hold("iron_spade");
      const at = [x0 + 3, y0 - 1, z0 + 3], id = g.world.getBlock(...at); // the dirt patch the arena has
      g.interact.breakAt(...at, true);
      Math.random = rand; g.drop = orig;
      return {broke: __voxel.modules.blocks.blocks[id].key, dropped};
    });
    // 10. the item list: the rod by its name, the worm by another name
    await page.evaluate(() => { __voxel.game.input.scripted = false; __voxel.game.player.teleport(P.x0 + 0.5, P.y0, P.z0 + 0.5); });
    await page.keyboard.press("KeyI");
    await page.waitForSelector("dialog.items-panel[open] .item-grid .slot", {timeout: PAGE_WAIT_MS});
    const labelsFor = async text => {
      await page.evaluate(() => { const i = document.querySelector("dialog.items-panel input"); i.value = ""; i.dispatchEvent(new Event("input", {bubbles: true})); });
      await page.type("dialog.items-panel input", text);
      await page.waitForFunction(() => document.querySelectorAll("dialog.items-panel .item-grid .slot").length < 12, {timeout: PAGE_WAIT_MS});
      return page.evaluate(() => [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].map(s => s.getAttribute("aria-label")));
    };
    const labels = {fish: await labelsFor("fish")};
    await shot("8-item-list-fish");
    labels.worm = await labelsFor("worm");
    const out = {held, cast, bite, reel, bait, cost, food, worm, labels};
    console.log("fishing", JSON.stringify(out));
    try {
      await page.evaluate(o => T.expect(o, {
        rodPose: o.held.category === "wand" && o.held.aimsAtWater,
        castFlies: o.cast.flying, landed: o.cast.landed.out && o.cast.landed.flight === 1 && o.cast.landed.phase === "wait" && /Line out/.test(o.cast.landed.readout ?? ""),
        bite: o.bite.phase === "bite" && /A bite/.test(o.bite.readout ?? ""),
        reel: o.reel.gained >= 1 && o.reel.worn === 1 && !o.reel.out,
        bait: o.bait.baitLeft === 2 && o.bait.baited && o.bait.waitLeft <= 8 && o.bait.distance >= 9,
        cooking: o.food.cooked_fishAtKiln && o.food.cooked_salmonAtKiln && !o.food.cooked_fishNoStation && o.food.cooked_fishMade === 1 && o.food.cooked_salmonMade === 1,
        eating: o.food.hunger >= 11,
        worm: o.worm.broke === "dirt" && o.worm.dropped.includes("bait"),
        itemList: o.labels.fish.includes("Item: Fishing Rod") && o.labels.fish.includes("Item: Fish") && o.labels.worm.includes("Item: Bait"),
      }, "fishing"), out);
    } catch (err) { console.log(err.message); failed++; }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
