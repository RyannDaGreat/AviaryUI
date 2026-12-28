// Movement gear in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/movegear.cjs [outDir] [url]   (url or VOXEL_URL: the dev server)
// A flat arena with a pond, an ice patch, a stone wall and a tall clear column. The player runs with and without Speed Boots, jumps with and without
// Jump Boots, falls onto the pond and walks on it with Water Walking Boots, skates over ice, climbs the wall with Climbing Claws, falls from 40 blocks
// with an Umbrella, double jumps with a Jump Bottle, bursts upward with Rocket Boots; the Pack tooltip and the item list (by an old-game name) are read.
// Screenshots go to outDir (default agents/.scratchpad/itemgaps/out/movegear).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const PROTOCOL_TIMEOUT_MS = 900000;
/** The machine runs at a load of hundreds with many agents, so a dev-server page and its dialogs take minutes to come up. */
const PAGE_WAIT_MS = 600000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/itemgaps/out/movegear"));
const BASE_URL = process.argv[3] ?? process.env.VOXEL_URL; // no default so a remote run can see the port on the command line
if (!BASE_URL) throw new Error("pass the dev server URL as the second argument or in VOXEL_URL");
fs.mkdirSync(OUT, {recursive: true});

/** Page-side helpers. */
const HELPERS = () => {
  const g = () => __voxel.game;
  const SIM_STEP = 0.05;
  /** A frame is drawn once per this many game steps: under software rendering on this machine a frame takes seconds, and the physics needs none. */
  const STEPS_PER_FRAME = 10;
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    frames: (n = 1) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    async sim(seconds) { for (let left = seconds, k = 0; left > 1e-9; left -= SIM_STEP, k++) { g().advance(Math.min(left, SIM_STEP)); if (k % STEPS_PER_FRAME === 0) await T.frames(1); } },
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
    /** Selects the hotbar slot holding an item key (adds it when missing) and runs interact.update. */
    hold(key) {
      const {ITEM} = __voxel.modules.items, inv = g().inventory;
      if (!inv.count(key)) inv.add(ITEM[key], 1);
      inv.selected = inv.slots.findIndex(s => s && s.id === ITEM[key]);
      g().interact.update(0.001);
      return __voxel.modules.items.items[ITEM[key]];
    },
    /** Wears the given pieces (and nothing else), holds the given item (or an empty slot), and puts the player at a spot facing -z, at rest. */
    stage(at, {worn = [], held = null} = {}) {
      const {ITEM, items} = __voxel.modules.items, inv = g().inventory, p = g().player;
      for (const slot of Object.keys(inv.armor)) inv.armor[slot] = null;
      for (const key of worn) inv.armor[items[ITEM[key]].slot] = {id: ITEM[key], n: 1, dur: items[ITEM[key]].dur};
      if (held) T.hold(held); else { inv.selected = 8; inv.slots[8] = null; }
      // A dead player does not update (the plain 40-block fall kills it) and the death dialog keeps the game paused: press its Respawn button.
      if (p.dead) document.querySelector('[aria-label="You died"] button').click();
      p.invuln = 0; p.mode = "survival"; p.health = 20; p.hunger = 20; p.fallDistance = 0; p.yaw = 0; p.pitch = 0;
      g().input.releaseAction("forward"); g().input.releaseAction("jump"); g().input.releaseAction("sneak"); g().input.releaseAction("sprint");
      p.teleport(...at);
      p.air = {...p.air, jumpsUsed: 0, rocket: {burst: 0, cooldown: 0}, thrust: false, onWater: false, lastY: null, events: []};
    },
    snap: () => { const b = g().player.body; return {x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), vx: +b.vx.toFixed(2), vy: +b.vy.toFixed(2), vz: +b.vz.toFixed(2), onGround: b.onGround, health: g().player.health}; },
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
    const shot = async name => { await page.evaluate(() => T.frames(3)); await page.screenshot({path: `${OUT}/${name}.png`}); };
    // 1. the arena: stone floor; a pond (6 wide, 7 long, surface level with the floor) to the east; an ice patch to the west; a stone wall 16 blocks ahead
    await page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.3});
      const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body;
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      const inPond = (x, z) => x >= x0 + 4 && x <= x0 + 9 && z >= z0 - 12 && z <= z0 - 6, onIce = (x, z) => x >= x0 - 9 && x <= x0 - 4 && z >= z0 - 14 && z <= z0 - 2;
      for (let x = x0 - 12; x <= x0 + 14; x++) for (let z = z0 - 18; z <= z0 + 14; z++) {
        for (let y = y0 - 4; y < y0; y++) g.world.setBlock(x, y, z, inPond(x, z) && y >= y0 - 2 ? ID.water_8 : onIce(x, z) && y === y0 - 1 ? ID.ice : ID.stone);
        for (let y = y0; y < y0 + 14; y++) g.world.setBlock(x, y, z, 0);
      }
      for (let x = x0 - 3; x <= x0 + 3; x++) for (let y = y0; y < y0 + 12; y++) g.world.setBlock(x, y, z0 - 16, ID.stone);
      for (let x = x0 + 10; x <= x0 + 15; x++) for (let z = z0 + 8; z <= z0 + 13; z++) for (let y = y0; y < y0 + 60; y++) g.world.setBlock(x, y, z, 0);
      window.P = {x0, y0, z0};
      g.mobs.clear();
      await T.sim(1);
    });
    await shot("1-arena");
    // 2. Speed Boots: the speed after one second of walking, then of sprinting
    const speed = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, out = {};
      for (const [name, worn] of [["plain", []], ["boots", ["speed_boots"]]]) {
        T.stage([x0 + 0.5, y0, z0 + 6.5], {worn}); await T.sim(0.2);
        g.input.press("forward"); await T.sim(1); out[`${name}Walk`] = Math.abs(T.snap().vz);
        g.input.press("sprint"); await T.sim(1); out[`${name}Sprint`] = Math.abs(T.snap().vz);
        if (name === "boots") { await T.frames(2); out.queued = g.player.air.events.map(e => e.type); }
        g.input.releaseAction("forward"); g.input.releaseAction("sprint");
      }
      out.walkRatio = +(out.bootsWalk / out.plainWalk).toFixed(3); out.sprintRatio = +(out.bootsSprint / out.plainSprint).toFixed(3);
      return out;
    });
    await page.evaluate(async () => { __voxel.game.setSettings({camera: 1}); __voxel.game.input.press("forward"); await T.sim(0.4); });
    await shot("2-speed-boots");
    await page.evaluate(() => { __voxel.game.setSettings({camera: 0}); });
    // 3. Jump Boots: the peak of a jump
    const jump = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, out = {};
      for (const [name, worn] of [["plain", []], ["boots", ["jump_boots"]]]) {
        T.stage([x0 + 0.5, y0, z0 + 6.5], {worn}); await T.sim(0.3);
        g.input.press("jump"); await T.sim(0.05); g.input.releaseAction("jump");
        let peak = 0; for (let i = 0; i < 30; i++) { await T.sim(0.05); peak = Math.max(peak, T.snap().y - y0); }
        out[`${name}Peak`] = +peak.toFixed(2);
      }
      out.ratio = +(out.bootsPeak / out.plainPeak).toFixed(2);
      return out;
    });
    await page.evaluate(async () => {
      const {x0, y0, z0} = P; T.stage([x0 + 0.5, y0, z0 + 6.5], {worn: ["jump_boots"]}); __voxel.game.setSettings({camera: 1}); await T.sim(0.3);
      __voxel.game.input.press("jump"); await T.sim(0.05); __voxel.game.input.releaseAction("jump"); await T.sim(0.35);
    });
    await shot("3-jump-boots");
    await page.evaluate(() => { __voxel.game.setSettings({camera: 0}); });
    // 4. Water Walking Boots: fall onto the pond, stand, walk across, sneak to sink
    const water = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, out = {};
      T.stage([x0 + 6.5, y0 + 8, z0 - 6.5], {worn: []}); await T.sim(2.5); out.plain = T.snap();
      T.stage([x0 + 6.5, y0 + 8, z0 - 6.5], {worn: ["water_walking_boots"]}); g.setSettings({camera: 1});
      await T.sim(1.5); out.fell = T.snap(); out.events = g.player.air.events.map(e => e.type).concat([]);
      return out;
    });
    await shot("4-water-standing");
    water.walk = await page.evaluate(async () => {
      const g = __voxel.game; g.player.yaw = 0; g.input.press("forward"); await T.sim(0.5);
      return T.snap();
    });
    await shot("4b-water-walking");
    water.sneak = await page.evaluate(async () => {
      const g = __voxel.game; g.input.releaseAction("forward"); await T.sim(0.5); g.input.press("sneak"); await T.sim(1.2); g.input.releaseAction("sneak");
      return T.snap();
    });
    await page.evaluate(() => { __voxel.game.setSettings({camera: 0}); });
    // 5. Ice Skates: forward for 2.5 s on ice, then coast one second
    const skate = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, out = {};
      for (const [name, worn] of [["plain", []], ["skates", ["ice_skates"]]]) {
        T.stage([x0 - 6.5, y0, z0 - 1.5], {worn}); await T.sim(0.3);
        g.input.press("forward"); await T.sim(2.2); out[`${name}Run`] = Math.abs(T.snap().vz);
        if (name === "skates") { g.setSettings({camera: 1}); await T.sim(0.1); }
        g.input.releaseAction("forward");
        if (name === "skates") out.queued = g.player.air.events.map(e => e.type);
        await T.sim(1); out[`${name}Coast`] = Math.abs(T.snap().vz);
      }
      return out;
    });
    // re-run the skater for a picture while it moves
    await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P; T.stage([x0 - 6.5, y0, z0 - 1.5], {worn: ["ice_skates"]}); g.setSettings({camera: 1}); await T.sim(0.2);
      g.input.press("forward"); await T.sim(1.6);
    });
    await shot("5-ice-skates");
    await page.evaluate(() => { __voxel.game.setSettings({camera: 0}); __voxel.game.input.releaseAction("forward"); });
    // 6. Climbing Claws: forward and jump held against the wall
    const claws = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, out = {};
      for (const [name, worn] of [["plain", []], ["claws", ["climbing_claws"]]]) {
        T.stage([x0 + 0.5, y0, z0 - 14.5], {worn}); await T.sim(0.3);
        g.input.press("forward"); g.input.press("jump"); await T.sim(2.5);
        out[`${name}Gain`] = +(T.snap().y - y0).toFixed(2);
        if (name === "claws") { out.vy = T.snap().vy; out.queued = g.player.air.events.map(e => e.type); g.setSettings({camera: 1}); await T.sim(0.1); }
        if (name === "claws") break;
        g.input.releaseAction("forward"); g.input.releaseAction("jump");
      }
      return out;
    });
    await shot("6-climbing-claws");
    await page.evaluate(() => { const g = __voxel.game; g.setSettings({camera: 0}); g.input.releaseAction("forward"); g.input.releaseAction("jump"); });
    // 7. Umbrella: held, a fall of 40 blocks ends at 4 blocks per second and hurts nothing
    const umbrella = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, out = {};
      T.stage([x0 + 12.5, y0 + 40, z0 + 10.5], {held: "umbrella"}); g.player.pitch = -0.35; await T.sim(2);
      out.falling = T.snap();
      return out;
    });
    await shot("7-umbrella-held");
    umbrella.landed = await page.evaluate(async () => { await T.sim(12); return T.snap(); });
    umbrella.plain = await page.evaluate(async () => {
      const {x0, y0, z0} = P; T.stage([x0 + 12.5, y0 + 40, z0 + 10.5], {held: null}); await T.sim(6); return T.snap();
    });
    // 8. Jump Bottle: a second jump in the air
    const bottle = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, out = {};
      T.stage([x0 + 0.5, y0, z0 + 6.5], {held: "jump_bottle"}); await T.sim(0.3);
      g.input.press("jump"); await T.sim(0.05); g.input.releaseAction("jump");
      let peak1 = 0; for (let i = 0; i < 6; i++) { await T.sim(0.05); peak1 = Math.max(peak1, T.snap().y - y0); }
      out.before = T.snap();
      g.input.press("jump"); await T.sim(0.05); g.input.releaseAction("jump"); out.after = T.snap();
      let peak = 0; for (let i = 0; i < 30; i++) { await T.sim(0.05); peak = Math.max(peak, T.snap().y - y0); }
      out.peak = +peak.toFixed(2);
      out.events = g.player.air.events.map(e => e.type);
      return out;
    });
    // 9. Rocket Boots: a jump, then jump again and hold
    const rocket = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, out = {};
      T.stage([x0 + 0.5, y0, z0 + 6.5], {worn: ["rocket_boots"]}); g.setSettings({camera: 1}); await T.sim(0.3);
      g.input.press("jump"); await T.sim(0.05); g.input.releaseAction("jump"); await T.sim(0.3);
      g.input.press("jump"); await T.sim(0.6);
      out.mid = T.snap(); out.thrust = g.player.air.thrust; out.sparks = g.particles.count ?? null;
      return out;
    });
    await shot("9-rocket-boots");
    rocket.after = await page.evaluate(async () => {
      const g = __voxel.game; let peak = 0;
      for (let i = 0; i < 40; i++) { await T.sim(0.05); peak = Math.max(peak, T.snap().y - P.y0); }
      g.input.releaseAction("jump"); g.setSettings({camera: 0});
      return {peak: +peak.toFixed(2), cooldown: +g.player.air.rocket.cooldown.toFixed(2)};
    });
    // 9b. cost: wall time of a game step standing on the pond (the case that reads blocks every frame) with nothing worn, and with every piece worn or held
    const cost = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P, out = {}, STEPS = 300, FRAME = 1 / 60;
      for (const [name, worn, held] of [["plain", [], null], ["gear", ["water_walking_boots", "climbing_claws"], "umbrella"]]) {
        T.stage([x0 + 6.5, y0, z0 - 9.5], {worn, held}); await T.sim(0.5);
        const times = [];
        for (let round = 0; round < 3; round++) { const t0 = performance.now(); for (let i = 0; i < STEPS; i++) g.advance(FRAME); times.push((performance.now() - t0) / STEPS); }
        out[name] = +Math.min(...times).toFixed(3); // ms per game step, best of three
      }
      return out;
    });
    // 10. the Pack tooltip of the worn gear
    const pack = await page.evaluate(async () => {
      const g = __voxel.game, {x0, y0, z0} = P; T.stage([x0 + 0.5, y0, z0 + 6.5], {worn: ["rocket_boots", "climbing_claws"]}); await T.sim(0.3);
      g.input.scripted = false; return null;
    });
    await page.keyboard.press("KeyE");
    await page.waitForSelector("dialog[open] .worn-points", {timeout: PAGE_WAIT_MS});
    pack.tip = await page.evaluate(() => document.querySelector("dialog[open] .worn-points").getAttribute("aria-label"));
    await shot("10-pack-worn");
    await page.keyboard.press("Escape");
    // 11. the item list: find skates by name and the Jump Bottle by its other-game name; a creative click gives a stack
    await page.evaluate(() => { __voxel.game.player.mode = "creative"; __voxel.game.input.scripted = false; });
    await page.keyboard.press("KeyI");
    await page.waitForSelector("dialog.items-panel[open] .item-grid .slot", {timeout: PAGE_WAIT_MS});
    await page.type("dialog.items-panel input", "cloud in a bottle");
    await page.waitForFunction(() => document.querySelectorAll("dialog.items-panel .item-grid .slot").length < 4, {timeout: PAGE_WAIT_MS});
    const list = {byAlias: await page.evaluate(() => [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].map(s => s.getAttribute("aria-label")))};
    await shot("11-item-list-cloud");
    const had = await page.evaluate(() => __voxel.game.inventory.count("jump_bottle"));
    await page.evaluate(() => { document.querySelector("dialog.items-panel .item-grid .slot").click(); });
    list.creativeTook = await page.evaluate(b => __voxel.game.inventory.count("jump_bottle") - b, had);
    await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace");
    await page.type("dialog.items-panel input", "skates");
    await page.waitForFunction(() => document.querySelectorAll("dialog.items-panel .item-grid .slot").length < 4, {timeout: PAGE_WAIT_MS});
    list.byName = await page.evaluate(() => [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].map(s => s.getAttribute("aria-label")));
    await shot("11b-item-list-skates");
    const out = {speed, jump, water, skate, claws, umbrella, bottle, rocket, cost, pack, list};
    console.log("movegear", JSON.stringify(out));
    try {
      await page.evaluate(o => T.expect(o, {
        speed: Math.abs(o.speed.walkRatio - 1.3) < 0.03 && Math.abs(o.speed.sprintRatio - 1.3) < 0.03 && o.speed.queued.includes("speed_zip"),
        jump: o.jump.ratio > 1.3 && o.jump.ratio < 1.6 && o.jump.bootsPeak > 2,
        water: o.water.fell.onGround && Math.abs(o.water.fell.y - P.y0) < 0.05 && o.water.fell.health === 20 && o.water.plain.y < P.y0 - 1 && o.water.events.includes("water_land") && Math.abs(o.water.walk.y - P.y0) < 0.05 && o.water.sneak.y < P.y0 - 0.5,
        skate: o.skate.skatesRun > o.skate.plainRun * 1.3 && o.skate.skatesCoast > o.skate.skatesRun * 0.7 && o.skate.plainCoast < o.skate.plainRun * 0.4,
        claws: o.claws.clawsGain > 5 && o.claws.plainGain < 2.5 && o.claws.queued.includes("claw_grip"),
        umbrella: Math.abs(o.umbrella.falling.vy + 4) < 0.2 && o.umbrella.landed.onGround && o.umbrella.landed.health === 20 && o.umbrella.plain.health < 20,
        bottle: o.bottle.after.vy > o.bottle.before.vy + 3 && o.bottle.events.includes("air_jump"),
        rocket: o.rocket.thrust && o.rocket.mid.vy > 2 && o.rocket.after.peak > 4,
        pack: /burst of lift/.test(o.pack.tip) && /Climbs walls/.test(o.pack.tip),
        list: o.list.byAlias.includes("Item: Jump Bottle") && o.list.byName.includes("Item: Ice Skates") && o.list.creativeTook > 0,
      }, "movegear"), out);
    } catch (err) { console.log(err.message); failed++; }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
