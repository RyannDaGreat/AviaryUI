// Drives the Penguin Voxel interface like a person: title, demo tiles, menus, shortcuts, dialogs, save to a file and open it again.
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):  VOXEL_URL=http://localhost:PORT/ [IDS=a,b] NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/ui.cjs [outDir] [only]
// The file picker API is removed before the page loads, so saving and opening use the download and file-input fallback that a plain http address gets.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/ui"));
const ONLY = process.argv[3];
/** Address of a running Penguin Voxel (dev server or served build); set VOXEL_URL to test elsewhere. */
const BASE = process.env.VOXEL_URL ?? "http://localhost:49320/";
const DEMO_COUNT = 57; // 49 + the belt's 7 (space/demos.js) + Zombie Night
/** IDS=a,b limits the demo pass to those demo ids. */
const ONLY_IDS = process.env.IDS ? process.env.IDS.split(",") : null;
const LOAD_TIMEOUT_MS = 240000;
const SETTLE_MS = 600;  // before a screenshot only: lets the software renderer draw the new state (checks wait on conditions)
const STATE_TIMEOUT_MS = 30000;
/** Frames the game draws after a demo reports loaded, before its screenshot and check. */
const DEMO_SETTLE_FRAMES = 60;
fs.mkdirSync(OUT, {recursive: true});

const wait = ms => new Promise(r => setTimeout(r, ms));
const results = {};
let failed = 0;

