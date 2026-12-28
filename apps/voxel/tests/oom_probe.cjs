// OOM probe: opens a build (dir given), starts the sample world, and every 250 ms prints page heap, per-worker used and committed heap (CDP Runtime.getHeapUsage) and peaks; a "Page crashed" is the tab OOM.
// Usage (cwd agents/.scratchpad/tools): NODE_PATH=$PWD/node_modules bash browser_slot.sh node ../../../apps/voxel/tests/oom_probe.cjs <dist dir> [seconds=60]. The tab limit is about 4 GiB COMMITTED across the page and all its workers (world.js WORLD_WORKER_HEAP_MIB).
const puppeteer = require("puppeteer"), http = require("http"), fs = require("fs"), path = require("path");
const BUILD = path.resolve(process.argv[2]), SECONDS = Number(process.argv[3] ?? 60);
const MIME = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".opus": "audio/ogg", ".ogg": "audio/ogg"};
const server = http.createServer((q, r) => { const f = path.join(BUILD, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404).end(); return; } r.writeHead(200, {"Content-Type": MIME[path.extname(f)] ?? "application/octet-stream"}).end(d); }); });
const t0 = Date.now(), ts = () => ((Date.now() - t0) / 1000).toFixed(0) + "s";
(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const browser = await puppeteer.launch({headless: "new", dumpio: true, protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const page = await browser.newPage();
  await page.setViewport({width: 960, height: 540});
  let peakTotal = 0, crashed = false, peakSum = 0, peakWorker = 0, peakPage = 0;
  page.on("pageerror", e => console.log(ts(), "PAGEERROR", e.message.slice(0, 300)));
  page.on("error", e => { crashed = true; console.log(ts(), "CRASH", e.message, "| peaks: sum workers", Math.round(peakSum), "MB, committed", Math.round(peakTotal), "MB, one worker", Math.round(peakWorker), "MB, page", Math.round(peakPage), "MB"); });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?scripted=1&backdrop=off`, {waitUntil: "load"});
  await page.waitForFunction("window.__voxel");
  console.log(ts(), "title ready; cores", await page.evaluate(() => navigator.hardwareConcurrency), "; starting world");
  page.evaluate(() => { __voxel.startWorld({name: "census", seed: "penguin", mode: "creative"}); });
  while (!crashed && (Date.now() - t0) / 1000 < SECONDS) {
    await new Promise(r => setTimeout(r, 250));
    if (crashed) break;
    const used = [], urls = [], totals = [];
    for (const w of page.workers()) { try { const h = await Promise.race([w.client.send("Runtime.getHeapUsage"), new Promise((_, no) => setTimeout(() => no(new Error("read timed out")), 1500))]); used.push(h.usedSize / 1048576); totals.push(h.totalSize / 1048576); urls.push(w.url().split("/").pop().slice(0, 14)); } catch (e) { if (!globalThis.said) { globalThis.said = 1; console.log("worker read failed:", e.message.slice(0, 200), Object.keys(w).join(",")); } } }
    const m = await Promise.race([page.metrics(), new Promise(r => setTimeout(() => r({JSHeapUsedSize: NaN}), 2000))]);
    const sum = used.reduce((a, b) => a + b, 0), pageMb = m.JSHeapUsedSize / 1048576;
    peakSum = Math.max(peakSum, sum); peakTotal = Math.max(peakTotal, totals.reduce((a, b) => a + b, 0)); peakWorker = Math.max(peakWorker, ...used); if (Number.isFinite(pageMb)) peakPage = Math.max(peakPage, pageMb);
    const wc = totals.map((u, i) => [u, urls[i]]).filter(([, n]) => n.startsWith("worker")).map(([u]) => Math.round(u)), oc = totals.map((u, i) => [u, urls[i]]).filter(([, n]) => !n.startsWith("worker")).map(([u, n]) => n + ":" + Math.round(u));
    const world = used.map((u, i) => [u, urls[i]]).filter(([, n]) => n.startsWith("worker")).map(([u]) => Math.round(u));
    if (Math.round(sum) > 0) console.log(ts(), `committed ${Math.round(totals.reduce((a, b) => a + b, 0))} MB; page ${Math.round(pageMb)} MB, ${used.length} workers sum ${Math.round(sum)} MB max ${Math.round(Math.max(0, ...used))}, tab ${Math.round(sum + pageMb)} MB; world workers used: ${world.join(",")} | world committed: ${wc.join(",")} | others committed: ${oc.join(",")}`);
  }
  console.log(ts(), crashed ? "RESULT crashed" : "RESULT survived", "peak committed", Math.round(peakTotal), "peak sum", Math.round(peakSum), "one", Math.round(peakWorker), "page", Math.round(peakPage));
  await browser.close().catch(() => {}); server.close();
})();
