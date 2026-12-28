// Regression check of the trade window (Trade.svelte; owner msg "the menus for trading ... there's gotta be a better UI possible").
//  1. LAYOUT: for several traders (a small shop, a caravan, the biggest shop of the game, a gnome, a trader with long names and Armory-style credits, cave-folk jobs)
//     at three window sizes and each UI scale: the dialog stays inside the window, nothing sticks out of it sideways, no text is clipped, and no two pieces
//     (tiles, names, prices, tabs, search, purse, detail, footer buttons) intersect. The goods pane may scroll vertically.
//  2. FLOW (scale 1 only): choosing, the quantity stepper, Buy, Shift+Buy for as many as you can pay, Sell, a refused offer says why, search across tabs, arrow keys.
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):  NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/trade_window.cjs <url> [outDir]
// SCALES=1,2 limits the UI scales; ONLY=bakery,big limits the traders; SHOTS=1 saves every case. The exit code is the number of failures.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2] ?? "http://localhost:47615/";
const OUT = path.resolve(process.argv[3] ?? path.join(__dirname, "../../../agents/.scratchpad/tradeui295/shots/layout"));
const SCALES = (process.env.SCALES ?? "1,2,3").split(",").map(Number);
const SIZES = [[1280, 720], [1920, 1080], [1024, 600]];
/**
 * The shortest window each UI scale is tried in. Every dialog of the game keeps clear of the top bar AND (on both sides, it is centred) of the shortcut bar, which has
 * one line per two shortcuts and grows with the UI scale: at scale 3 in a 1280x720 window it takes about 330 px, and the dialog is left about 40 px (app-wide, the old trade
 * window too; agents/reports/tradeui295.md). hud_layout.cjs skips the same cases.
 */
const MIN_HEIGHT_OF_SCALE = {1: 0, 2: 0, 3: 1080};
const TOLERANCE = 0.5;  // sub-pixel rounding of getBoundingClientRect
const SETTLE_MS = 600;
fs.mkdirSync(OUT, {recursive: true});
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const fail = (name, lines) => { failed++; console.log("FAIL", name, "\n  " + lines.join("\n  ")); };
const pass = (name, info = "") => console.log("ok  ", name, info);

/** Page-side. Opens the window of one trader (see CASES in the page). */
const openCase = async key => {
  const g = __voxel.game, {SHOPS, tradesFor} = __voxel.modules.trades, mob = {id: 5, shop: null, body: g.player.body};
  const big = Object.entries(SHOPS).sort((a, b) => b[1].sells.length + b[1].buys.length - a[1].sells.length - a[1].buys.length)[0][0];
  const of = k => (SHOPS[k].special ? [...SHOPS[k].sells, ...SHOPS[k].buys] : g.shops.offersFor({...mob, shop: k}));
  const long = ["book_home", "book_kettle", "book_bough", "book_noonwatch", "book_mirrormere", "book_saltcellar"].map((b, i) => ({give: ["gnome_coin", 1234 + i], get: [b, 1]}));
  const cases = {
    bakery: () => ({shop: SHOPS.bakery.name, offers: of("bakery"), card: {title: "Bakery", lines: ["Now: kneading dough."]}}),
    caravan: () => ({shop: SHOPS.caravan.name, offers: of("caravan"), card: {title: "Caravan Wares", lines: ["Now: sorting the shelves."]}}),
    big: () => ({shop: SHOPS[big].name, offers: of(big), card: {title: SHOPS[big].name, lines: []}}),
    gnome: () => ({shop: null, offers: tradesFor(5), card: {title: "Gnome trader", lines: ["Now: whistling."]}}),
    long: () => ({shop: "Linking Book Shop", offers: long, card: {title: "Linking Book Shop", lines: ["A long line of speech about how the shop came to be, and who runs it, and why the books are priced as they are."]}}),
    credits: () => ({shop: "Armory", offers: [{give: ["supply_credit", 4], get: ["torch", 30]}, {give: ["supply_credit", 40000], get: ["bread", 1]}, {give: ["gnome_coin", 3], get: ["pebble", 16]}], card: {title: "Quartermaster", lines: []}}),
    folk: () => ({shop: "Trader", offers: [{give: ["gnome_coin", 0], get: ["gnome_coin", 6], tag: "Nest job"}, {give: ["copper_lump", 3], get: ["gnome_coin", 2], tag: "Request"}, {give: ["pebble", 4], get: ["torch", 1], tag: "Swap"}, {give: ["gnome_coin", 0], get: ["gnome_coin", 0], tag: "Escort"}, ...of("bakery").slice(0, 3)], card: {title: "Nell, Trader of the Glow Nook", lines: ["She waves you in.", "The camp is quiet today."]}}),
    pawn: () => ({shop: "Pawn Shop", offers: of("pawn"), card: {title: "Pawn Shop", lines: []}}),
    empty: () => ({shop: null, offers: [], card: {title: "Guard", lines: ["Keep out of the shaft."]}}),
  };
  g.emit("trade", {mob, readables: key === "folk" ? [{title: "A Short Guide", text: "x"}] : [], ...cases[key]()});
};
const CASES = ["bakery", "caravan", "big", "gnome", "long", "credits", "folk", "pawn", "empty"];

