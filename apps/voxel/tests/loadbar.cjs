// Loading bars in the browser: the page's first bar (files, then the game's parts, then making the game), a world load (demo) and a
// Places trip. Samples every bar on the page every 50 ms and checks that it only goes forward, is full exactly when the wait ends,
// moves at a fairly even speed, says what is loading, keeps the measured times, and costs nothing once loaded.
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):  VOXEL_URL=http://localhost:PORT/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/loadbar.cjs [outDir]
// Needs a built page (the files part of the first bar exists only in a build).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/loadbar"));
const BASE = process.env.VOXEL_URL ?? "http://localhost:49320/";
const LOAD_TIMEOUT_MS = 240000;
/** Network speed for the first bar, bytes per second: slow enough that the files take a few seconds, as on a slow connection. */
const THROTTLE_BYTES_PER_S = 1.5e6;
/** The sampler's period (ms). */
const SAMPLE_MS = 50;
/** Evenness: the largest share of the wait the bar may spend without moving, and the least R² of a straight line through fraction over time. */
const MAX_STALL_SHARE = 0.45, MIN_LINE_FIT = 0.75;
fs.mkdirSync(OUT, {recursive: true});
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const results = {};
function check(name, ok, detail = "") { results[name] = {ok: !!ok, detail}; if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, detail); }

/**
 * Pure function. How a run of bar samples behaved: whether it only went forward, the longest still part (share of the time), and the R²
 * of a straight line through fraction over time.
 *
 * @param {{t: number, f: number}[]} s - time (ms), fraction 0..1
 * @returns {{forward: boolean, stallShare: number, fit: number, first: number, last: number}}
 *
 * @example summarize([{t: 0, f: 0}, {t: 1, f: 0.5}, {t: 2, f: 1}]) // {forward: true, stallShare: 0.5, fit: 1, first: 0, last: 1}
 */
