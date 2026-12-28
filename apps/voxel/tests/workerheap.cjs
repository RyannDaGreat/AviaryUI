// Peak heap of every worker while a world loads (CDP Runtime.getHeapUsage per worker), printed once a second, to the end or to the tab crash. world.js WORLD_WORKER_HEAP_MIB must be
// at least the biggest single worker printed here: the pool of world workers must fit the 4 GiB heap that one Chromium renderer process shares (world.js TAB_HEAP_MIB).
// Run (a BUILT page served over http; CORES sets navigator.hardwareConcurrency, so the pool size, e.g. 8):
//   cd agents/.scratchpad/tools && CORES=8 RUN_TIMEOUT=600 bash browser_slot.sh node <repo>/apps/voxel/tests/workerheap.cjs <url>/?theme=dark&backdrop=off <era> [seed]
// prints the JS heap (MiB) of the page and of every worker once a second while a world loads (CDP Runtime.getHeapUsage per worker), to the crash or the end
const puppeteer = require("puppeteer");
const [url, era, seed = "penguin"] = process.argv.slice(2);
(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const page = await browser.newPage();
  await page.setViewport({width: 960, height: 540});
  let crashed = false;
  page.on("error", e => { crashed = true; console.log("CRASH", e.message); });
  if (process.env.CORES) await page.evaluateOnNewDocument(c => Object.defineProperty(navigator, "hardwareConcurrency", {value: Number(c)}), process.env.CORES);
  await page.goto(url, {waitUntil: "load", timeout: 300000});
  await page.waitForFunction("window.__voxel && __voxel.game", {timeout: 300000});
  console.log("cores", await page.evaluate(() => navigator.hardwareConcurrency));
  page.evaluate((era, seed) => { __voxel.startWorld({name: "Soak", seed, era: Number(era), mode: "creative", time: 0.3}); }, era, seed);
  let peakWorker = 0;
  for (let i = 0; i < 40 && !crashed; i++) {
    await new Promise(r => setTimeout(r, 1000));
    const ws = page.workers();
    const sizes = await Promise.all(ws.map(w => w.client.send("Runtime.getHeapUsage").then(h => ({url: w.url().split("/").pop().slice(0, 28), mib: Math.round(h.usedSize / 1048576)}), () => ({url: "gone", mib: 0}))));
    const pageHeap = crashed ? null : await Promise.race([page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1048576)), new Promise(r => setTimeout(() => r("busy"), 3000))]);
    const world = sizes.filter(s => /^worker-|world|gen/i.test(s.url)); 
    const total = sizes.reduce((a, s) => a + s.mib, 0);
    const mx = Math.max(0, ...sizes.map(s => s.mib)); peakWorker = Math.max(peakWorker, mx);
    console.log(i, "workers", ws.length, "page", pageHeap, "sum workers", total, "max worker", mx, JSON.stringify(sizes.map(s => s.mib)));
  }
  console.log("peak single worker MiB", peakWorker, crashed ? "CRASHED" : "ok");
  await browser.close();
})();
