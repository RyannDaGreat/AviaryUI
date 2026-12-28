// The crash mark in a real page (src/game/crashguard.js): (1) a demo that loads and closes leaves no mark and no fault, (2) after a REAL tab crash (CDP Page.crash) the same tab's next world
// starts with half the workers and the page shows the words, (3) a normal reload afterwards is clean again. Serve a production build.
//   node tests/crashguard_browser295.cjs <base url> [demo id]     (default: front)
const puppeteer = require("puppeteer");
const [BASE, DEMO = "front"] = process.argv.slice(2);
const KEY = "voxel.world-session", LOAD_TIMEOUT_MS = 300000;
const READY = "window.__voxel && __voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud";

(async () => {
  const browser = await puppeteer.launch({headless: "new", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const problems = [], check = (cond, text) => { console.log(cond ? "ok  " : "FAIL", text); if (!cond) problems.push(text); };
  const page = await browser.newPage(); await page.setViewport({width: 640, height: 360});
  const url = `${BASE}?demo=${DEMO}&scripted=1&theme=dark`;
  const state = () => page.evaluate(KEY => ({mark: sessionStorage.getItem(KEY), workers: __voxel.game.world.pool.length, fault: document.body.innerText.includes("ran out of memory")}), KEY);
  try {
    await page.goto(url, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS}); await page.waitForFunction(READY, {timeout: LOAD_TIMEOUT_MS, polling: 500});
    let s = await state(); const full = s.workers;
    check(s.mark === JSON.stringify({workers: full}) && !s.fault, `first load: mark written for ${full} workers, no fault`);
    const client = await page.createCDPSession();
    page.on("error", () => {}); // the crash is the point
    await client.send("Page.crash").catch(() => {});
    await new Promise(r => setTimeout(r, 3000));
    await page.goto(url, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS}); await page.waitForFunction(READY, {timeout: LOAD_TIMEOUT_MS, polling: 500});
    s = await state();
    check(s.workers === Math.max(1, Math.floor(full / 2)) && s.fault, `after a tab crash: ${s.workers} workers (of ${full}) and the words are on the page`);
    await page.reload({waitUntil: "load", timeout: LOAD_TIMEOUT_MS}); await page.waitForFunction(READY, {timeout: LOAD_TIMEOUT_MS, polling: 500});
    s = await state();
    check(s.workers === full && !s.fault, `after a normal reload: ${s.workers} workers again and no words`);
  } catch (e) { problems.push(`script: ${e.message.slice(0, 300)}`); console.log("FAIL", e.message); }
  await browser.close();
  console.log(problems.length ? `${problems.length} problem(s)` : "crash guard ok"); process.exit(problems.length ? 1 : 0);
})();
