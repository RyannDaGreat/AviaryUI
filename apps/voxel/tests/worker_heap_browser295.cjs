// The heap of a tab while a demo world loads: every isolate (the page and all workers) shares one 4 GiB heap in a Chromium renderer, and the tab dies with "V8 javascript OOM" when they
// together need more (coastercrash295: the Wooden, Inverted and Great Coaster demos with 15 world workers of 250 MiB each). Reads the --trace-gc line of every isolate, keeps the
// last committed heap of each, and fails when the sum ever passes the shared heap, or the tab crashes, or the world does not load.
// Usage (a production build served; NODE_PATH holds puppeteer; start it through agents/.scratchpad/tools/browser_slot.sh):
//   node tests/worker_heap_browser295.cjs <base url> [demo id ...]     (default: the coaster demos that crashed and the Launch Coaster)
const puppeteer = require("puppeteer");

const [BASE, ...ARGS] = process.argv.slice(2);
const DEMOS = ARGS.length ? ARGS : ["coaster_wooden", "coaster_inverted", "great_coaster", "coaster_launch"];
/** The heap all isolates of one renderer process share (MiB): v8 pointer compression cage; measured in voxel23r/cage.cjs (world.js TAB_HEAP_MIB). */
const SHARED_HEAP_MIB = 4096;
const LOAD_TIMEOUT_MS = 300000;
/** One --trace-gc line: [pid:isolate]  ms: kind  used (committed) -> used (committed) MB */
const GC_LINE = /^\[(\d+):(0x[0-9a-f]+)\]\s+\d+ ms: (?:Scavenge|Mark-Compact|Incremental Mark-Compact)[^0-9]*([\d.]+) \(([\d.]+)\) -> ([\d.]+) \(([\d.]+)\) MB/;

/** Pure function. Peak over time of the sum of every isolate's last known committed MiB. @example peakCommitted(["[1:0xa]  5 ms: Scavenge 1.0 (4.0) -> 1.0 (2.0) MB", "[1:0xb]  6 ms: Scavenge 1.0 (3.0) -> 1.0 (3.0) MB"]) // {peak: 6, isolates: 2} */
function peakCommitted(lines) {
  const last = new Map(); let peak = 0;
  for (const line of lines) {
    const m = GC_LINE.exec(line); if (!m) continue;
    last.set(m[2], Math.max(+m[4], +m[6]));
    peak = Math.max(peak, [...last.values()].reduce((a, b) => a + b, 0));
  }
  return {peak, isolates: last.size};
}

async function loadDemo(demo) {
  const browser = await puppeteer.launch({headless: "new", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--js-flags=--trace-gc"]});
  const lines = [];
  for (const stream of [browser.process().stdout, browser.process().stderr]) { let pending = ""; stream.on("data", d => { const parts = (pending + d).split("\n"); pending = parts.pop(); lines.push(...parts); }); } // the trace goes to either
  const result = {demo, problems: []};
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 640, height: 360});
    let crashed = false;
    page.on("error", e => { crashed = true; result.problems.push(`the tab crashed: ${e.message}`); });
    page.on("pageerror", e => result.problems.push(`pageerror: ${e.message.slice(0, 200)}`));
    await page.goto(`${BASE}?demo=${demo}&scripted=1&theme=dark`, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
    const t0 = Date.now();
    while (!crashed && Date.now() - t0 < LOAD_TIMEOUT_MS) {
      try { await page.waitForFunction("window.__voxel && __voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud", {timeout: 2000, polling: 500}); result.loadSeconds = Math.round((Date.now() - t0) / 1000); break; } catch (e) { /* not loaded yet: asked again until the timeout */ }
    }
    if (!crashed && result.loadSeconds === undefined) result.problems.push("the world did not load in time");
    result.workers = await page.evaluate(() => __voxel?.game?.world?.pool?.length ?? null).catch(() => null);
  } finally { await browser.close().catch(e => result.problems.push(`closing the browser: ${e.message}`)); }
  const {peak, isolates} = peakCommitted(lines);
  Object.assign(result, {peakCommittedMiB: Math.round(peak), isolates});
  if (peak > SHARED_HEAP_MIB) result.problems.push(`the isolates held ${Math.round(peak)} MiB together, past the ${SHARED_HEAP_MIB} MiB they share`);
  return result;
}

(async () => {
  let failed = 0;
  for (const demo of DEMOS) { const r = await loadDemo(demo); if (r.problems.length) failed++; console.log("RESULT", JSON.stringify(r)); }
  console.log(failed ? `${failed} demo(s) with problems` : "all demos loaded within the shared heap");
  process.exit(failed ? 1 : 0);
})();
