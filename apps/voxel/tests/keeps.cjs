// Keeps (storage and useful decor) in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/keeps.cjs [outDir] http://localhost:<port>/
// A flat arena with every block of the group in two rows. The player opens a Barrel and fills it, bins an item in the Trash Can, puts a disc in the
// Jukebox and listens (a meter at the end of the audio graph), hangs armor on the Armor Stand, saves coins in the Piggy Bank, reads the Sundial, opens
// the Mailbox and the Backpack, saves the world and loads it again, and finds the new items in the item list.
// Screenshots go to outDir (default agents/.scratchpad/itemgaps/out/keeps).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const PROTOCOL_TIMEOUT_MS = 900000;
/** The machine runs at a load of hundreds with many agents, so a dev-server page and its dialogs take minutes to come up. */
const PAGE_WAIT_MS = 600000;
/** A dialog that is going to open does so within a couple of minutes even on the loaded machine; a longer wait is a failure to report, not to sit out. */
const DIALOG_WAIT_MS = 120000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/itemgaps/out/keeps"));
const BASE_URL = process.argv[3] ?? process.env.VOXEL_URL;  // the dev server; no default so a remote run can see the port on the command line
if (!BASE_URL) throw new Error("Pass the dev server URL as the second argument or in VOXEL_URL");
fs.mkdirSync(OUT, {recursive: true});

