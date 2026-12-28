// Browser check: a frame error shows a banner that survives Escape, counts repeats, copies the report, and closes only with Close. Usage: node banner.cjs <base url>
const puppeteer = require("puppeteer"), assert = require("node:assert/strict");
const BASE = process.argv[2], LOAD_MS = 900000, SETTLE_MS = 500;
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    const page = await browser.newPage();
    page.on("console", m => { if (m.type() === "error" && /hit an error|GameHidden|Test error/.test(m.text())) console.log("console.error", m.text().slice(0, 160)); });
    await page.goto(`${BASE}?seed=penguin&scripted=1&theme=dark`, {waitUntil: "load", timeout: LOAD_MS});
    await page.waitForFunction("window.__voxel && __voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud", {timeout: LOAD_MS, polling: 500});
    const fail = () => page.evaluate(() => __voxel.game.frameFailed(new TypeError("Test error: x is undefined")));
    await fail(); await sleep(SETTLE_MS);
    const banner = () => page.evaluate(() => { const b = document.querySelector(".fault-banner"); return b ? b.innerText : null; });
    assert.match(await banner(), /Test error/);
    for (let i = 0; i < 3; i++) { await page.keyboard.press("Escape"); await sleep(SETTLE_MS); }
    assert.match(await banner(), /Test error/, "Escape must not dismiss the banner");
    await fail(); await sleep(SETTLE_MS);
    assert.match(await banner(), /happened 2 times/);
    assert.equal(await page.evaluate(() => document.querySelectorAll(".fault-banner").length), 1);
    const saved = JSON.parse(await page.evaluate(() => localStorage.getItem("voxel.errorlog")));
    assert.equal(saved[0].count, 2); assert.match(saved[0].stack, /TypeError/);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".fault-text")).userSelect), "text");
    await page.evaluate(() => [...document.querySelectorAll(".fault-banner button")].find(b => b.textContent.trim() === "Close").click()); await sleep(SETTLE_MS);
    assert.equal(await banner(), null);
    console.log("banner check: ok");
  } finally { await browser.close(); }
})().catch(e => { console.error("FAILED", e.message); process.exit(1); });
