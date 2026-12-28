// Spectator mode in the browser: start it from the title screen, fly through rock with a clear view, the wheel speed, no mining, no
// pickups, no harm, no hand or body, the reduced HUD, the N key, the mode button, the chat commands, a save, and the Spectator Flight demo.
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):  VOXEL_URL=http://localhost:PORT/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/spectator.cjs [outDir]
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/spectator"));
const BASE = process.env.VOXEL_URL ?? "http://localhost:49320/";
const LOAD_TIMEOUT_MS = 240000;
const STATE_TIMEOUT_MS = 30000;
const SETTLE_MS = 800;  // before a screenshot only: lets the software renderer draw the new state
/** How deep under the surface the rock check puts the eye (blocks): well inside solid stone. */
const ROCK_DEPTH = 12;
/** A frame drawn from inside rock must not be black: its mean brightness (0..255) must be above this. */
const MIN_ROCK_BRIGHTNESS = 25;
fs.mkdirSync(OUT, {recursive: true});
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const results = {};
function check(name, ok, detail = "") { results[name] = {ok: !!ok, detail}; if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, detail); }

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 300000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    const shot = async name => { await wait(SETTLE_MS); await page.screenshot({path: path.join(OUT, `${name}.png`)}); };
    const loaded = () => page.waitForFunction("window.__voxel && window.__voxel.game.world && !window.__voxel.game.loading && window.__voxel.game.hud", {timeout: LOAD_TIMEOUT_MS});
    /** Command. Runs the world `seconds` of game time with the test owning the clock. */
    const sim = seconds => page.evaluate(s => { const g = window.__voxel.game; g.manualClock = true; g.advance(s); }, seconds);
    /** Query. Mean brightness (0..255) of the game canvas, read from a screenshot of it. */
    const brightness = async name => {
      await wait(SETTLE_MS);
      const png = await (await page.$("canvas")).screenshot({path: path.join(OUT, `${name}.png`)});
      return page.evaluate(async b64 => {
        const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
        const c = new OffscreenCanvas(img.width, img.height), x = c.getContext("2d"); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, img.width, img.height).data; let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
        return sum / (d.length / 4);
      }, Buffer.from(png).toString("base64"));
    };

    // ---------- the title screen: a Spectator button next to Survival and Creative ----------
    await page.goto(`${BASE}?backdrop=off`, {waitUntil: "load"});
    await page.waitForSelector(".tile");
    const modes = await page.$$eval("[aria-label='New world'] button[aria-pressed]", list => list.map(b => b.textContent.trim()));
    check("the title offers Survival, Creative and Spectator", modes.join() === "Survival,Creative,Spectator", modes.join());
    await page.evaluate(() => [...document.querySelectorAll("[aria-label='New world'] button")].find(b => b.textContent.trim() === "Spectator").click());
    await shot("01-title-spectator");
    await page.evaluate(() => { document.querySelector("[aria-label='Seed']").value = ""; });
    await page.evaluate(() => [...document.querySelectorAll("[aria-label='New world'] button")].find(b => b.textContent.trim() === "Start").click());
    await loaded();
    await page.evaluate(() => { window.__voxel.game.input.scripted = true; });
    await page.waitForFunction(() => window.__voxel.game.hud?.mode === "spectator", {timeout: STATE_TIMEOUT_MS}).catch(() => {});
    let s = await page.evaluate(() => ({mode: window.__voxel.game.player.mode, status: document.querySelector("[aria-label='Status']")?.textContent ?? "", hotbar: !!document.querySelector(".slot-bar"), crosshair: !!document.querySelector(".crosshair"), button: document.querySelector("[aria-label='Game mode']")?.textContent}));
    check("a world started as Spectator is in spectator mode", s.mode === "spectator", JSON.stringify(s));
    check("the HUD is reduced: mode and speed, no hotbar, no crosshair", /Spectator, 11 blocks\/s/.test(s.status) && !s.hotbar && !s.crosshair, JSON.stringify(s));
    check("the top bar's mode button says Spectator", s.button === "Spectator", s.button);
    await shot("02-spectator-surface");

    // ---------- inside the rock: flies through, the view is clear, the hand and body are not drawn ----------
    const start = await page.evaluate(depth => {
      const g = window.__voxel.game, b = g.player.body, x = Math.floor(b.x), z = Math.floor(b.z);
      let y = Math.floor(b.y); while (y > g.world.minY && g.world.getBlock(x, y, z) <= 0) y--;  // the ground under the player
      g.player.teleport(x + 0.5, y - depth, z + 0.5); g.player.pitch = 0;
      return {x, y: y - depth, z, block: g.world.getBlock(x, Math.floor(y - depth + 1.6), z)};
    }, ROCK_DEPTH);
    await sim(0.5);
    s = await page.evaluate(() => { const g = window.__voxel.game; return {y: g.player.body.y, hand: g.hand.group.visible, third: g.cameraView(g.player.eye, 0, 0.016).third}; });
    check("the eye is inside a solid block and the player does not fall or get pushed out", start.block > 0 && Math.abs(s.y - start.y) < 0.01, JSON.stringify({start, s}));
    check("no hand is drawn", s.hand === false);
    const rock = await brightness("03-inside-rock");
    check("the view from inside rock is not black", rock > MIN_ROCK_BRIGHTNESS, `mean brightness ${rock.toFixed(1)}`);
    await page.evaluate(() => { const g = window.__voxel.game; g.settings.camera = 1; });
    s = await page.evaluate(() => { const g = window.__voxel.game; return g.cameraView(g.player.eye, 0, 0.016).third; });
    check("a third-person camera setting still shows the first-person view (no body to look at)", s === false);
    await page.evaluate(() => { window.__voxel.game.settings.camera = 0; });
    const z0 = await page.evaluate(() => window.__voxel.game.player.body.z);
    await page.evaluate(() => window.__voxel.game.input.press("forward"));
    await sim(2);
    await page.evaluate(() => window.__voxel.game.input.releaseAction("forward"));
    const z1 = await page.evaluate(() => window.__voxel.game.player.body.z);
    check("forward flies through the rock", z0 - z1 > 15, `z ${z0.toFixed(1)} -> ${z1.toFixed(1)}`);

    // ---------- the wheel sets the speed ----------
    const box = await (await page.$("canvas")).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 4; i++) await page.mouse.wheel({deltaY: -100});
    await sim(0.1);
    s = await page.evaluate(() => ({speed: window.__voxel.game.player.spectatorSpeed, selected: window.__voxel.game.inventory.selected}));
    check("4 wheel notches up double the speed and leave the hotbar alone", Math.abs(s.speed - 22) < 0.01 && s.selected === 0, JSON.stringify(s));
    await page.waitForFunction(() => /22 blocks\/s/.test(document.querySelector("[aria-label='Status']")?.textContent ?? ""), {timeout: STATE_TIMEOUT_MS}).catch(() => {});
    check("the HUD shows the new speed", /22 blocks\/s/.test(await page.$eval("[aria-label='Status']", e => e.textContent)));

    // ---------- no interaction: mining, placing, pickups, harm, creatures ----------
    const touch = await page.evaluate(async () => {
      const g = window.__voxel.game, {ID} = window.__voxel, b = g.player.body;
      const x = Math.floor(b.x), y = Math.floor(b.y + 1.6), z = Math.floor(b.z) - 2;
      for (let dz = 0; dz < 2; dz++) g.world.setBlock(x, y, Math.floor(b.z) - dz, 0);  // clear the eye's cell and the one ahead
      g.world.setBlock(x, y, z, ID.stone); g.player.yaw = 0; g.player.pitch = 0;
      g.inventory.add(window.__voxel.modules.items.ITEM.stone, 4); g.inventory.selected = 0; const before = g.inventory.count("stone");
      g.input.press("attack"); g.input.press("use"); g.advance(2); g.input.releaseAction("attack"); g.input.releaseAction("use");
      g.drop("stone", 3, b.x, b.y + 0.5, b.z); g.advance(2);
      const hurt = g.hurtPlayer(15, b.x + 1, b.z, 2);
      return {block: g.world.getBlock(x, y, z), stone: ID.stone, countBefore: before, countAfter: g.inventory.count("stone"), drops: g.drops.list.length, hurt, health: g.player.health, mobsSeeDead: g.mobs.ctx.player.dead, target: g.interact.target};
    });
    check("holding attack does not mine the block in front", touch.block === touch.stone, JSON.stringify(touch));
    check("right click does not place or use", touch.countAfter === touch.countBefore, JSON.stringify(touch));
    check("an item dropped on the spectator is not picked up", touch.drops >= 1 && touch.countAfter === touch.countBefore, JSON.stringify(touch));
    check("nothing hurts a spectator", touch.hurt === false && touch.health === 20, JSON.stringify(touch));
    check("creatures do not notice a spectator (they see no live player)", touch.mobsSeeDead === true);
    check("nothing is targeted (no outline)", touch.target === null);

    // ---------- N, the mode button, the chat commands ----------
    /** Command. Presses N and waits until the game has the press (a busy software-rendered frame can hold the key event back), then runs a step. */
    const pressN = async () => {
      await page.keyboard.press("KeyN");
      await page.waitForFunction(() => window.__voxel.game.input.pressed.has(window.__voxel.game.input.bindings.spectator), {timeout: STATE_TIMEOUT_MS}).catch(() => {});
      await sim(0.1);
    };
    await pressN();
    s = await page.evaluate(() => ({mode: window.__voxel.game.player.mode, y: window.__voxel.game.player.body.y}));
    check("N leaves spectator mode (to creative: the world was started as spectator)", s.mode === "creative", JSON.stringify(s));
    await pressN();
    check("N again is spectator mode", await page.evaluate(() => window.__voxel.game.player.mode) === "spectator");
    await page.waitForFunction(() => document.querySelector("[aria-label='Game mode']")?.textContent === "Spectator", {timeout: STATE_TIMEOUT_MS}).catch(() => {});
    /** Command. Clicks the mode button and waits for the mode it should give (the check below reports a miss). */
    const clickMode = async expected => {
      await page.click("[aria-label='Game mode']");
      await page.waitForFunction(m => window.__voxel.game.player.mode === m, {timeout: STATE_TIMEOUT_MS}, expected).catch(() => {});
      await sim(0.1);
      return page.evaluate(() => window.__voxel.game.player.mode);
    };
    check("the mode button steps from Spectator to Survival", await clickMode("survival") === "survival");
    const lifted = await page.evaluate(() => { const g = window.__voxel.game, b = g.player.body; return window.__voxel.modules.blocks ? g.world.getBlock(Math.floor(b.x), Math.floor(b.y + 1), Math.floor(b.z)) : -1; });
    check("leaving spectator inside rock puts the body where it fits", lifted === 0, `block at the body: ${lifted}`);
    check("Survival, Creative, Spectator in turn", await clickMode("creative") === "creative" && await clickMode("spectator") === "spectator");
    /** Command. Types one chat line. */
    const chat = async text => {
      await page.keyboard.press("KeyT");
      await page.waitForSelector(".chat.open input", {timeout: STATE_TIMEOUT_MS});
      await page.keyboard.type(text); await page.keyboard.press("Enter");
      await page.waitForFunction(() => !document.querySelector(".chat.open input"), {timeout: STATE_TIMEOUT_MS});
      await sim(0.1);
      return page.evaluate(() => window.__voxel.game.player.mode);
    };
    check("/creative leaves spectator mode", await chat("/creative") === "creative");
    check("/spectator enters it", await chat("/spectator") === "spectator");
    check("/survival leaves it", await chat("/survival") === "survival");
    check("/gamemode sp enters it", await chat("/gamemode sp") === "spectator");

    // ---------- online: another player in spectator mode is not drawn ----------
    const seen = await page.evaluate(() => {
      const g = window.__voxel.game, av = g.net.ensureAvatars(), b = g.player.body, FLAG_SPECTATOR = 512;  // net/codec.js FLAG.spectator
      av.add(77, {name: "Watcher", color: "#88aaff"});
      const now = performance.now() / 1000, pose = flags => ({x: b.x + 3, y: b.y, z: b.z, yaw: 0, pitch: 0, flags, item: 0});
      for (let i = 0; i < 4; i++) av.pose(77, pose(16), now - 1 + i * 0.25);
      av.update(0.016); const walking = av.list.get(77).model.group.visible;
      av.pose(77, pose(16 | FLAG_SPECTATOR), now);  // the same track (positions already known), now with the spectator flag
      av.update(0.016); const spectating = av.list.get(77).model.group.visible;
      av.remove(77);
      return {walking, spectating};
    });
    check("online: a player is drawn, and not while in spectator mode", seen.walking === true && seen.spectating === false, JSON.stringify(seen));

    // ---------- save ----------
    const saved = await page.evaluate(() => { const v = window.__voxel, o = v.modules.save.toSaveObject(v.game.snapshot()); return {mode: o.mode, speed: o.player.spectatorSpeed}; });
    check("a save keeps spectator mode and the speed", saved.mode === "spectator" && Math.abs(saved.speed - 22) < 0.01, JSON.stringify(saved));
    await shot("04-spectator-after");

    // ---------- the Spectator Flight demo ----------
    await page.goto(`${BASE}?demo=ghost`, {waitUntil: "load"});
    await loaded();
    await page.evaluate(() => { window.__voxel.game.input.scripted = true; });
    await sim(0.5);
    s = await page.evaluate(() => ({mode: window.__voxel.game.player.mode, name: window.__voxel.game.name}));
    check("the Spectator Flight demo starts in spectator mode", s.mode === "spectator", JSON.stringify(s));
    const demo = await brightness("05-ghost-demo");
    check("the Spectator Flight demo draws its view", demo > MIN_ROCK_BRIGHTNESS, `mean brightness ${demo.toFixed(1)}`);
    check("no page errors", errors.length === 0, errors.slice(0, 5).join(" | "));
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 1));
    console.log(failed ? `${failed} FAILED of ${Object.keys(results).length}` : `all ${Object.keys(results).length} passed`);
    process.exitCode = failed ? 1 : 0;
  }
})();