function summarize(s) {
  let forward = true, stall = 0, since = s[0].t;
  for (let i = 1; i < s.length; i++) {
    if (s[i].f < s[i - 1].f - 1e-9) forward = false;
    if (s[i].f > s[i - 1].f + 1e-9) since = s[i].t; else stall = Math.max(stall, s[i].t - since);
  }
  const n = s.length, mt = s.reduce((a, p) => a + p.t, 0) / n, mf = s.reduce((a, p) => a + p.f, 0) / n;
  let stt = 0, sff = 0, stf = 0;
  for (const p of s) { stt += (p.t - mt) ** 2; sff += (p.f - mf) ** 2; stf += (p.t - mt) * (p.f - mf); }
  const span = s[n - 1].t - s[0].t;
  return {forward, stallShare: span > 0 ? stall / span : 0, fit: stt > 0 && sff > 0 ? stf * stf / (stt * sff) : 1, first: s[0].f, last: s[n - 1].f};
}

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 300000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    // the sampler: every bar on the page (index.html's, then App's), its fraction from the fill width, and its line
    // (on a timer, and on every change of the page, so a line shown for only a frame or two is seen too)
    await page.evaluateOnNewDocument(period => {
      window.__bars = [];
      const sample = () => {
        const bar = document.querySelector(".card .progress[role=progressbar]");
        if (!bar) return;
        const card = bar.closest(".card");
        window.__bars.push({t: performance.now(), f: parseFloat(bar.firstElementChild.style.width) / 100, title: card.querySelector("h2").textContent, line: card.querySelector(".load-line span").textContent, boot: !!bar.closest("#boot")});
      };
      setInterval(sample, period);
      new MutationObserver(sample).observe(document, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["style", "aria-valuenow"]});
    }, SAMPLE_MS);
    const client = await page.createCDPSession();
    await client.send("Network.enable");
    await client.send("Network.emulateNetworkConditions", {offline: false, latency: 40, downloadThroughput: THROTTLE_BYTES_PER_S, uploadThroughput: THROTTLE_BYTES_PER_S});
    const take = () => page.evaluate(() => { const s = window.__bars; window.__bars = []; return s; });

    // ---------- the first bar: files, parts, start ----------
    await page.goto(`${BASE}?backdrop=off`, {waitUntil: "domcontentloaded"});
    await page.waitForSelector(".tile", {timeout: LOAD_TIMEOUT_MS});
    const titleAt = await page.evaluate(() => performance.now());
    await client.send("Network.emulateNetworkConditions", {offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
    const first = await take();
    fs.writeFileSync(path.join(OUT, "first-bar.json"), JSON.stringify(first));
    const fb = first.length ? summarize(first) : null;
    check("the first bar showed (index.html before the scripts, then the app)", first.some(s => s.boot) && first.some(s => !s.boot), `${first.filter(s => s.boot).length} samples of index.html's bar, ${first.filter(s => !s.boot).length} of the app's`);
    check("the first bar only goes forward", fb?.forward, JSON.stringify(fb));
    check("the first bar says what loads", ["Loading the game files", "Loading the game parts", "Starting the game"].every(w => first.some(s => s.line.startsWith(w))), [...new Set(first.map(s => s.line.replace(/\(.*\)/, "")))].join(" | "));
    // reported, not checked: making the game is one step the bar cannot count inside (report: known gaps), so on software WebGL the
    // bar stands still for seconds there
    console.log("info", "the first bar's evenness", `longest still part ${(fb?.stallShare * 100).toFixed(0)} % of the wait, line fit R² ${fb?.fit.toFixed(2)}; ${((titleAt - first[0].t) / 1000).toFixed(1)} s`);
    const kept1 = await page.evaluate(() => JSON.parse(localStorage.getItem("voxel.loadSeconds") ?? "null"));
    check("the first bar's phase times are kept for next time", kept1 && ["files", "parts", "start"].every(k => kept1[k] > 0), JSON.stringify(kept1));

    // ---------- a world load (a demo) ----------
    await take();
    await page.evaluate(() => { const v = window.__voxel; v.startWorld(v.DEMOS.find(d => d.id === "crossing").spec); });
    await page.waitForFunction(() => { const g = window.__voxel.game; return g.world && !g.loading && g.hud && !g.hud.loading; }, {timeout: LOAD_TIMEOUT_MS});
    const readyAt = await page.evaluate(() => performance.now());
    await wait(4 * SAMPLE_MS);
    const world = (await take()).filter(s => s.title === "Loading the world");
    fs.writeFileSync(path.join(OUT, "world-bar.json"), JSON.stringify(world));
    const wb = world.length ? summarize(world) : null;
    check("the world bar showed", world.length > 3, `${world.length} samples`);
    check("the world bar only goes forward", wb?.forward, JSON.stringify(wb));
    check("the world bar says what loads, with counts", ["Making the land", "Building the blocks"].every(w => world.some(s => s.line.startsWith(w))) && world.some(s => / of (25|49)\)/.test(s.line)), [...new Set(world.map(s => s.line.replace(/\(.*\)/, "")))].join(" | "));
    check("the world bar was never full before the world was ready", world.filter(s => s.t < readyAt - 2 * SAMPLE_MS).every(s => s.f < 1), `last sample before ready: ${world.filter(s => s.t < readyAt).at(-1)?.f}`);
    check("the world bar moves fairly evenly", wb && wb.stallShare < MAX_STALL_SHARE && wb.fit > MIN_LINE_FIT, `longest still part ${(wb?.stallShare * 100).toFixed(0)} %, R² ${wb?.fit.toFixed(2)}, from ${wb?.first.toFixed(2)} to ${wb?.last.toFixed(2)} in ${((world.at(-1)?.t - world[0]?.t) / 1000).toFixed(1)} s`);
    const kept2 = await page.evaluate(() => JSON.parse(localStorage.getItem("voxel.loadSeconds") ?? "null"));
    check("the world phase times are kept", kept2 && ["generate", "mesh"].every(k => kept2[k] > 0), JSON.stringify(kept2));

    // ---------- nothing left running once loaded ----------
    const cost = await page.evaluate(() => ({hudLoad: window.__voxel.game.hud.load, bars: document.querySelectorAll(".progress[role=progressbar]").length}));
    check("once loaded the HUD carries no load phases and no bar is on the page", cost.hudLoad === null && cost.bars === 0, JSON.stringify(cost));

    // ---------- a Places trip: the same bar ----------
    await take();
    await page.evaluate(() => { window.__voxel.game.vignettes.visit("vignette:dock"); });  // a Places trip (a small quiet scene: the test keeps to light places on a shared machine)
    await page.waitForFunction(() => window.__voxel.game.loading, {timeout: LOAD_TIMEOUT_MS}).catch(err => console.log("note: the trip never showed loading:", err.message));  // checked below: no samples fails
    await page.waitForFunction(() => { const g = window.__voxel.game; return !g.loading && g.hud && !g.hud.loading; }, {timeout: LOAD_TIMEOUT_MS});
    await wait(4 * SAMPLE_MS);
    const trip = (await take()).filter(s => s.title === "Loading the world");
    check("a Places trip shows the world bar and it only goes forward", trip.length > 0 && summarize(trip).forward, `${trip.length} samples, ${[...new Set(trip.map(s => s.line.replace(/\(.*\)/, "")))].join(" | ")}`);
    await page.screenshot({path: path.join(OUT, "after-trip.png")});
    check("no page errors", errors.length === 0, errors.slice(0, 5).join(" | "));
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 1));
    console.log(failed ? `${failed} FAILED of ${Object.keys(results).length}` : `all ${Object.keys(results).length} passed`);
    process.exitCode = failed ? 1 : 0;
  }
})();
