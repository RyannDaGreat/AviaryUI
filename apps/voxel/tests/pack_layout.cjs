// Regression check (owner msg 283): in the pack window the crafting panel is always to the RIGHT of the inventory panel,
// in the same row, top aligned, at every UI scale and window size, with and without crafting stations.
// For each case it asserts: crafting.left >= inventory.right, equal tops, no overlap, both inside the window (or reachable by
// the window's own horizontal scroll, which is allowed only when even the whole window width is too narrow).
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):  NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/pack_layout.cjs <url> [outDir]
// Prints one line per case (ok / FAIL with the rectangles); the exit code is the number of failures.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2] ?? "http://localhost:34417/";
const OUT = path.resolve(process.argv[3] ?? path.join(__dirname, "../../../agents/.scratchpad/invui283/shots"));
const SCALES = (process.env.SCALES ?? "1,2,3").split(",").map(Number);
const SIZES = [[1280, 720], [1600, 900], [1920, 1080], [2560, 1440], [1000, 700]];
const SCALE_KEY = "penguin-voxel-ui-scale";
const TOLERANCE = 0.5;  // sub-pixel rounding of getBoundingClientRect
const OPEN_TIMEOUT_MS = 10000, OPEN_ATTEMPTS = 5;
const SETTLE_MS = 400;
fs.mkdirSync(OUT, {recursive: true});
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0, total = 0;

/** Page-side: the inventory panel (worn + pack columns) and the crafting panel (.make-now) rectangles, and the dialog's. */
const measure = () => {
  const r = e => { const b = e.getBoundingClientRect(); return {left: b.left, right: b.right, top: b.top, bottom: b.bottom}; };
  const cols = [...document.querySelectorAll("dialog[open] .pack > .pack-col:not(.make-now)")];
  const craft = document.querySelector("dialog[open] .pack > .make-now");
  const dialog = document.querySelector("dialog[open]");
  const body = document.querySelector("dialog[open] .pack-body");
  if (!cols.length || !craft) return null;
  const rects = cols.map(r);
  return {
    inv: {left: Math.min(...rects.map(x => x.left)), right: Math.max(...rects.map(x => x.right)), top: Math.min(...rects.map(x => x.top))},
    craft: r(craft), dialog: r(dialog),
    bodyScrollsX: body.scrollWidth > body.clientWidth + 1, overflowPx: body.scrollWidth - body.clientWidth, widest: [...document.querySelectorAll("dialog[open] .body *")].map(e => [e.className && String(e.className).slice(0, 30) || e.tagName, e.getBoundingClientRect().right]).sort((a, b) => b[1] - a[1]).slice(0, 3), packScrollsX: document.querySelector("dialog[open] .pack").scrollWidth > document.querySelector("dialog[open] .pack").clientWidth + 1,
    win: {w: innerWidth, h: innerHeight},
  };
};