/** Page-side. Every piece of the window that must not overlap another, and the measurements the checks need. */
const measure = () => {
  const dialog = document.querySelector("dialog.trade-window[open]");
  if (!dialog) return null;
  const rect = e => { const b = e.getBoundingClientRect(); return {left: b.left, right: b.right, top: b.top, bottom: b.bottom}; };
  const pieces = [];
  const add = (name, e) => { if (e && e.getBoundingClientRect().width > 0) pieces.push({name, el: e, ...rect(e), clipped: e.tagName !== "ICONIFY-ICON" && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)}); };
  dialog.querySelectorAll(".trade-top > *").forEach((e, i) => add(`top${i} ${e.className}`, e));
  dialog.querySelectorAll(".trade-find > *").forEach((e, i) => add(`find${i}`, e));
  dialog.querySelectorAll(".trade-tabs button").forEach((e, i) => add(`tab${i} ${e.textContent.trim()}`, e));
  dialog.querySelectorAll(".trade-goods .good").forEach((t, i) => { add(`tile${i}`, t); for (const c of t.children) add(`tile${i} ${c.className || c.tagName}`, c); });
  dialog.querySelectorAll(".trade-goods > .note").forEach((e, i) => add(`goods note${i}`, e));
  dialog.querySelectorAll(".trade-detail > *").forEach((e, i) => { add(`detail${i} ${e.className || e.tagName}`, e); });
  dialog.querySelectorAll(".trade-detail .stepper > *").forEach((e, i) => add(`step${i}`, e));
  dialog.querySelectorAll("footer button").forEach((e, i) => add(`footer${i} ${e.textContent.trim()}`, e));
  const body = dialog.querySelector(".body"), panes = dialog.querySelector(".trade-panes");
  // the goods and the detail scroll in .trade-panes: what is scrolled out of its box is not on screen, and what is half in is cut at the box's edge
  for (const p of pieces) for (const scroller of [p.el.closest(".trade-panes"), body.contains(p.el) ? body : null]) { if (!scroller) continue; const box = rect(scroller); p.left = Math.max(p.left, box.left); p.right = Math.min(p.right, box.right); p.top = Math.max(p.top, box.top); p.bottom = Math.min(p.bottom, box.bottom); }
  for (let i = pieces.length - 1; i >= 0; i--) if (pieces[i].right <= pieces[i].left || pieces[i].bottom <= pieces[i].top) pieces.splice(i, 1);
  const nested = []; // pairs where one piece holds the other (a tile and its name): they overlap by design
  pieces.forEach((a, i) => pieces.forEach((b, j) => { if (i < j && (a.el.contains(b.el) || b.el.contains(a.el))) nested.push(`${i}-${j}`); }));
  for (const p of pieces) delete p.el;
  const probe = document.createElement("i"); probe.style.cssText = "position:absolute;width:var(--line-width)"; document.body.append(probe);
  const seam = probe.getBoundingClientRect().width; probe.remove();  // bordered cells share one line: Aviary overlaps neighbours by exactly this
  const banner = document.querySelector(".fault-banner .fault-text")?.textContent ?? null;  // the game's own error banner shrinks the view and means something broke
  return {banner, seam, nested, pieces, dialog: rect(dialog), body: {scrollW: body.scrollWidth, clientW: body.clientWidth, scrollH: panes.scrollHeight, clientH: panes.clientHeight, tileH: dialog.querySelector(".trade-goods .good")?.offsetHeight ?? 0},
    view: {w: innerWidth, h: innerHeight}, bars: {top: document.querySelector(".theme-toolbar")?.getBoundingClientRect().bottom ?? 0}};
};

