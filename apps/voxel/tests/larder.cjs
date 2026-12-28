// The larder in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/larder.cjs [outDir] [url]   (url, or VOXEL_URL)
// A flat arena with three plots of tilled soil. Real right clicks plant wheat seeds, carrots and potatoes, water a plot, fertilize a sprout and place a
// cake that is eaten slice by slice; the Gilded Apple heals; breaking ripe wheat gives seeds and ripe carrots give carrots; the soil is simulated
// forward to compare a wet plot with a dry one; the item list finds the new items (also by the genre names) and a creative click gives a stack.
// Screenshots go to outDir (default agents/.scratchpad/itemgaps/out/larder).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const PROTOCOL_TIMEOUT_MS = 900000;
/** The machine runs at a load of hundreds with many agents, so a dev-server page and its dialogs take minutes to come up. */
const PAGE_WAIT_MS = 600000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/itemgaps/out/larder"));
const BASE_URL = process.argv[3] ?? process.env.VOXEL_URL; // the dev server; no default so a remote run can see the port on the command line
if (!BASE_URL) throw new Error("pass the dev server URL as the second argument or in VOXEL_URL");
fs.mkdirSync(OUT, {recursive: true});

/** Page-side helpers. */
const HELPERS = () => {
  const g = () => __voxel.game;
  const SIM_STEP = 0.05, SETTLE_S = 0.6;
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    frames: (n = 1) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    async sim(seconds) { for (let left = seconds; left > 1e-9; left -= SIM_STEP) { g().advance(Math.min(left, SIM_STEP)); await T.frames(1); } },
    /** Runs the game a little before a screenshot: drawn frames do not move the world, so only this rebuilds the chunk meshes after block edits. */
    settle: () => T.sim(SETTLE_S),
    /** Runs only the block simulation forward (crops grow), without drawing frames. */
    grow(seconds) { for (let t = 0; t < seconds; t += SIM_STEP) g().sim.update(SIM_STEP); },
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
    /** Selects the hotbar slot holding an item key (adds it when missing) and returns its definition. */
    hold(key) {
      const {ITEM} = __voxel.modules.items, inv = g().inventory;
      if (!inv.count(key)) inv.add(ITEM[key], 1);
      inv.selected = inv.slots.findIndex(s => s && s.id === ITEM[key]);
      g().interact.update(0.001);
      return __voxel.modules.items.items[ITEM[key]];
    },
    /** Stands on the cell (x, z) of the farm row and looks straight down, so the aimed block is the one underfoot. */
    aimDown(x, z) { const p = g().player, {y0} = P; p.teleport(x + 0.5, y0, z + 0.5); p.yaw = 0; p.pitch = -1.55; g().interact.update(0.001); },
    /** Stands back from the farm and looks at the three plots. */
    overview() { const p = g().player, {x0, y0, z0} = P; p.teleport(x0 + 0.5, y0 + 1, z0 - 0.5); p.yaw = 0; p.pitch = -0.45; },
    /** Counts the blocks of the cells (x, z) in a box, by block key. */
    census(x1, x2, z1, z2, y) {
      const {blocks} = __voxel.modules.blocks, out = {};
      for (let x = x1; x <= x2; x++) for (let z = z1; z <= z2; z++) { const k = blocks[g().world.getBlock(x, y, z)].key; out[k] = (out[k] ?? 0) + 1; }
      return out;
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
    page.on("pageerror", e => { failed++; console.log("[pageerror]", e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")); });
    page.on("error", e => console.log("[tab crashed]", e.message));
    await page.goto(`${BASE_URL}?theme=dark&backdrop=off`, {waitUntil: "load", timeout: PAGE_WAIT_MS});
    await page.waitForFunction("window.__voxel", {timeout: PAGE_WAIT_MS});
    await page.evaluate(HELPERS);
    const shot = name => page.screenshot({path: `${OUT}/${name}.png`});
    // 1. the arena: a stone floor, three plots of tilled soil (dry, middle, dry) 3 x 3 each, 6 blocks from the player
    await page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.3});
      const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body;
      g.setSettings({weather: false}); // snow in this cold start would build up on the sprouts (they are replaceable) and hide the plots
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      for (let x = x0 - 10; x <= x0 + 10; x++) for (let z = z0 - 14; z <= z0 + 8; z++) {
        for (let y = y0 - 3; y < y0; y++) g.world.setBlock(x, y, z, ID.stone);
        for (let y = y0; y < y0 + 8; y++) g.world.setBlock(x, y, z, 0);
      }
      const plots = {dry: [x0 - 6, x0 - 4], mid: [x0 - 1, x0 + 1], wet: [x0 + 4, x0 + 6]}; // x ranges; z from z0 - 8 to z0 - 6
      for (const [x1, x2] of Object.values(plots)) for (let x = x1; x <= x2; x++) for (let z = z0 - 8; z <= z0 - 6; z++) g.world.setBlock(x, y0 - 1, z, ID.tilled);
      g.world.setBlock(x0, y0 - 1, z0 - 3, ID.tilled);
      window.P = {x0, y0, z0, plots};
      window.drops = [];
      const spawn = g.drops.spawn.bind(g.drops);
      g.drops.spawn = (stack, ...rest) => { window.drops.push(__voxel.modules.items.items[stack.id].key + "x" + stack.n); return spawn(stack, ...rest); };
      g.mobs.clear();
      await T.sim(1.5);
      T.overview();
    });
    await page.evaluate(() => T.settle());
    console.log("arena", JSON.stringify(await page.evaluate(() => {
      const g = __voxel.game, {blocks} = __voxel.modules.blocks, {x0, y0, z0, plots} = P, key = (x, y, z) => blocks[g.world.getBlock(x, y, z)].key;
      return {y0, body: g.player.body && [g.player.body.x, g.player.body.y, g.player.body.z], pitch: g.player.pitch, floor: key(x0, y0 - 1, z0 - 4), plot: key(plots.mid[0], y0 - 1, z0 - 7), above: key(plots.mid[0], y0, z0 - 7), settings: {weather: g.settings.weather, camera: g.settings.camera}};
    })));
    await shot("1-arena");
    // 2. real clicks: wheat seeds on one cell, a carrot on one cell, a potato on one cell (the rest of the plots are planted by the same call the click makes)
    const planting = await page.evaluate(async () => {
      const g = __voxel.game, {ID, blocks} = __voxel.modules.blocks, {x0, y0, z0, plots} = P, out = {};
      const clickPlant = (key, x, z) => {
        const held = T.hold(key), n0 = g.inventory.count(key);
        T.aimDown(x, z);
        const aimed = blocks[g.interact.target?.id]?.key;
        g.interact.use(held);
        return {aimed, planted: blocks[g.world.getBlock(x, y0, z)].key, spent: n0 - g.inventory.count(key)};
      };
      out.seeds = clickPlant("wheat_seeds", x0, z0 - 3);
      out.carrot = clickPlant("carrot", plots.wet[0], z0 - 8);
      out.potato = clickPlant("potato", plots.mid[0], z0 - 8);
      // the rest: the plots by the same game call the click makes
      const plant = (key, x, z) => { const held = T.hold(key); g.gaps.larder.use({x, y: y0 - 1, z, id: g.world.getBlock(x, y0 - 1, z), ny: 1}, held); };
      for (const [name, key] of [["dry", "carrot"], ["wet", "carrot"], ["mid", "potato"]]) {
        const [x1, x2] = plots[name];
        for (let x = x1; x <= x2; x++) for (let z = z0 - 8; z <= z0 - 6; z++) if (blocks[g.world.getBlock(x, y0, z)].key === "air") plant(key, x, z);
      }
      out.dryCensus = T.census(...plots.dry, z0 - 8, z0 - 6, y0);
      T.overview();
      return out;
    });
    await page.evaluate(() => T.settle());
    await shot("2-planted");
    // 3. the Watering Can: a real click on the wet plot's middle wets all nine cells
    const watering = await page.evaluate(async () => {
      const g = __voxel.game, {ID, blocks} = __voxel.modules.blocks, {x0, y0, z0, plots} = P, out = {};
      const can = T.hold("watering_can");
      out.dur = g.inventory.held.dur;
      T.aimDown(plots.wet[0] + 1, z0 - 7);
      out.aimed = blocks[g.interact.target?.id]?.key;
      g.interact.use(can);
      out.wetCensus = T.census(...plots.wet, z0 - 8, z0 - 6, y0 - 1);
      out.dryCensus = T.census(...plots.dry, z0 - 8, z0 - 6, y0 - 1);
      T.overview();
      return out;
    });
    await page.evaluate(() => T.settle());
    await shot("3-watered");
    // 4. time passes: 25 s later the wet plot is ahead of the dry one
    const growth = await page.evaluate(async () => {
      const {x0, y0, z0, plots} = P, out = {};
      out.t0 = {dry: T.census(...plots.dry, z0 - 8, z0 - 6, y0), wet: T.census(...plots.wet, z0 - 8, z0 - 6, y0)};
      T.grow(25);
      out.t25 = {dry: T.census(...plots.dry, z0 - 8, z0 - 6, y0), wet: T.census(...plots.wet, z0 - 8, z0 - 6, y0), mid: T.census(...plots.mid, z0 - 8, z0 - 6, y0)};
      T.overview();
      return out;
    });
    await page.evaluate(() => T.settle());
    await shot("4-wet-ahead");
    // 5. fertilizer: a real click on a dry sprout or young plant takes it a stage; then 100 s more (125 s in all: every dry plot is ripe by 120 s at the latest)
    const fert = await page.evaluate(async () => {
      const g = __voxel.game, {blocks} = __voxel.modules.blocks, {y0, z0, plots} = P, out = {};
      const x = plots.dry[0], z = z0 - 8, f = T.hold("fertilizer"), n0 = g.inventory.count("fertilizer");
      T.aimDown(x, z); // aimed at the soil under the plant
      out.before = blocks[g.world.getBlock(x, y0, z)].key;
      g.interact.use(f);
      out.after = blocks[g.world.getBlock(x, y0, z)].key;
      out.spent = n0 - g.inventory.count("fertilizer");
      T.grow(100);
      out.t125 = {dry: T.census(...plots.dry, z0 - 8, z0 - 6, y0), wet: T.census(...plots.wet, z0 - 8, z0 - 6, y0), mid: T.census(...plots.mid, z0 - 8, z0 - 6, y0), wheat: blocks[g.world.getBlock(P.x0, y0, z0 - 3)].key};
      out.wetSoilLeft = T.census(...plots.wet, z0 - 8, z0 - 6, y0 - 1);
      T.overview();
      return out;
    });
    await page.evaluate(() => T.settle());
    await shot("5-ripe");
    // 6. harvest: a ripe carrot gives carrots; ripe wheat gives wheat and often seeds back
    const harvest = await page.evaluate(async () => {
      const g = __voxel.game, {ID} = __voxel.modules.blocks, {x0, y0, z0, plots} = P, out = {};
      window.drops.length = 0;
      const x = plots.dry[0] + 1, z = z0 - 7;
      out.carrotWas = __voxel.modules.blocks.blocks[g.world.getBlock(x, y0, z)].key;
      g.interact.breakAt(x, y0, z, true);
      out.carrotDrops = [...window.drops];
      window.drops.length = 0;
      for (let i = 0; i < 12; i++) { g.world.setBlock(x0, y0, z0 - 3, ID.crop_wheat); g.interact.breakAt(x0, y0, z0 - 3, true); }
      out.wheatDrops = window.drops.filter(d => d.startsWith("wheat_seeds")).length;
      out.wheatItems = window.drops.filter(d => d.startsWith("wheat")).length;
      out.seedsOfGrass = (() => { window.drops.length = 0; for (let i = 0; i < 400; i++) { g.world.setBlock(x0, y0, z0 - 3, ID.tallgrass); g.interact.breakAt(x0, y0, z0 - 3, true); } return window.drops.filter(d => d.startsWith("wheat_seeds")).length; })();
      return out;
    });
    // 7. cake: place it with a real click, bite it three times with an empty hand
    const cake = await page.evaluate(async () => {
      const g = __voxel.game, {ID, blocks} = __voxel.modules.blocks, {x0, y0, z0} = P, out = {};
      const held = T.hold("cake");
      const p = g.player; p.teleport(x0 + 0.5, y0, z0 + 0.5); p.yaw = 0; p.pitch = -0.62; g.interact.update(0.001);
      const t = g.interact.target;
      g.interact.use(held);
      const cx = t.x + t.nx, cy = t.y + t.ny, cz = t.z + t.nz;
      out.placed = blocks[g.world.getBlock(cx, cy, cz)].key;
      window.CAKE = {cx, cy, cz};
      p.teleport(cx + 0.5, y0, cz + 3.5); p.yaw = 0; p.pitch = -0.3; p.hunger = 4;
      { let free = g.inventory.slots.findIndex((s, i) => i < 9 && !s); if (free < 0) { g.inventory.slots[8] = null; free = 8; } g.inventory.selected = free; }
      await T.settle();
      return out;
    });
    await shot("6-cake-whole");
    const bites = await page.evaluate(async () => {
      const g = __voxel.game, {blocks} = __voxel.modules.blocks, {cx, cy, cz} = CAKE, out = {hunger: [g.player.hunger]};
      const p = g.player;
      p.teleport(cx + 0.5, cy, cz + 2.5); p.yaw = 0; p.pitch = -0.5; g.interact.update(0.001);
      out.aimed = blocks[g.interact.target?.id]?.key;
      for (let i = 0; i < 3; i++) { g.interact.update(0.001); g.interact.use(null); out.hunger.push(g.player.hunger); }
      out.left = blocks[g.world.getBlock(cx, cy, cz)].key;
      p.teleport(cx + 0.5, y0, cz + 3.5); p.pitch = -0.3; g.interact.update(0.001); // the pose of the whole-cake shot, to compare the two
      await T.settle();
      return out;
    });
    await shot("7-cake-bitten");
    // 8. the Gilded Apple heals
    const gilded = await page.evaluate(async () => {
      const g = __voxel.game, out = {};
      g.player.health = 6; g.player.hunger = 12;
      const held = T.hold("gilded_apple");
      g.interact.use(held);
      out.health = g.player.health; out.hunger = g.player.hunger; out.left = g.inventory.count("gilded_apple");
      await T.sim(0.4);
      return out;
    });
    await shot("8-gilded");
    // 9. the item list finds the new things by their names and by the genre's other names; a creative click gives a stack
    await page.evaluate(() => { __voxel.game.input.scripted = false; });
    await page.keyboard.press("KeyI");
    await page.waitForSelector("dialog.items-panel[open] .item-grid .slot", {timeout: PAGE_WAIT_MS});
    const search = async text => {
      await page.focus("dialog.items-panel input");
      await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace");
      await page.type("dialog.items-panel input", text);
      await page.waitForFunction(() => document.querySelectorAll("dialog.items-panel .item-grid .slot").length < 40, {timeout: PAGE_WAIT_MS});
      await page.evaluate(() => new Promise(r => setTimeout(r, 1500)));
      return page.evaluate(() => [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].map(s => s.getAttribute("aria-label")));
    };
    const labels = {};
    for (const q of ["carrot", "potato", "cake", "cookie", "fertilizer", "bone meal", "watering", "golden apple", "seeds"]) labels[q] = await search(q);
    await search("potato");
    await shot("9-item-list-potato");
    await page.evaluate(() => { __voxel.game.player.mode = "creative"; });
    await search("watering");
    const before = await page.evaluate(() => __voxel.game.inventory.count("watering_can"));
    await page.evaluate(() => [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].find(b => b.getAttribute("aria-label") === "Item: Watering Can").click());
    const creativeTook = await page.evaluate(b => __voxel.game.inventory.count("watering_can") - b, before);
    await shot("10-creative");
    const out = {planting, watering, growth, fert, harvest, cake, bites, gilded, labels, creativeTook};
    console.log("larder", JSON.stringify(out));
    try {
      await page.evaluate(o => T.expect(o, {
        seedsPlanted: o.planting.seeds.aimed === "tilled" && o.planting.seeds.planted === "crop_wheat_sprout" && o.planting.seeds.spent === 1,
        carrotPlanted: o.planting.carrot.planted === "crop_carrot_sprout" && o.planting.carrot.spent === 1,
        potatoPlanted: o.planting.potato.planted === "crop_potato_sprout" && o.planting.potato.spent === 1,
        canWetsPatch: ["tilled", "crop_carrot_sprout"].includes(o.watering.aimed) && (o.watering.wetCensus.tilled_wet ?? 0) === 9 && (o.watering.dryCensus.tilled_wet ?? 0) === 0,
        wetAhead: ((o.growth.t25.wet.crop_carrot_young ?? 0) + (o.growth.t25.wet.crop_carrot ?? 0)) > (o.growth.t25.dry.crop_carrot_young ?? 0) + (o.growth.t25.dry.crop_carrot ?? 0),
        fertilizerStep: o.fert.spent === 1 && o.fert.before !== o.fert.after,
        allRipe: (o.fert.t125.dry.crop_carrot ?? 0) === 9 && (o.fert.t125.wet.crop_carrot ?? 0) === 9 && (o.fert.t125.mid.crop_potato ?? 0) === 9 && o.fert.t125.wheat === "crop_wheat",
        soilDried: (o.fert.wetSoilLeft.tilled_wet ?? 0) === 0,
        carrotsDropped: o.harvest.carrotWas === "crop_carrot" && o.harvest.carrotDrops.some(d => d.startsWith("carrot")),
        seedsDropped: o.harvest.wheatDrops >= 6 && o.harvest.seedsOfGrass > 5,
        cakePlaced: o.cake.placed === "cake", bitten: o.bites.aimed === "cake" && o.bites.left === "cake_4" && o.bites.hunger[3] - o.bites.hunger[0] === 6,
        gilded: o.gilded.health === 14 && o.gilded.hunger === 18 && o.gilded.left === 0,
        names: Object.values(o.labels).every(l => l.length > 0) && o.labels["golden apple"].includes("Item: Gilded Apple") && o.labels["bone meal"].includes("Item: Fertilizer"),
        creative: o.creativeTook > 0,
      }, "larder"), out);
    } catch (err) { console.log(err.message); failed++; }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