/** Pure function. The list of failed rules for one measurement (empty when the layout is right). */
const problems = m => {
  const out = [];
  if (!m) return ["pack panels not found"];
  if (m.craft.left < m.inv.right - TOLERANCE) out.push(`crafting.left ${m.craft.left.toFixed(1)} < inventory.right ${m.inv.right.toFixed(1)}`);
  if (Math.abs(m.craft.top - m.inv.top) > TOLERANCE) out.push(`tops differ: crafting ${m.craft.top.toFixed(1)} inventory ${m.inv.top.toFixed(1)}`);
  if (m.dialog.left < -TOLERANCE || m.dialog.right > m.win.w + TOLERANCE) out.push(`window frame outside the window (${m.dialog.left.toFixed(1)}..${m.dialog.right.toFixed(1)} of ${m.win.w})`);
  const fits = m.craft.right <= m.dialog.right + TOLERANCE;
  if (!fits && !m.bodyScrollsX && !m.packScrollsX) out.push(`crafting panel is outside the window frame (right ${m.craft.right.toFixed(1)} > ${m.dialog.right.toFixed(1)}) and nothing scrolls`);
  if (m.craft.right > m.win.w + TOLERANCE && !m.bodyScrollsX && !m.packScrollsX) out.push("crafting panel outside the window and nothing scrolls");
  return out;
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 300000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    for (const scale of SCALES) {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("console", m => { if (m.type() === "error" && !m.text().includes("403")) errors.push(m.text()); });
      await page.setViewport({width: 1280, height: 720});
      await page.evaluateOnNewDocument((k, v) => localStorage.setItem(k, v), SCALE_KEY, String(scale));
      await page.goto(`${BASE}?theme=dark&backdrop=off`, {waitUntil: "load"});
      await page.waitForFunction("window.__voxel", {timeout: 60000});
      await page.evaluate(async () => {
        const w = ms => new Promise(r => setTimeout(r, ms));
        __voxel.startWorld({name: "t", seed: "penguin", mode: "survival", time: 0.3});
        const g = __voxel.game; g.input.scripted = true;
        while (!g.world || g.loading || !g.hud) await w(100);
        await w(500);
      });
      const stationKeys = await page.evaluate(() => {
        const {blocks} = __voxel.modules.blocks, seen = new Map();
        for (const b of blocks) if (b && b.station && !seen.has(b.station)) seen.set(b.station, b.key);
        return [...seen];
      });
      const cases = process.env.FAST ? [["none", null], stationKeys[0]] : [["none", null], ...stationKeys];  // FAST=1: no station and one station
      const got = await page.evaluate(() => document.documentElement.dataset.uiScale);
      if (Number(got) !== scale) { failed++; console.log(`FAIL scale ${scale}: page says ${got}`); }
      for (const [station, key] of cases) {
        // stand next to the station block (the player's own cell is cleared first), then open the pack
        await page.evaluate(async (k) => {
          const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body, x = Math.floor(b.x) + 2, z = Math.floor(b.z), y = Math.floor(b.y);
          for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) for (const up of [0, 1]) { const id = g.world.getBlock(Math.floor(b.x) + dx, y + up, Math.floor(b.z) + dz); if (id > 0 && __voxel.modules.blocks.blocks[id].station) g.world.setBlock(Math.floor(b.x) + dx, y + up, Math.floor(b.z) + dz, 0); }
          if (k) g.world.setBlock(x, y, z, ID[k]);
          g.playTime += 1;
        }, key);
        for (const [w, h] of SIZES) {
          await page.setViewport({width: w, height: h});
          // the game ignores an open request that lands while the previous close is still settling (slow software WebGL frames): ask again until the panels exist
          for (let attempt = 0; attempt < OPEN_ATTEMPTS; attempt++) {
            await page.evaluate(() => { __voxel.game.playTime += 1; __voxel.openDialog("pack", {tab: "pack"}); });
            if (await page.waitForSelector("dialog[open] .pack > .make-now", {timeout: OPEN_TIMEOUT_MS}).then(() => true, () => false)) break;
          }
          await page.waitForSelector("dialog[open] .pack > .make-now", {timeout: OPEN_TIMEOUT_MS});
          await wait(SETTLE_MS);
          await page.evaluate(() => window.dispatchEvent(new Event("resize")));
          await wait(SETTLE_MS);
          const m = await page.evaluate(measure);
          const bad = problems(m);
          total++; if (bad.length) failed++;
          const name = `s${scale}_${w}x${h}_${station}`;
          console.log(bad.length ? "FAIL" : "ok  ", name, bad.length ? bad.join("; ") : `craft.left-inv.right=${(m.craft.left - m.inv.right).toFixed(1)}${m.bodyScrollsX || m.packScrollsX ? ` (scrolls by ${m.overflowPx}px; widest ${JSON.stringify(m.widest)})` : ""}`);
          if (station === "none" || bad.length) await page.screenshot({path: path.join(OUT, `${name}.png`)});
          await page.keyboard.press("Escape");
          await page.waitForFunction(() => !document.querySelector("dialog[open]"), {timeout: 20000});
        }
      }
      if (errors.length) { failed++; console.log("FAIL console errors at scale", scale, errors.slice(0, 5)); }
      await page.close();
    }
  } finally { await browser.close(); }
  console.log(`${total - failed} of ${total} cases ok`);
  process.exit(failed);
})();
