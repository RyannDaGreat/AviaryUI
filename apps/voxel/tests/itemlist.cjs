// The item list in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/itemlist.cjs [outDir]
// Opens it with I in a survival world: every item is shown, docked at the bottom left; a search narrows it; a click opens the recipe lookup, a
// right-click the "used in" view. In creative a click puts a full stack in the pack. Timings of opening and of a search; screenshots to outDir.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/itemlist"));
fs.mkdirSync(OUT, {recursive: true});

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let failed = 0;
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    page.on("pageerror", e => { console.log("[pageerror]", e.message); failed++; });
    page.on("console", m => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 300)); });
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:49320/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(async () => {
      const g = () => __voxel.game, wait = ms => new Promise(r => setTimeout(r, ms));
      __voxel.startWorld({name: "t", seed: "penguin", mode: "survival", time: 0.3}); g().input.scripted = true;
      while (!g().world || g().loading || !g().hud) await wait(200);
      await wait(1500);
      g().input.scripted = false; // scripted keeps game input live, which takes bound keys (W, A, E, C, X) out of the search box; a real open dialog frees the pointer
    });
    const shot = name => page.screenshot({path: `${OUT}/${name}.png`});
    const out = {};
    // open with I
    let t0 = Date.now();
    await page.keyboard.press("KeyI");
    await page.waitForSelector("dialog.items-panel[open] .item-grid .slot", {timeout: 60000});
    out.openMs = Date.now() - t0;
    Object.assign(out, await page.evaluate(() => {
      const d = document.querySelector("dialog.items-panel"), box = d.getBoundingClientRect();
      return {slots: d.querySelectorAll(".item-grid .slot").length, listed: __voxel.modules.items.items.filter(x => x && !x.replacedBy).length,
        left: Math.round(box.left), bottomGap: Math.round(innerHeight - box.bottom), width: Math.round(box.width)};
    }));
    await shot("1-open");
    // search
    t0 = Date.now();
    await page.type("dialog.items-panel input", "pickaxe");
    await page.waitForFunction(() => document.querySelectorAll("dialog.items-panel .item-grid .slot").length < 40, {timeout: 30000});
    out.searchMs = Date.now() - t0;
    out.found = await page.evaluate(() => [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].map(s => s.getAttribute("aria-label")).length);
    await shot("2-search");
    // click: the recipe lookup opens over the list
    await page.click("dialog.items-panel .item-grid .slot");
    await page.waitForSelector("dialog.lookup[open]", {timeout: 30000});
    out.lookupTitle = await page.evaluate(() => document.querySelector("dialog.lookup .lookup-head strong")?.textContent);
    out.lookupMode = await page.evaluate(() => document.querySelector("dialog.lookup .theme-tab.active")?.textContent);
    await shot("3-recipe");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog.lookup[open]"), {timeout: 30000});
    // right-click: what it is used in
    await page.click("dialog.items-panel .item-grid .slot", {button: "right"});
    await page.waitForSelector("dialog.lookup[open]", {timeout: 30000});
    out.rightMode = await page.evaluate(() => document.querySelector("dialog.lookup .theme-tab.active")?.textContent);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog.lookup[open]"), {timeout: 30000});
    out.listStillOpen = await page.evaluate(() => !!document.querySelector("dialog.items-panel[open]"));
    // creative: a click takes a full stack
    await page.evaluate(() => { __voxel.game.player.mode = "creative"; });
    await page.focus("dialog.items-panel input");
    await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace");
    await page.type("dialog.items-panel input", "oak planks");
    const planks = await page.evaluate(() => `Item: ${__voxel.modules.items.items.find(d => d?.key === "oak_planks").name}`);
    await page.waitForFunction(label => [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].some(b => b.getAttribute("aria-label") === label), {timeout: 30000}, planks);
    const before = await page.evaluate(() => __voxel.game.inventory.count("oak_planks"));
    await page.evaluate(label => { [...document.querySelectorAll("dialog.items-panel .item-grid .slot")].find(b => b.getAttribute("aria-label") === label).click(); }, planks);
    out.creativeTook = await page.evaluate(b => __voxel.game.inventory.count("oak_planks") - b, before);
    await shot("4-creative");
    console.log("itemlist", JSON.stringify(out));
    const ok = {allShown: out.slots === out.listed, dockedLeft: out.left < 40, aboveBar: out.bottomGap > 20, searchNarrows: out.found > 0 && out.found < 40, recipeOpens: !!out.lookupTitle && /Made from/.test(out.lookupMode ?? ""), usedInOpens: /Used in/.test(out.rightMode ?? ""), listStaysOpen: out.listStillOpen, creativeTakes: out.creativeTook > 0};
    const bad = Object.entries(ok).filter(([, v]) => !v).map(([k]) => k);
    if (bad.length) { console.log("itemlist check failed:", bad.join(", ")); failed++; }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