/** Page-side helpers. */
const HELPERS = () => {
  const g = () => __voxel.game;
  const SIM_STEP = 0.05, METER_MS = 20;
  const meter = [];
  window.SKY_PITCH = 1.2;  // radians up: nothing but sky in the crosshair
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    frames: (n = 1) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    async sim(seconds) { for (let left = seconds; left > 1e-9; left -= SIM_STEP) { g().advance(Math.min(left, SIM_STEP)); await T.frames(1); } },
    /** Runs the game `seconds` of game time, one step per step of real time (the audio graph runs in real time). */
    async real(seconds) { for (let left = seconds; left > 1e-9; left -= SIM_STEP) { g().advance(Math.min(left, SIM_STEP)); await T.wait(SIM_STEP * 1000); } },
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
    /** Selects the hotbar slot holding an item key (adds it when missing); null selects an empty slot. Returns the item definition. */
    hold(key) {
      const {ITEM, items} = __voxel.modules.items, inv = g().inventory;
      if (!key) { inv.slots[8] = null; inv.selected = 8; g().interact.update(0.001); return null; }
      if (!inv.count(key)) inv.add(ITEM[key], 1);
      inv.selected = inv.slots.findIndex(s => s && s.id === ITEM[key]);
      g().interact.update(0.001);
      return items[ITEM[key]];
    },
    /** Stands 3 blocks south of a block and looks at its middle. */
    aim(x, y, z) {
      const p = g().player;
      p.teleport(x + 0.5, P.y0, z + 3.5); p.yaw = 0;
      p.pitch = -Math.atan2(p.eye[1] - (y + 0.5), 3); // positive pitch looks up
      g().interact.update(0.001);
    },
    /** Right click on a block: stands in front, looks at it, uses the item. */
    click(x, y, z, key) { T.aim(x, y, z); const held = T.hold(key); g().interact.update(0.001); g().interact.use(held); return held; },
    /** Starts a meter at the end of the audio graph; peak(ms) is the loudest sample in the last ms. */
    startMeter() {
      const A = g().audio;
      A.startContext();
      const {ctx, bus} = A.internals, an = ctx.createAnalyser();
      an.fftSize = 1024; bus.master.connect(an);
      const buf = new Float32Array(an.fftSize);
      setInterval(() => { an.getFloatTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v)); meter.push({t: performance.now(), peak}); }, METER_MS);
      return ctx.state;
    },
    peak(ms) { const now = performance.now(); return meter.filter(m => m.t > now - ms).reduce((a, m) => Math.max(a, m.peak), 0); },
  };
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"]});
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
    const check = async (label, fn, conds) => {
      const out = await page.evaluate(fn);
      console.log(label, JSON.stringify(out));
      try { await page.evaluate((o, c, l) => T.expect(o, c, l), out, conds(out), label); } catch (err) { console.log(err.message); failed++; }
      return out;
    };
    /** Waits for a dialog to open, looks at it, and closes it with Escape. */
    const dialog = async name => {
      await page.evaluate(() => { __voxel.game.input.scripted = false; });
      try { await page.waitForSelector("dialog[open]", {timeout: DIALOG_WAIT_MS}); } catch (err) {
        console.log("no dialog for", name, JSON.stringify(await page.evaluate(() => ({uiOpen: __voxel.game.uiOpen, openCrate: !!__voxel.game.openCrate, dialogs: document.querySelectorAll("dialog").length, scripted: __voxel.game.input.scripted}))));
        throw err;
      }
      await page.evaluate(() => new Promise(r => setTimeout(r, 400)));
      const title = await page.evaluate(() => document.querySelector("dialog[open] .section-title")?.textContent ?? null);
      await shot(name);
      return title;
    };
    const closeDialog = async () => {
      await page.keyboard.press("Escape");
      // the game forgets the open crate and the open UI only when the (asynchronous) close event has run
      await page.waitForFunction(() => !__voxel.game.uiOpen && !__voxel.game.openCrate && !document.querySelector("dialog[open]"), {timeout: PAGE_WAIT_MS});
      await page.evaluate(() => { __voxel.game.input.scripted = true; });
    };
    // 1. the arena and the lineup: two rows of blocks, fronts toward the player
    await page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.3});
      const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body;
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      for (let x = x0 - 12; x <= x0 + 12; x++) for (let z = z0 - 14; z <= z0 + 14; z++) {
        for (let y = y0 - 3; y < y0; y++) g.world.setBlock(x, y, z, ID.stone);
        for (let y = y0; y < y0 + 8; y++) g.world.setBlock(x, y, z, 0);
      }
      window.P = {x0, y0, z0, row1: z0 - 6, row2: z0 - 9, x: [-4, -2, 0, 2, 4], x2: [-3, -1, 1, 3]};
      const row1 = ["barrel", "trash_can", "jukebox", "armor_stand", "mailbox_s"], row2 = ["scarecrow", "statue_s", "sundial", "piggy_bank_s"];
      row1.forEach((k, i) => g.sim.set(x0 + P.x[i], y0, P.row1, ID[k]));
      row2.forEach((k, i) => g.sim.set(x0 + P.x2[i], y0, P.row2, ID[k]));
      g.mobs.clear();
      g.player.teleport(x0 + 0.5, y0, z0 + 1.5); g.player.yaw = 0; g.player.pitch = -0.2;
      await T.sim(1.5);
      g.player.teleport(x0 + 0.5, y0, z0 + 1.5); g.player.yaw = 0; g.player.pitch = -0.2;
      await T.sim(0.3);
    });
    await shot("1-lineup");
    // 2. a closer look at the second row and at the first
    await page.evaluate(async () => { const g = __voxel.game, {x0, y0, row2} = P; g.player.teleport(x0 + 0.5, y0, row2 + 4.5); g.player.pitch = -0.3; await T.sim(0.3); });
    await shot("2-row-two");
    await page.evaluate(async () => { const g = __voxel.game, {x0, y0, row1} = P; g.player.teleport(x0 + 0.5, y0, row1 + 5.5); g.player.pitch = -0.3; await T.sim(0.3); });
    await shot("3-row-one");
    // 3. the Barrel: right click opens it, a stack goes in, it is still there after closing and opening again, and the save holds it
    await check("barrel", async () => {
      const g = __voxel.game, {x0, y0, row1} = P, x = x0 + P.x[0], out = {};
      T.hold(null); T.aim(x, y0, row1);
      out.aimed = g.interact.target?.id === __voxel.modules.blocks.ID.barrel;
      g.interact.use(null);
      out.opened = g.openCrate?.x === x && g.openCrate.slots.length === 27;
      g.inventory.add(__voxel.modules.items.ITEM.coal, 20); g.inventory.add(__voxel.modules.items.ITEM.stone, 5);
      return out;
    }, o => ({aimed: o.aimed, opened: o.opened}));
    const barrelTitle = await dialog("4-barrel-open");
    const coalSlot = await page.evaluate(() => __voxel.game.inventory.slots.findIndex(s => s && s.id === __voxel.modules.items.ITEM.coal));
    await page.keyboard.down("Shift");  // shift-click the hotbar slot like a player: the dialog redraws itself
    await page.click(`dialog[open] [aria-label^="Hotbar ${coalSlot + 1}:"]`);
    await page.keyboard.up("Shift");
    await page.evaluate(() => new Promise(r => setTimeout(r, 400)));
    await shot("5-barrel-filled");
    await closeDialog();
    await check("barrel-again", async () => {
      const g = __voxel.game, {x0, row1} = P, x = x0 + P.x[0], out = {};
      T.hold(null); T.aim(x, P.y0, row1); g.interact.use(null);
      out.coal = g.openCrate.slots.filter(Boolean).reduce((n, s) => n + (s.id === __voxel.modules.items.ITEM.coal ? s.n : 0), 0);
      return out;
    }, o => ({coalStayed: o.coal === 20}));
    await dialog("5b-barrel-reopened");
    await closeDialog();
    // 4. the Trash Can: bin a stack, then take it back with an empty hand
    await check("trash", async () => {
      const g = __voxel.game, {x0, y0, row1} = P, x = x0 + P.x[1], out = {}, {ITEM} = __voxel.modules.items;
      const stone0 = g.inventory.count("stone");
      T.click(x, y0, row1, "stone");
      out.binned = g.inventory.count("stone") === 0 && stone0 > 0;
      await T.sim(0.3);
      window.__toast = document.body.innerText.includes("Binned");
      out.toastShown = window.__toast;
      T.click(x, y0, row1, null);
      out.back = g.inventory.count("stone") === stone0;
      return out;
    }, o => ({binned: o.binned, back: o.back}));
    await page.evaluate(() => { const g = __voxel.game, {x0, y0, row1} = P; T.click(x0 + P.x[1], y0, row1, "stone"); });
    await page.evaluate(() => T.sim(0.2));
    await shot("6-trash-binned");
    // 5. the Jukebox: a disc goes in, the block changes, the sound is heard, the place's music ducks, and the disc comes back out
    const jukebox = await check("jukebox", async () => {
      const g = __voxel.game, {x0, y0, row1} = P, x = x0 + P.x[2], out = {}, {ID} = __voxel.modules.blocks;
      out.contextState = T.startMeter();
      await T.real(1.2);
      out.quiet = +T.peak(800).toFixed(4);
      T.click(x, y0, row1, "disc_brook");
      out.block = g.world.getBlock(x, y0, row1) === ID.jukebox_brook;
      out.discSpent = g.inventory.count("disc_brook") === 0;
      await T.real(6);
      out.playing = g.gaps.keeps.player.playing && g.gaps.keeps.player.disc.key === "brook";
      out.loud = +T.peak(3000).toFixed(4);
      out.duckedUntil = g.music.engine.duckUntil > 0;
      return out;
    }, o => ({block: o.block, discSpent: o.discSpent, playing: o.playing, heard: o.loud > o.quiet && o.loud > 0.002}));
    await page.evaluate(async () => { const g = __voxel.game, {x0, y0, row1} = P; T.aim(x0 + P.x[2], y0, row1); g.player.pitch = -0.3; await T.real(0.3); });
    await shot("7-jukebox-playing");
    await check("jukebox-far", async () => {
      const g = __voxel.game, {x0, y0, row1} = P, out = {};
      g.player.teleport(x0 + 0.5, y0, row1 + 40); await T.real(2.5);
      out.stopped = !g.gaps.keeps.player.playing;
      g.player.teleport(x0 + 0.5, y0, row1 + 6); await T.real(3);
      out.playsAgain = g.gaps.keeps.player.playing;
      T.click(x0 + P.x[2], y0, row1, null);
      out.back = g.inventory.count("disc_brook") === 1 && g.world.getBlock(x0 + P.x[2], y0, row1) === __voxel.modules.blocks.ID.jukebox;
      await T.real(1);
      out.stoppedAfter = !g.gaps.keeps.player.playing;
      return out;
    }, o => ({stopped: o.stopped, playsAgain: o.playsAgain, back: o.back, stoppedAfter: o.stoppedAfter}));
    // 5b. what the keeps cost every frame: a call of update() with no jukebox near, and with one playing (milliseconds per call)
    await check("cost", async () => {
      const g = __voxel.game, {x0, y0, row1} = P, k = g.gaps.keeps, out = {}, CALLS = 600;
      const time = () => { const t0 = performance.now(); for (let i = 0; i < CALLS; i++) k.update(0.016); return +((performance.now() - t0) / CALLS).toFixed(4); };
      g.player.teleport(x0 + 0.5, y0, row1 + 40); await T.real(1.5);
      out.farMs = time();
      T.click(x0 + P.x[2], y0, row1, "disc_brook");
      g.player.teleport(x0 + 0.5, y0, row1 + 4); await T.real(2);
      out.playingMs = time();
      T.click(x0 + P.x[2], y0, row1, null);
      return out;
    }, o => ({farCheap: o.farMs < 1, playingCheap: o.playingMs < 1}));
    // 6. the Armor Stand
    await check("stand", async () => {
      const g = __voxel.game, {x0, y0, row1} = P, x = x0 + P.x[3], out = {};
      T.click(x, y0, row1, "iron_vest");
      const slots = g.containers.get(`${x},${y0},${row1}`);
      out.hung = slots?.[1]?.id === __voxel.modules.items.ITEM.iron_vest;
      out.handEmpty = g.inventory.count("iron_vest") === 0;
      T.click(x, y0, row1, null);
      out.returned = g.inventory.count("iron_vest") === 1 && slots.every(s => !s);
      T.click(x, y0, row1, "iron_vest");
      return out;
    }, o => ({hung: o.hung, handEmpty: o.handEmpty, returned: o.returned}));
    // 7. the Piggy Bank and the Sundial
    await check("bank", async () => {
      const g = __voxel.game, {x0, y0, row2} = P, x = x0 + P.x2[3], out = {};
      g.inventory.add(__voxel.modules.items.ITEM.gnome_coin, 25);
      T.click(x, y0, row2, "gnome_coin");
      out.saved = g.inventory.count("gnome_coin") === 0;
      T.click(x, y0, row2, null);
      out.took = g.inventory.count("gnome_coin") === 25;
      T.click(x, y0, row2, "gnome_coin");
      return out;
    }, o => ({saved: o.saved, took: o.took}));
    await check("sundial", async () => {
      const g = __voxel.game, {x0, y0, row2} = P, out = {};
      g.timeOfDay = 0.25;
      T.click(x0 + P.x2[2], y0, row2, null);
      await T.sim(0.3);
      out.text = [...document.querySelectorAll("*")].map(e => e.children.length ? "" : e.textContent).find(t => t.startsWith("The shadow says")) ?? null;
      return out;
    }, o => ({text: o.text === "The shadow says about 12:00"}));
    await shot("8-sundial-text");
    // 8. the Mailbox and the Backpack
    await check("mailbox", async () => {
      const g = __voxel.game, {x0, y0, row1} = P, x = x0 + P.x[4], out = {};
      T.hold(null); T.aim(x, y0, row1); g.interact.use(null);
      out.opened = g.openCrate?.x === x && g.openCrate.slots.length === 27;
      return out;
    }, o => ({opened: o.opened}));
    const mailTitle = await dialog("9-mailbox-open");
    console.log("mailbox title", mailTitle);
    await closeDialog();
    await check("backpack", async () => {
      const g = __voxel.game, {ITEM} = __voxel.modules.items, out = {};
      g.inventory.add(ITEM.stone, 30);
      g.player.pitch = SKY_PITCH; g.interact.update(0.001);  // look at the sky: aimed at a chest the click would open the chest, not the pack
      g.interact.use(T.hold("backpack"));
      out.opened = g.openCrate?.title === "Backpack" && g.openCrate.slots.length === 27;
      return out;
    }, o => ({opened: o.opened}));
    const packTitle = await dialog("10-backpack-open");
    const stoneSlot = await page.evaluate(() => __voxel.game.inventory.slots.findIndex(s => s && s.id === __voxel.modules.items.ITEM.stone));
    await page.keyboard.down("Shift");
    await page.click(`dialog[open] [aria-label^="${stoneSlot < 9 ? `Hotbar ${stoneSlot + 1}` : `Pack ${stoneSlot - 8}`}:"]`);
    await page.keyboard.up("Shift");
    await page.evaluate(() => new Promise(r => setTimeout(r, 400)));
    await shot("11-backpack-filled");
    console.log("backpack title", packTitle);
    await closeDialog();
    // 9. save and load: the blocks, the barrel, the backpack and the piggy bank come back
    await check("saveload", async () => {
      const g = __voxel.game, {ID} = __voxel.modules.blocks, {ITEM} = __voxel.modules.items, {x0, y0, row1, row2} = P, out = {};
      T.click(x0 + P.x[2], y0, row1, "disc_moon");
      await T.sim(0.2);
      const save = __voxel.modules.save, text = JSON.stringify(save.toSaveObject(g.snapshot()));
      out.bytes = text.length;
      await T.load(save.fromSaveObject(JSON.parse(text)));
      const gg = __voxel.game;
      out.jukebox = gg.world.getBlock(x0 + P.x[2], y0, row1) === ID.jukebox_moon;
      out.barrel = gg.containers.get(`${x0 + P.x[0]},${y0},${row1}`)?.some(s => s && s.id === ITEM.coal && s.n === 20);
      out.bank = gg.containers.get(`${x0 + P.x2[3]},${y0},${row2}`)?.some(s => s && s.id === ITEM.gnome_coin && s.n === 25);
      out.stand = gg.containers.get(`${x0 + P.x[3]},${y0},${row1}`)?.[1]?.id === ITEM.iron_vest;
      out.backpack = gg.containers.get("backpack")?.some(s => s && s.id === ITEM.stone);
      return out;
    }, o => ({jukebox: o.jukebox, barrel: o.barrel, bank: o.bank, stand: o.stand, backpack: o.backpack}));
    // 10. breaking a jukebox gives back the jukebox and the disc
    await check("break-jukebox", async () => {
      const g = __voxel.game, {ID} = __voxel.modules.blocks, {ITEM} = __voxel.modules.items, {x0, y0, row1} = P, out = {};
      g.drops.list.slice().forEach(d => g.drops.remove(d));
      g.dropBlock(x0 + P.x[2], y0, row1, ID.jukebox_moon);
      const ids = g.drops.list.map(d => d.stack.id);
      out.ids = ids;
      out.jukebox = ids.includes(ITEM.jukebox);
      out.disc = ids.includes(ITEM.disc_moon);
      return out;
    }, o => ({jukebox: o.jukebox, disc: o.disc}));
    // 11. the item list finds the new items
    await page.evaluate(() => { __voxel.game.input.scripted = false; });
    await page.keyboard.press("KeyI");
    await page.waitForSelector("dialog.items-panel[open] .item-grid .slot", {timeout: PAGE_WAIT_MS});
    await page.type("dialog.items-panel input", "disc");
    await page.waitForFunction(() => document.querySelectorAll("dialog.items-panel .item-grid .slot").length < 14, {timeout: PAGE_WAIT_MS});
    const discs = await page.evaluate(() => [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].map(s => s.getAttribute("aria-label")));
    await shot("12-item-list-discs");
    console.log("item list discs", JSON.stringify(discs));
    if (discs.filter(l => /Music Disc/.test(l)).length !== 8) { console.log("item list check failed: expected 8 discs"); failed++; }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
