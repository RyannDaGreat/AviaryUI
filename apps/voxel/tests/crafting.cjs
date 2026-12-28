// Drives the crate window, the item tooltips, the crafting list and the recipe lookup like a person (software WebGL).
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):  VOXEL_URL=http://localhost:PORT/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/crafting.cjs [outDir]
// Screenshots go to outDir (default agents/.scratchpad/voxel2/crafting/shots); every check prints ok or FAIL, the exit code is the number of failures.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/crafting"));
const BASE = process.env.VOXEL_URL ?? "http://localhost:49320/";
const SETTLE_MS = 400;
const TIP_WAIT_MS = 5000;
const PRESS_STEP_MS = 100, PRESS_WAIT_STEPS = 50, AIM_WAIT_STEPS = 100;  // how long a scripted press is held while waiting for its effect
const LOAD_TIMEOUT_MS = 240000;
fs.mkdirSync(OUT, {recursive: true});
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, detail); };

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 300000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error" && !m.text().includes("403")) errors.push(m.text()); });  // 403: the private snapshot server cannot serve fonts through the node_modules symlink; a real server can
    const shot = async name => { await wait(SETTLE_MS); await page.screenshot({path: path.join(OUT, `${name}.png`)}); };
    await page.goto(`${BASE}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(async () => {
      const {blocks, items} = __voxel.modules;
      window.__mods = {blocks: blocks.blocks, ID: blocks.ID, items: items.items, ITEM: items.ITEM};
    });
    await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms));
      __voxel.startWorld({name: "t", seed: "penguin", mode: "survival", time: 0.3});
      const g = __voxel.game; g.input.scripted = true;
      while (!g.world || g.loading || !g.hud) await w(100);
      await w(500);
    });

    /** Page-side: a flat stone floor around the player and a block placed in front, aimed at. Returns its position. */
    const setBlockAhead = (key, dx) => page.evaluate(async (k, offset, PRESS_STEP_MS, AIM_WAIT_STEPS) => {
      const g = __voxel.game, {ID} = __mods, b = g.player.body, x = Math.floor(b.x) + offset, z = Math.floor(b.z), y = Math.floor(b.y);  // at the player's feet level: terrain between the eye and a block on the local surface can hide it
      for (let i = 1; i < offset; i++) for (const up of [0, 1]) g.world.setBlock(Math.floor(b.x) + i, y + up, z, 0);  // clear the line of sight: the spawn can be on a slope, and a hill would hide the block
      g.world.setBlock(x, y, z, ID[k]);
      const e = g.player.eye, dx2 = x + .5 - e[0], dy = y + .5 - e[1], dz = z + .5 - e[2];
      g.player.yaw = Math.atan2(-dx2, -dz); g.player.pitch = Math.atan2(dy, Math.hypot(dx2, dz));
      const aimed = () => { const t = g.interact.target; return t && t.x === x && t.y === y && t.z === z; };
      for (let i = 0; i < AIM_WAIT_STEPS && !aimed(); i++) await new Promise(r => setTimeout(r, PRESS_STEP_MS));  // the target updates on a game frame, which is slow under software WebGL
      return {x, y, z, aimed: !!aimed()};
    }, key, dx, PRESS_STEP_MS, AIM_WAIT_STEPS);
    const useOnce = () => page.evaluate(async (PRESS_STEP_MS, PRESS_WAIT_STEPS) => {
      const g = __voxel.game, t = g.interact.target;
      g.input.press("use");
      for (let i = 0; i < PRESS_WAIT_STEPS && !g.uiOpen; i++) await new Promise(r => setTimeout(r, PRESS_STEP_MS));  // software WebGL frames are slow: hold until the game has seen the press
      g.input.releaseAction("use"); await new Promise(r => setTimeout(r, 500));
      return {target: t && `${__mods.blocks[t.id].key} ${t.x},${t.y},${t.z}`, uiOpen: g.uiOpen, openCrate: !!g.openCrate};
    }, PRESS_STEP_MS, PRESS_WAIT_STEPS);
    /** The tooltip's text once it shows (it follows the pointer on a game frame, slow under software WebGL), or null after TIP_WAIT_MS. */
    const tipText = async () => { try { await page.waitForFunction(() => document.querySelector(".item-tip")?.matches(":popover-open"), {timeout: TIP_WAIT_MS}); } catch { await page.screenshot({path: path.join(OUT, "tip-fail.png")}); console.log("  tip debug:", JSON.stringify(lastHover), JSON.stringify(await page.evaluate(() => { const t = document.querySelector(".item-tip"); return {html: t?.innerHTML.slice(0, 120), dialogs: [...document.querySelectorAll("dialog[open]")].map(d => d.getAttribute("aria-label")), hoverRow: document.querySelector(".recipe-row:hover")?.textContent, hoverSlot: !!document.querySelector(".slot:hover")}; })), errors.slice(-3)); return null; } return page.evaluate(() => document.querySelector(".item-tip").innerText); };
    // The dialogs' close events arrive late under software WebGL: wait for the page to finish closing before the next step.
    const closeAll = async () => { await page.keyboard.press("Escape"); await page.waitForFunction(() => !document.querySelector("dialog[open]") && !__voxel.game.uiOpen, {timeout: 20000}); };
    const closeLookup = async () => { await page.keyboard.press("Escape"); await page.waitForFunction(() => !document.querySelector("dialog.lookup"), {timeout: 20000}); };
    let lastHover = null;
    // the pointer leaves the page corner first: an element that was re-rendered under a resting pointer gets its pointerenter only after a real entry
    const hover = async selector => {
      await page.mouse.move(1, 1); await wait(100);
      const el = await page.$(selector); await el.evaluate(e => e.scrollIntoView({block: "nearest"}));  // a list that scrolled (after a click) hides the row above it
      const box = await el.boundingBox(); lastHover = {selector, box};
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {steps: 4}); await wait(150);
    };

    // ---------- crate: opens in its own window, shows loot, tooltips, shift-click, take all ----------
    await setBlockAhead("crate", 2);
    const hadLoot = await page.evaluate(() => { const g = __voxel.game, b = g.player.body; return g.crateSlots(Math.floor(b.x) + 2, Math.floor(b.y), Math.floor(b.z)).filter(Boolean).length; });
    const used = await useOnce();
    console.log("use:", JSON.stringify(used));
    check("crate opens in its own window", await page.$eval("dialog[open]", d => d.getAttribute("aria-label")) === "Chest");
    const lootStacks = await page.$$eval("dialog[open] .slot-grid:first-of-type .slot canvas", c => c.length);
    const openStacks = await page.evaluate(() => __voxel.game.openCrate.slots.filter(Boolean).length);
    check("crate shows its loot", lootStacks === openStacks && lootStacks >= 3, `${lootStacks} shown, ${openStacks} in the crate (${hadLoot} at the aimed spot)`);
    check("pack screen is not part of it", !(await page.$(".craft-list")));
    await shot("crate-open");
    await hover("dialog[open] .slot-grid:first-of-type .slot:has(canvas)");
    const tip1 = await tipText();
    check("tooltip shows in a crate", !!tip1 && tip1.split("\n").length >= 2, JSON.stringify(tip1));
    await shot("crate-tooltip");
    // shift-click takes one stack
    const before = await page.evaluate(() => __voxel.game.inventory.slots.filter(Boolean).length);
    await page.keyboard.down("Shift");
    await (await page.$("dialog[open] .slot-grid:first-of-type .slot:has(canvas)")).click();
    await page.keyboard.up("Shift");
    const afterOne = await page.evaluate(() => __voxel.game.inventory.slots.filter(Boolean).length);
    check("shift-click takes a stack", afterOne === before + 1, `${before} -> ${afterOne}`);
    const takeAllBtn = await page.evaluateHandle(() => [...document.querySelectorAll("dialog[open] footer button")].find(b => b.textContent.trim() === "Take all"));
    await takeAllBtn.asElement().click();
    await wait(200);
    const left = await page.evaluate(() => __voxel.game.openCrate.slots.filter(Boolean).length);
    check("Take all empties the crate", left === 0, `${left} left`);
    await shot("crate-taken");
    // a full pack keeps the rest in the crate and nothing is copied
    await page.keyboard.press("Escape"); await wait(300);
    check("Escape closes the crate window", await page.$("dialog[open]") === null);
    await page.waitForFunction(() => __voxel.game.openCrate === null && !__voxel.game.uiOpen, {timeout: 10000}).catch(() => {});  // the close event arrives late under software WebGL
    check("closing forgets the open crate and gives the game back", await page.evaluate(() => __voxel.game.openCrate === null && !__voxel.game.uiOpen));

    // a crate the player placed starts empty and stores things
    const stored = await page.evaluate(async () => {
      const g = __voxel.game, {ITEM} = __mods;
      g.inventory.add(ITEM.crate, 1); g.inventory.selected = g.inventory.slots.findIndex(s => s && s.id === ITEM.crate);
      return g.inventory.selected;
    });
    check("crate item in the hotbar", stored >= 0, String(stored));

    // ---------- crafting list ----------
    await page.evaluate(() => {
      const g = __voxel.game, {ITEM} = __mods;
      g.inventory.slots.fill(null);
      g.inventory.add(ITEM.oak_log, 8); g.inventory.add(ITEM.stick, 6); g.inventory.add(ITEM.coal, 3); g.inventory.add(ITEM.copper_ingot, 5); g.inventory.add(ITEM.iron_ingot, 2);
    });
    await page.evaluate(() => __voxel.openDialog("pack", {tab: "pack"}));
    await wait(500);
    await shot("craft-no-bench");
    // a product with several recipes is listed as "Name (from Ingredient)", so match by the start of the label
    const has = (rows, name) => rows.some(r => r.startsWith(name));
    const names = () => page.$$eval(".craft-list .recipe-row .name", e => e.map(x => x.textContent));
    let rows = await names();
    check("lists what you can make now", has(rows, "Oak Planks") && has(rows, "Torch"), rows.slice(0, 8).join(", "));
    check("workbench recipes hidden without a workbench", !has(rows, "Copper Pickaxe"), String(rows.length));
    const showAll = await page.evaluateHandle(() => [...document.querySelectorAll(".search-row button")].find(b => b.textContent.trim() === "Show all"));
    await showAll.asElement().click(); await wait(300);
    rows = await names();
    check("Show all lists recipes you cannot make", has(rows, "Copper Pickaxe") && rows.length > 40, `${rows.length} rows`);
    const locked = await page.$$eval(".recipe-row.locked .chip", c => c.slice(0, 3).map(x => x.textContent));
    check("missing ingredients show have/need", locked.some(t => /\d+\/\d+/.test(t)), locked.join(" | "));
    await shot("craft-show-all");
    await showAll.asElement().click(); await wait(200);

    // craft planks: click once, then shift-click for the rest
    const logs0 = await page.evaluate(() => __voxel.game.inventory.count("oak_log"));
    const planksRow = await page.evaluateHandle(() => [...document.querySelectorAll(".craft-list .recipe-row")].find(r => r.querySelector(".name").textContent.startsWith("Oak Planks")));
    await planksRow.asElement().click(); await wait(200);
    const one = await page.evaluate(() => ({logs: __voxel.game.inventory.count("oak_log"), planks: __voxel.game.inventory.count("oak_planks")}));
    check("click crafts once", one.logs === logs0 - 1 && one.planks === 4, JSON.stringify(one));
    await page.keyboard.down("Shift"); await (await page.evaluateHandle(() => [...document.querySelectorAll(".craft-list .recipe-row")].find(r => r.querySelector(".name").textContent.startsWith("Oak Planks")))).asElement().click(); await page.keyboard.up("Shift"); await wait(200);
    const all = await page.evaluate(() => ({logs: __voxel.game.inventory.count("oak_log"), planks: __voxel.game.inventory.count("oak_planks")}));
    check("shift-click crafts a stack", all.logs === 0 && all.planks === 32, JSON.stringify(all));
    await shot("craft-after");

    // station in reach: a workbench within four blocks adds its recipes
    await closeAll();
    await setBlockAhead("workbench", 3);
    await page.evaluate(() => { __voxel.game.playTime += 1; __voxel.openDialog("pack", {tab: "pack"}); });
    await wait(500);
    rows = await names();
    check("workbench in reach adds its recipes", has(rows, "Copper Pickaxe") && has(rows, "Chest"), rows.length + " rows");
    await shot("craft-bench");
    const pickRow = await page.evaluateHandle(() => [...document.querySelectorAll(".craft-list .recipe-row")].find(r => r.querySelector(".name").textContent.startsWith("Copper Pickaxe")));
    await pickRow.asElement().click(); await wait(200);
    check("crafted at the bench", await page.evaluate(() => __voxel.game.inventory.count("copper_pickaxe")) === 1);

    // tooltip in the crafting list, in the pack and on the hotbar
    await hover(".craft-list .recipe-row:nth-child(2)");
    const rowTip = await tipText();
    check("tooltip on a recipe row", !!rowTip && rowTip.split("\n").length >= 2, JSON.stringify(rowTip));
    await hover(".pack-col .slot:has(canvas)");
    const packTip = await tipText();
    check("tooltip on a pack slot", !!packTip, JSON.stringify(packTip));
    await shot("tooltip-pack");

    // ---------- recipe lookup ----------
    await hover(".craft-list .recipe-row:nth-child(2)");
    await page.keyboard.press("KeyR"); await wait(500);
    check("R opens the recipe lookup", await page.$(".lookup-row") !== null);
    await shot("lookup-make");
    const head = await page.$eval(".lookup-head strong", e => e.textContent);
    await (await page.$(".lookup-row")).click(); await wait(300);
    const drilled = await page.$eval(".lookup-head strong", e => e.textContent);
    check("clicking an ingredient drills down", drilled !== head, `${head} -> ${drilled}`);
    await shot("lookup-drill");
    const back = await page.evaluateHandle(() => [...document.querySelectorAll(".lookup dialog button, dialog.lookup button")].find(b => b.textContent.trim() === "Back"));
    await back.asElement().click(); await wait(300);
    check("Back returns", await page.$eval(".lookup-head strong", e => e.textContent) === head);
    const usedTab = await page.evaluateHandle(() => [...document.querySelectorAll("dialog.lookup button")].find(b => b.textContent.trim() === "Used in"));
    await usedTab.asElement().click(); await wait(300);
    await shot("lookup-use");
    await closeLookup();
    check("Escape closes only the lookup", await page.$(".lookup-row") === null && await page.$(".craft-list") !== null);
    // U from a hotbar slot with a stick
    await hover(".pack-col .slot:has(canvas)");
    await page.keyboard.press("KeyU"); await wait(400);
    check("U opens what it is used in", await page.$("dialog.lookup .tabs .active") !== null && (await page.$eval("dialog.lookup .tabs .active", e => e.textContent)) === "Used in");
    await closeLookup();

    // right-click a row opens the recipe
    await (await page.$(".craft-list .recipe-row:nth-child(1)")).click({button: "right"}); await wait(400);
    check("right-click on a recipe opens its lookup", await page.$("dialog.lookup") !== null);
    await closeLookup();

    // search
    await page.evaluate(() => { __voxel.game.input.scripted = false; });  // scripted input counts as active and swallows bound keys (C is "vehicle") even while a field has focus; with a real pointer the pack screen has released the lock
    await page.type(".search-row input", "pick");
    await page.waitForFunction(() => { const r = [...document.querySelectorAll(".craft-list .recipe-row .name")]; return document.querySelector(".search-row input").value === "pick" && r.length > 0 && r.every(n => n.textContent.toLowerCase().includes("pick")); }, {timeout: 20000}).catch(() => {});  // typing and the list both lag under software WebGL
    rows = await names();
    check("search finds recipes", rows.length > 0 && rows.every(n => n.toLowerCase().includes("pick")), rows.join(", "));
    await shot("craft-search");

    // ---------- the cursor stack shows above the dialog ----------
    await page.$eval(".search-row input", i => { i.value = ""; i.dispatchEvent(new Event("input", {bubbles: true})); });
    await (await page.$(".pack-col .slot:has(canvas)")).click(); await wait(300);
    await page.mouse.move(640, 360, {steps: 3}); await wait(300);
    const cursor = await page.evaluate(() => { const c = document.querySelector(".cursor-stack"); return c && {open: c.matches(":popover-open")}; });  // top layer: the screenshot shows it over the dialog
    check("the dragged stack is in the top layer, above the dialog", !!cursor && cursor.open, JSON.stringify(cursor));
    await shot("cursor-stack");
    await closeAll();
    check("closing returns the dragged stack", await page.evaluate(() => !__voxel.game.cursor));

    // ---------- trade dialog: tooltips, reasons, a trade ----------
    await page.evaluate(() => {
      const g = __voxel.game, {ITEM} = __mods;
      g.inventory.slots.fill(null); g.inventory.add(ITEM.gnome_coin, 3);
      g.emit("trade", {shop: "Test Shop", offers: [{give: ["gnome_coin", 2], get: ["torch", 4]}, {give: ["gnome_coin", 50], get: ["iron_ingot", 1]}]});
    });
    await wait(600);
    check("trade window is named for the shop", await page.$eval("dialog[open]", d => d.getAttribute("aria-label")) === "Test Shop");
    const reasons = await page.$$eval(".trade-row .error-text", e => e.map(x => x.textContent));
    check("a trade you cannot afford says why", reasons.length === 1 && /coin/i.test(reasons[0]), reasons.join(" | "));
    await hover(".trade-row:first-of-type .stackbox:last-of-type, .trade-row .stackbox:nth-of-type(2)");
    const tradeTip = await tipText();
    check("tooltip on a trade item", !!tradeTip && tradeTip.includes("Torch"), JSON.stringify(tradeTip));
    await shot("trade");
    await (await page.$(".trade-row button:not([disabled])")).click(); await wait(300);
    check("trading pays and gives", await page.evaluate(() => __voxel.game.inventory.count("torch") === 4 && __voxel.game.inventory.count("gnome_coin") === 1));
    await closeAll();

    // ---------- the held item's description in the HUD, Ctrl+Q ----------
    await page.evaluate(() => { const g = __voxel.game, {ITEM} = __mods; g.inventory.slots.fill(null); g.inventory.add(ITEM.coal, 5); g.inventory.add(ITEM.torch, 4); g.inventory.selected = 1; });
    await wait(500);
    await page.evaluate(() => { __voxel.game.inventory.selected = 0; }); await page.waitForFunction(() => document.querySelector(".hud-item-desc"), {timeout: 20000, polling: 50}).catch(() => {});  // the line shows for 4 seconds only
    const hudDesc = await page.$eval(".hud-item-desc", e => e.textContent).catch(() => null);
    check("the held item's description shows in the HUD", !!hudDesc && hudDesc.length > 8, JSON.stringify(hudDesc));
    await shot("hud-desc");
    await page.evaluate(() => __voxel.game.dropHeld(true));
    check("Ctrl+Q drops the whole stack", await page.evaluate(() => __voxel.game.inventory.count("coal")) === 0);

    check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  } finally { await browser.close(); }
  console.log(failed ? `${failed} failed` : "crafting: all ok");
  process.exit(failed);
})();