/** Command. Records one named check result. */
function check(name, ok, detail = "") {
  results[name] = {ok: !!ok, detail};
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, detail);
}

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 300000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    await page.evaluateOnNewDocument(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    const client = await page.createCDPSession();
    const downloads = path.join(OUT, "downloads");
    fs.rmSync(downloads, {recursive: true, force: true}); fs.mkdirSync(downloads, {recursive: true});
    await client.send("Browser.setDownloadBehavior", {behavior: "allow", downloadPath: downloads});
    const shot = async name => { await wait(SETTLE_MS); await page.screenshot({path: path.join(OUT, `${name}.png`)}); };
    const loaded = () => page.waitForFunction("window.__voxel && window.__voxel.game.world && !window.__voxel.game.loading && window.__voxel.game.hud", {timeout: LOAD_TIMEOUT_MS});
    const clickText = async (selector, text) => {
      const handle = await page.evaluateHandle((sel, t) => [...document.querySelectorAll(sel)].find(e => e.textContent.trim().toLowerCase().includes(t.toLowerCase())), selector, text);
      const el = handle.asElement(); if (!el) throw new Error(`no ${selector} with text ${text}`);
      await el.click();
    };

    if (!ONLY || ONLY === "title") {
      await page.goto(`${BASE}?backdrop=off`, {waitUntil: "load"});
      await page.waitForSelector(".tile");
      await shot("01-title");
      const tiles = await page.$$eval(".tile .tile-name", list => list.map(e => e.textContent));
      check(`title shows ${DEMO_COUNT} demo tiles`, tiles.length === DEMO_COUNT, tiles.join(", "));
      const hubHref = await page.$eval("a[aria-label='Penguin Suite']", a => a.getAttribute("href"));
      check("hub link goes to ../", hubHref === "../", hubHref);
      const first = await page.$eval(".theme-toolbar", bar => bar.firstElementChild.getAttribute("aria-label"));
      check("hub link is the first control of the top bar", first === "Penguin Suite", first);
    }

    if (!ONLY || ONLY === "menus") {
      await page.goto(`${BASE}?backdrop=off`, {waitUntil: "load"});
      await page.waitForSelector(".tile");
      for (const name of ["World menu", "Demos menu", "Time menu", "Colour family"]) {
        await page.click(`button[aria-label='${name}']`); await page.waitForSelector(".dd-list", {timeout: STATE_TIMEOUT_MS});
        const rows = await page.$$eval(".dd-list [role=option], .dd-list li", list => list.map(e => e.textContent.trim()).filter(Boolean));
        await shot(`02-menu-${name.toLowerCase().replace(/ /g, "-")}`);
        check(`${name} opens with rows`, rows.length >= 2, rows.join(" | "));
        await page.keyboard.press("Escape"); await page.waitForFunction(() => !document.querySelector(".dd-list"), {timeout: STATE_TIMEOUT_MS});
      }
      // keyboard shortcuts on the title screen
      await page.keyboard.down("Control"); await page.keyboard.down("Shift"); await page.keyboard.press("KeyL"); await page.keyboard.up("Shift"); await page.keyboard.up("Control");
      await page.waitForFunction(() => document.documentElement.dataset.theme === "light", {timeout: STATE_TIMEOUT_MS}).catch(() => {});  // the check below reports a miss
      const theme = await page.evaluate(() => document.documentElement.dataset.theme);
      check("Ctrl+Shift+L toggles the theme", theme === "light", theme);
      await shot("03-light-title");
      await page.keyboard.down("Control"); await page.keyboard.press("KeyK"); await page.keyboard.up("Control");
      await page.waitForFunction(() => document.activeElement?.tagName === "INPUT", {timeout: STATE_TIMEOUT_MS});
      await page.keyboard.type("settings");
      await page.waitForFunction(() => document.querySelector(".command-palette .palette-row[aria-selected=true]")?.textContent.toLowerCase().includes("settings"), {timeout: STATE_TIMEOUT_MS});
      await shot("04-palette-search");
      await page.keyboard.press("Enter");
      const dialogOpen = await page.waitForSelector("dialog[open]", {timeout: STATE_TIMEOUT_MS}).catch(() => null);
      check("palette runs Settings", !!dialogOpen);
      await shot("05-settings-light");
      // a slider moves with the keyboard and the value is remembered
      await page.focus("input[type=range]"); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight");
      await page.waitForFunction(() => Object.keys(localStorage).some(k => k.includes("voxel")), {timeout: STATE_TIMEOUT_MS}).catch(() => {});
      const stored = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.includes("voxel")))));
      check("settings are stored in the browser", stored.length > 5, stored.slice(0, 120));
      await page.keyboard.press("Escape");
      // closed = the app has removed the dialog (its close event arrives a moment after the <dialog> loses [open]; a key pressed in between reopened nothing)
      check("Escape closes the dialog", await page.waitForFunction(() => !document.querySelector("dialog.modal"), {timeout: STATE_TIMEOUT_MS}).then(() => true, () => false));
      const focused = await page.evaluate(() => `${document.activeElement?.tagName}.${document.activeElement?.className}`);
      await page.keyboard.press("F1");
      check("F1 opens help", !!(await page.waitForSelector("dialog[open]", {timeout: STATE_TIMEOUT_MS}).catch(() => null)), `focus before F1: ${focused}`);
      await page.keyboard.press("Escape"); await page.waitForFunction(() => !document.querySelector("dialog.modal"), {timeout: STATE_TIMEOUT_MS});
      await page.focus("input[aria-label='Seed']");  // a text field with the focus: F-keys still work there
      await page.keyboard.press("F1");
      check("F1 opens help while a text field has the focus", !!(await page.waitForSelector("dialog[open]", {timeout: STATE_TIMEOUT_MS}).catch(() => null)));
      await shot("06-help");
      await page.keyboard.press("Escape");
    }

    if (!ONLY || ONLY === "play") {
      await page.goto(`${BASE}?backdrop=off`, {waitUntil: "load"});
      await page.waitForSelector(".tile");
      await clickText(".tile", "Fresh Start");
      await page.waitForSelector("section[aria-label='Loading']", {timeout: STATE_TIMEOUT_MS}).catch(() => {});  // a fast machine may skip past it
      await shot("07-loading");
      await loaded(); await page.waitForSelector("section[aria-label='Paused']", {timeout: STATE_TIMEOUT_MS}).catch(() => {});
      await shot("08-ready-card");
      check("a loaded world shows the click-to-play card", !!(await page.$("section[aria-label='Paused']")));
      await clickText(".tile", "Play");
      await page.waitForFunction(() => window.__voxel.game.locked || window.__voxel.game.input.lockFailed, {timeout: STATE_TIMEOUT_MS}).catch(() => {});
      await shot("09-after-play-click");
      const failure = await page.evaluate(() => window.__voxel.game.input.lockFailed || "");
      check("pointer lock reports no failure (headless Chromium grants it)", failure === "", `lockFailed="${failure}"`);
      // Ctrl+S while the pointer is not captured (paused): save to a file (download fallback). While the pointer is captured, Ctrl+S is sprint and back.
      await page.evaluate(() => { const g = window.__voxel.game; g.world.setBlock(Math.floor(g.player.body.x), Math.floor(g.player.body.y) + 3, Math.floor(g.player.body.z), 1); });
      await page.evaluate(() => document.exitPointerLock()); // headless Chromium grants the lock, so release it like Escape does
      check("releasing the pointer shows the paused card", !!(await page.waitForSelector("section[aria-label='Paused']", {timeout: STATE_TIMEOUT_MS}).catch(() => null)));
      await page.keyboard.down("Control"); await page.keyboard.press("KeyS"); await page.keyboard.up("Control");
      for (const w0 = Date.now(); Date.now() - w0 < STATE_TIMEOUT_MS && !fs.readdirSync(downloads).some(f => f.endsWith(".json")); ) await wait(100);
      const files = fs.readdirSync(downloads).filter(f => f.endsWith(".json"));
      check("Ctrl+S downloads a world file", files.length === 1, files.join(", "));
      if (files.length) {
        const saved = JSON.parse(fs.readFileSync(path.join(downloads, files[0]), "utf8"));
        check("the file holds the seed and the edits", saved.format === "penguin-voxel-world" && saved.seed === "fresh" && JSON.stringify(saved).length > 200, `format ${saved.format}, seed ${saved.seed}, ${JSON.stringify(saved).length} bytes`);
        // back to the title, then open the file
        await page.click("button[aria-label='World menu']"); await page.waitForSelector(".dd-list", {timeout: STATE_TIMEOUT_MS});
        await clickText(".dd-list li, .dd-list [role=option]", "New world"); await page.waitForSelector(".tile", {timeout: STATE_TIMEOUT_MS});
        await shot("10-title-after-new-world");
        const chooser = page.waitForFileChooser();
        await clickText("button", "Open world");
        const fc = await chooser; await fc.accept([path.join(downloads, files[0])]);
        await loaded();
        const back = await page.evaluate(() => { const g = window.__voxel.game; return {seed: g.seed, name: g.name}; });
        check("opening the file restarts the same world", back.seed === "fresh", JSON.stringify(back));
        await shot("11-opened-file");
      }
    }

    if (!ONLY || ONLY === "demos") {
      await page.goto(`${BASE}?backdrop=off`, {waitUntil: "load"});
      await page.waitForFunction("window.__voxel", {timeout: LOAD_TIMEOUT_MS});
      const ids = (await page.evaluate(() => __voxel.DEMOS.map(d => d.id))).filter(id => !ONLY_IDS || ONLY_IDS.includes(id));
      for (const id of ids) {
        await page.goto("about:blank"); // frees the previous world's renderer and workers first: the software renderer hung when 40 worlds followed each other in one page
        await page.goto(`${BASE}?demo=${id}&scripted=1&backdrop=off`, {waitUntil: "load"});
        await loaded();
        await page.evaluate(n => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), DEMO_SETTLE_FRAMES);
        const demoErrors = errors.splice(0).filter(e => !e.includes("favicon"));
        check(`demo ${id} has no page errors`, demoErrors.length === 0, demoErrors.slice(0, 3).join(" | "));
        const info = await page.evaluate(() => { const g = window.__voxel.game, b = g.player.body; return {pos: [b.x, b.y, b.z].map(v => +v.toFixed(1)), mode: g.player.mode, mobs: g.mobs.list.length, cols: g.world.progress().meshed, calls: g.renderer.gl?.info?.render?.calls}; });
        await shot(`12-demo-${id}`);
        check(`demo ${id} loads and renders`, info.cols > 20 && info.pos.every(Number.isFinite), JSON.stringify(info));
      }
    }

    check("no page errors", errors.filter(e => !e.includes("favicon")).length === 0, errors.slice(0, 3).join(" | "));
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 1));
  console.log(failed ? `${failed} FAILED` : "all passed");
  process.exit(failed ? 1 : 0);
})();