/** Pure function. The failures of one measurement. */
const problems = m => {
  if (!m) return ["trade window not open"];
  const out = [], p = m.pieces;
  if (m.banner) out.push(`the game's error banner is showing: ${m.banner}`);
  const nested = new Set(m.nested);
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
    const a = p[i], b = p[j];
    if (nested.has(`${i}-${j}`)) continue;
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > TOLERANCE + m.seam && h > TOLERANCE) out.push(`"${a.name}" overlaps "${b.name}" by ${w.toFixed(1)}x${h.toFixed(1)}`);
  }
  for (const a of p.filter(x => x.clipped)) out.push(`"${a.name}" is clipped: its content does not fit its box`);
  const d = m.dialog;
  if (d.left < -TOLERANCE || d.right > m.view.w + TOLERANCE || d.top < -TOLERANCE || d.bottom > m.view.h + TOLERANCE) out.push(`the window sticks out of the screen (${d.left.toFixed(0)},${d.top.toFixed(0)} to ${d.right.toFixed(0)},${d.bottom.toFixed(0)} in ${m.view.w}x${m.view.h})`);
  if (d.top < m.bars.top - TOLERANCE) out.push("the window covers the top bar");
  for (const a of p) if (a.left < d.left - TOLERANCE || a.right > d.right + TOLERANCE) out.push(`"${a.name}" sticks out of the window sideways`);
  for (const a of p.filter(x => x.name.startsWith("footer") || x.name.startsWith("top"))) if (a.top < d.top - TOLERANCE || a.bottom > d.bottom + TOLERANCE) out.push(`"${a.name}" is outside the window`);
  if (m.body.clientH < m.body.tileH) out.push(`the goods pane is only ${m.body.clientH}px tall: not even one row of goods (${m.body.tileH}px) shows`);
  if (m.body.scrollW > m.body.clientW + 1) out.push(`the body scrolls sideways (${m.body.scrollW} > ${m.body.clientW})`);
  return out;
};

