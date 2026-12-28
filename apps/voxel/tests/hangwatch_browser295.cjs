// Browser test of the hang watchdog (src/game/hangwatch/): the page is frozen on purpose through the ?hangtest hook; the watchdog worker must save a report, a second page (the
// reload) must show the banner with a copy button, closing it must stop it, and a freeze that recovers must be saved as recovered and not shown at start. Also measures the cost
// of one phase mark (a postMessage of a number to a worker).
// Needs a BUILT page over http. Run: cd agents/.scratchpad/tools && RUN_TIMEOUT=600 bash browser_slot.sh node <repo>/apps/voxel/tests/hangwatch_browser295.cjs http://localhost:PORT/
const puppeteer = require("puppeteer");
const assert = require("assert");

const BASE = process.argv[2] ?? "http://localhost:49320/";
/** Real milliseconds to wait after the freeze for the worker to notice (STALL_MS 5000 + one check) and save; generous because the machine is loaded. */
const NOTICE_MS = 15000;
/** How long the recovering freeze lasts (above STALL_MS so it is reported). */
const SLEEP_MS = 8000;
const MARKS_MEASURED = 200000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Opens a page with the hook and waits for the game. */
async function open(browser, query = "?hangtest=1") {
  const page = await browser.newPage();
  page.on("pageerror", e => console.log("pageerror", e.message));
  await page.goto(BASE + query, {waitUntil: "load", timeout: 600000});
  await page.waitForFunction("window.__hangTest && window.__voxel && window.__voxel.game", {timeout: 600000, polling: 500});
  return page;
}
const readReport = page => page.evaluate(() => new Promise((resolve, reject) => {
  const req = indexedDB.open("penguin-voxel-freeze", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("reports");
  req.onerror = () => reject(req.error);
  req.onsuccess = () => { const g = req.result.transaction("reports").objectStore("reports").get("last"); g.onsuccess = () => resolve(g.result ?? null); g.onerror = () => reject(g.error); };
}));
const clearReport = page => page.evaluate(() => new Promise(resolve => { const r = indexedDB.deleteDatabase("penguin-voxel-freeze"); r.onsuccess = r.onerror = r.onblocked = () => resolve(); }));

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 600000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    // 1. cost of a mark
    const probe = await browser.newPage(); await probe.goto(BASE, {waitUntil: "load", timeout: 600000});
    const cost = await probe.evaluate(n => {
      const w = new Worker(URL.createObjectURL(new Blob(["self.onmessage = () => {};"])));
      const t0 = performance.now(); for (let i = 0; i < n; i++) w.postMessage(i & 31); const ms = performance.now() - t0; w.terminate();
      return ms * 1000 / n;
    }, MARKS_MEASURED);
    console.log(`cost of one mark (postMessage of a number): ${cost.toFixed(2)} microseconds; about 25 marks a frame = ${(cost * 25).toFixed(1)} microseconds per frame`);
    await clearReport(probe);

    // 2. a freeze that never ends
    const frozen = await open(browser);
    // the loop of one system never ends, inside a frame (the audio update runs in every frame, with or without a world): the report must name that step
    frozen.evaluate(() => { const audio = __voxel.game.audio, update = audio.update.bind(audio); let n = 0; audio.update = dt => { if (++n === 3) __hangTest.freeze(); return update(dt); }; }).catch(() => "closed");
    await sleep(NOTICE_MS);
    const reader = await browser.newPage(); await reader.goto(BASE + "sounds.html", {waitUntil: "domcontentloaded", timeout: 600000}); // a light page of the same origin: reads the database without a game
    const report = await readReport(reader);
    console.log("saved report:", JSON.stringify(report).slice(0, 600));
    assert(report, "no report was saved"); assert.equal(report.recovered, false); assert(report.stalledMs >= 5000, `stalledMs ${report.stalledMs}`);
    assert(report.trail.length > 0 && report.meta.version, "report has no trail or version");
    assert.equal(report.phase, "audio", "the report names the step the page froze in");
    console.log("ok: a frozen page is reported by the worker (phase:", report.phase + ", stalled", (report.stalledMs / 1000).toFixed(1), "s)");

    // 3. the player closes the frozen tab (its worker would go on rewriting the report) and reloads: the banner
    const browserSession = await browser.target().createCDPSession();
    await browserSession.send("Target.closeTarget", {targetId: frozen.target()._targetId}); // what "Exit page" of the unresponsive dialog does
    await sleep(2000);
    const second = await browser.newPage(); await second.goto(BASE, {waitUntil: "load", timeout: 600000});
    await second.waitForSelector(".fault-banner", {timeout: 600000});
    const text = await second.$eval(".fault-banner", el => el.innerText);
    console.log("banner:", text.replace(/\n/g, " | "));
    assert(/froze in/.test(text) && /copy report/i.test(text), "banner text");
    console.log("ok: the banner names the phase and offers the report");
    await second.evaluate(() => { [...document.querySelectorAll(".fault-banner button")].find(b => b.textContent.trim().toLowerCase() === "close").click(); });
    await sleep(1000);
    const third = await open(browser, "?hangtest=1");
    await sleep(3000);
    assert.equal(await third.$(".fault-banner"), null, "the banner came again after Close");
    console.log("ok: Close stops the banner");
    await third.close();

    // 4. a freeze that recovers
    await clearReport(reader);
    const slow = await open(browser);
    await slow.evaluate(ms => { setTimeout(() => globalThis.__hangTest.sleep(ms), 100); }, SLEEP_MS);
    await sleep(SLEEP_MS + NOTICE_MS / 3);
    const slowReport = await readReport(reader);
    console.log("recovered report:", JSON.stringify(slowReport).slice(0, 300));
    assert(slowReport && slowReport.recovered === true && slowReport.stalledMs >= 5000, "a recovered freeze must be saved as recovered");
    console.log("ok: a freeze that recovers is saved as recovered");
    const fourth = await open(browser);
    await sleep(2500);
    assert.equal(await fourth.$(".fault-banner"), null, "a recovered freeze must not show a banner at start");
    console.log("ok: no banner at start for a recovered freeze");
    console.log("PASS");
  } finally { await browser.close(); }
  process.exit(0);
})().catch(err => { console.error("FAIL", err); process.exit(1); });