/** Page-side. The flow checks: returns a list of [what, ok, info]. */
const flow = async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const g = __voxel.game, {ITEM} = __voxel.modules.items, results = [], check = (what, ok, info = "") => results.push([what, !!ok, info]);
  const dlg = () => document.querySelector("dialog.trade-window[open]");
  const click = sel => { const e = dlg().querySelector(sel); if (!e) throw new Error("no " + sel); e.click(); };
  const key = (target, k, init = {}) => target.dispatchEvent(new KeyboardEvent("keydown", {key: k, bubbles: true, cancelable: true, ...init}));
  const coins = () => g.inventory.count("gnome_coin"), count = k => g.inventory.count(k);
  const tiles = () => [...dlg().querySelectorAll(".good:not(.book)")];
  const nameOfTile = t => t.querySelector(".name").textContent;
  const reopen = async k => { dlg()?.querySelector("footer button").click(); await w(900); await window.__openCase(k); while (!dlg()?.querySelector(".good")) await w(100); await w(500); };
  await reopen("bakery");
  check("window opens with Buy tab data", tiles().length > 0, `${tiles().length} tiles`);
  check("the purse shows the balance", dlg().querySelector(".purse").textContent.includes(String(coins())), dlg().querySelector(".purse").textContent.trim());
  check("a first offer is chosen", dlg().querySelector(".good.selected"), "");
  // buy 2 of the first good with the stepper
  const loaf = count("trail_loaf"), before = coins();
  click(".stepper button[aria-label=More]");
  await w(100);
  check("stepper shows 2", dlg().querySelector(".stepper input").value === "2", dlg().querySelector(".stepper input").value);
  [...dlg().querySelectorAll("footer button")].find(b => b.classList.contains("primary")).click();
  await w(200);
  check("Buy x2 pays twice and gives twice", before - coins() === 4 && count("trail_loaf") - loaf === 6, `coins ${before}->${coins()}, loaf ${loaf}->${count("trail_loaf")}`);
  // shift: as many as the player can pay
  const rest = coins();
  [...dlg().querySelectorAll("footer button")].find(b => b.classList.contains("primary")).dispatchEvent(new MouseEvent("click", {bubbles: true, shiftKey: true}));
  await w(200);
  check("Shift+Buy spends everything it can", coins() === rest % 2, `coins ${rest}->${coins()}`);
  check("a refused offer says why and Buy is off", dlg().querySelector(".trade-why") && [...dlg().querySelectorAll("footer button")].find(b => b.classList.contains("primary")).disabled, dlg().querySelector(".trade-why")?.textContent);
  // search looks through every tab
  const search = dlg().querySelector(".trade-search");
  search.value = "bread"; search.dispatchEvent(new Event("input", {bubbles: true})); await w(200);
  check("search shows matching goods of every tab", tiles().length >= 2 && tiles().every(t => /bread/i.test(nameOfTile(t))), tiles().map(nameOfTile).join(","));
  check("tabs hide while searching", !dlg().querySelector(".trade-tabs"));
  search.value = "zzzz"; search.dispatchEvent(new Event("input", {bubbles: true})); await w(200);
  check("a search with no match says so", /Nothing here matches/.test(dlg().querySelector(".trade-goods").textContent));
  search.value = ""; search.dispatchEvent(new Event("input", {bubbles: true})); await w(200);
  // keyboard
  const t0 = tiles()[0]; t0.focus(); await w(100);
  key(t0, "ArrowRight"); await w(200);
  check("ArrowRight chooses the next tile and moves focus", document.activeElement === tiles()[1] && tiles()[1].classList.contains("selected"), document.activeElement?.className);
  key(document.activeElement, "End"); await w(200);
  check("End chooses the last tile", tiles().at(-1).classList.contains("selected"));
  // sell tab
  [...dlg().querySelectorAll(".trade-tabs button")].find(b => /^Sell/.test(b.textContent.trim())).click(); await w(200);
  const sellTile = tiles().find(t => /Berries/.test(nameOfTile(t)) || !t.classList.contains("dim"));
  check("the Sell tab lists only sells", tiles().length > 0 && tiles().every(t => t.classList.contains("sell")));
  if (sellTile) {
    sellTile.click(); await w(150);
    const have = coins();
    [...dlg().querySelectorAll("footer button")].find(b => b.classList.contains("primary")).click(); await w(200);
    check("Sell pays coins", coins() > have, `coins ${have}->${coins()}`);
  }
  return results;
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 600000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    for (const scale of SCALES) {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.setViewport({width: 1280, height: 720});
      await page.evaluateOnNewDocument((k, v) => localStorage.setItem(k, v), "penguin-voxel-ui-scale", String(scale));
      await page.goto(`${BASE}?theme=dark&backdrop=off`, {waitUntil: "load"});
      await page.waitForFunction("window.__voxel", {timeout: 120000});
      await page.evaluate(async openSrc => {
        window.__openCase = eval(`(${openSrc})`);
        __voxel.startWorld({name: "t", seed: "penguin", mode: "survival", time: 0.3});
        const g = __voxel.game; g.input.scripted = true;
        while (!g.world || g.loading || !g.hud) await new Promise(r => setTimeout(r, 100));
        const {ITEM} = __voxel.modules.items;
        g.inventory.add(ITEM.gnome_coin, 7);
        for (const k of ["berries", "torch", "copper_lump", "raw_fish", "bread", "pebble"]) g.inventory.add(ITEM[k], 5);
      }, openCase.toString());
      for (const c of CASES.filter(c => !process.env.ONLY || process.env.ONLY.split(",").includes(c))) {
        for (const [w, h] of SIZES.filter(([, h]) => h >= MIN_HEIGHT_OF_SCALE[scale])) {
          await page.setViewport({width: w, height: h});
          await page.evaluate(() => window.dispatchEvent(new Event("resize")));
          await page.evaluate(k => window.__openCase(k), c);
          await page.waitForSelector("dialog.trade-window[open]", {timeout: 60000});
          await wait(SETTLE_MS);
          const name = `s${scale}_${w}x${h}_${c}`;
          const m = await page.evaluate(measure), bad = problems(m);
          if (bad.length) fail(name, bad); else pass(name, `${m.pieces.length} pieces, goods pane ${m.body.clientH}/${m.body.scrollH}`);
          if (bad.length || process.env.SHOTS) await page.screenshot({path: path.join(OUT, `${name}.png`)});
          await page.evaluate(() => document.querySelector("dialog.trade-window[open] footer button").click());  // Done; Escape is checked once, in the flow (a press at the software renderer's one frame a second races the game's pause)
          await page.waitForSelector("dialog.trade-window[open]", {hidden: true, timeout: 60000});
          await wait(SETTLE_MS);
        }
      }
      if (scale === SCALES[0] || scale === 1) {
        await page.setViewport({width: 1280, height: 720});
        for (const [what, ok, info] of await page.evaluate(flow)) { if (ok) pass(`flow: ${what}`, info); else fail(`flow: ${what}`, [info]); }
      }
      if (scale === SCALES[0] || scale === 1) {
        await page.evaluate(k => window.__openCase(k), "bakery"); await page.waitForSelector("dialog.trade-window[open] .good", {timeout: 60000}); await wait(SETTLE_MS);
        await page.keyboard.press("Escape");
        await page.waitForSelector("dialog.trade-window[open]", {hidden: true, timeout: 60000}).then(() => pass("flow: Escape closes the window"), () => fail("flow: Escape closes the window", ["still open after Escape"]));
      }
      if (errors.length) fail(`page errors at scale ${scale}`, errors.slice(0, 5));
      await page.close();
    }
  } finally { await browser.close(); }
  console.log(failed ? `${failed} failure(s)` : "all ok");
  process.exit(failed);
})();
