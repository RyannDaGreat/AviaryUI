// Rides every roller coaster in the real game (software WebGL, one browser, game-time stepping): from its station to the end station (the park's circuit: one lap).
// Usage (a dev server of apps/voxel running; NODE_PATH holds puppeteer; start it through agents/.scratchpad/tools/browser_slot.sh):
//   node tests/coaster_ride_browser295.cjs <base url> [target ...]
// Serve a production build (vite build) of the game, not the dev server: the dev server answers hundreds of module requests per worker and the browser refuses some (ERR_INSUFFICIENT_RESOURCES), which fails workers and the ride with them.
// A target is "demo:<demo id>" (the demo's own start) or "place:<Places row id>" (the world's Places menu, found and visited from the demo-free sample world).
// With no target it rides every coaster demo and every coaster Places row. Prints one JSON line per target (RESULT ...) and exits 1 when any ride has a problem.
// Checks per ride: page crash, pageerror, console error, NaN in the cart, camera or player, a derailed or dismounted cart, a stall, the player or camera far from the cart, the
// lap time against the track length, and the JS heap before and after the lap (after a forced garbage collection).
const puppeteer = require("puppeteer");

const [BASE, ...ARGS] = process.argv.slice(2);
const DEMOS = ["coaster_wooden", "coaster_inverted", "coaster_launch", "great_coaster", "wild_coaster", "hyper_coaster", "extreme_coaster", "sky_coaster", "hell_coaster", "coaster_park"];
const PLACES = ["coaster:ridge", "coaster:wild", "coaster:sky", "coaster:hyper", "coaster:extreme", "coaster:wooden", "coaster:inverted", "coaster:launch", "coaster:hell", "themepark"];
const TARGETS = ARGS.length ? ARGS : [...DEMOS.map(d => `demo:${d}`), ...PLACES.map(p => `place:${p}`)];
const PROTOCOL_TIMEOUT_MS = 3600000, LOAD_TIMEOUT_MS = 900000, LOAD_REPORT_MS = 30000;
/** Game seconds per evaluate call, and per advance inside it (the game's own largest step is 0.05; one second of game time per yield: the segment loader scans every 0.25 s of game time inside it, and the page gets a turn between). */
const CHUNK_S = 5, ADVANCE_S = 1;
/** A ride that lasts this many game seconds per block of track is given up (a mean speed under 2 blocks per second is stuck, not slow). */
const GIVE_UP_S_PER_BLOCK = 0.5;
/** The player (and the camera) may be this far (blocks) from the cart's position: the rider sits in it. */
const MAX_RIDER_OFFSET = 4;
/** Heap growth over one lap (bytes) worth a flag; a lap that grows more than this after a garbage collection is a leak suspect (a flag, not a failure). */
const HEAP_FLAG_BYTES = 150e6;

/** In-page: waits for the world, and (for a place) visits it. Returns a string for the log. */
const WORLD_READY = "window.__voxel && __voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud";

/** In-page, async: stands the world still (manual clock), finds the coaster the player is at, boards its start station. Returns {name, length, ...} or {error}. */
const BOARD = async (placeId) => {
  const g = __voxel.game, p = g.player, tick = () => new Promise(r => setTimeout(r, 0));
  g.manualClock = true; g.input.scripted = true;
  const settle = async seconds => { for (let t = 0; t < seconds; t += 0.25) { g.advance(0.25); await tick(); } };
  const ready = async () => { while (!g.world || g.loading || !g.hud) await new Promise(r => setTimeout(r, 200)); };
  if (placeId) {
    const said = await g.vignettes.visit(placeId, {bestTime: true});
    await ready(); await settle(2);
    window.__visited = said;
  }
  await settle(3);
  const b = p.body;
  if (placeId === "themepark") {
    for (let i = 0; i < 60 && ![...g.park.parks.values()].length; i++) await settle(1);
    const park = [...g.park.parks.values()][0];
    if (!park) return {error: `no park loaded near ${b.x.toFixed(0)},${b.z.toFixed(0)}`};
    const track = park.track, zone = track.zoneAt(6, "station");
    g.rails.board(track, 6, p);
    window.__ride = {kind: "park", track, length: track.length, offset: () => 0, endAlong: null, zone};
    return {name: "park", length: track.length};
  }
  let plan = null;
  for (let i = 0; i < 90 && !plan; i++) {
    plan = g.park.coasters.nearPlans(b.x, b.z, 200).sort((a, c) => Math.hypot(a.coaster.course.P[0] - b.x, a.coaster.course.P[2] - b.z) - Math.hypot(c.coaster.course.P[0] - b.x, c.coaster.course.P[2] - b.z))[0]; // the course whose first rail sample (the station) is nearest
    if (!plan) await settle(1);
  }
  if (!plan) return {error: `no coaster plan near ${b.x.toFixed(0)},${b.z.toFixed(0)}`};
  const id = plan.coaster.id, key = `${id}#0`;
  for (let i = 0; i < 60 && !g.park.coasters.loaded.has(key); i++) await settle(1);
  const seg = g.park.coasters.loaded.get(key);
  if (!seg) return {error: `segment 0 of ${id} never loaded`};
  const {course, ranges} = plan.coaster, endStation = course.zones.filter(z => z.kind === "station").at(-1);
  g.rails.board(seg.track, 6, p);
  window.__ride = {kind: "great", id, style: plan.coaster.style, length: plan.coaster.length, offset: track => ranges[Number(track.id.split("#")[1])][0] * course.h, endAlong: endStation.from};
  return {name: `${plan.coaster.style} ${id}`, length: plan.coaster.length};
};

/** In-page, async: advances the game CHUNK_S seconds with the cart riding and returns what was seen. */
const STEP = async (chunk, advance, maxOffset) => {
  const g = __voxel.game, p = g.player, R = window.__ride, tick = () => new Promise(r => setTimeout(r, 0));
  const out = {done: false, problems: [], samples: []};
  for (let t = 0; t < chunk && !out.done; t += advance) {
    g.advance(advance); await tick();
    if (t + advance >= chunk) await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const ride = g.rails.ride;
    if (!ride) { out.problems.push("the rider is no longer in the cart (derailed or thrown)"); out.done = true; break; }
    const c = ride.cart, f = c.frame, cam = g.renderer.camera.position, along = R.offset(c.track) + c.s, drawn = t + advance >= chunk; // the camera moves when a frame is drawn: judged at the end of each chunk, after two drawn frames
    const nums = [c.s, c.v, ...f.p, ...f.t, ...f.u, c.gForce.vertical, c.gForce.lateral, p.yaw, p.pitch, p.body.x, p.body.y, p.body.z, cam.x, cam.y, cam.z, g.rails.roll];
    if (!nums.every(Number.isFinite)) { out.problems.push("NaN in cart, player or camera"); out.done = true; break; }
    if (c.derailed) { out.problems.push("derailed"); out.done = true; break; }
    const offset = Math.hypot(cam.x - f.p[0], cam.y - f.p[1], cam.z - f.p[2]), body = Math.hypot(p.body.x - f.p[0], p.body.y - f.p[1], p.body.z - f.p[2]);
    if ((drawn && offset > maxOffset) || body > maxOffset) { out.problems.push(`camera ${offset.toFixed(1)} / player ${body.toFixed(1)} blocks from the cart`); out.done = true; break; }
    out.along = along; out.v = c.v; out.gv = c.gForce.vertical; out.y = f.p[1]; out.station = !!c.station; out.track = c.track.id;
    out.top = Math.max(R.top ?? 0, Math.abs(c.v)); R.top = out.top;
    R.slow = !c.station && Math.abs(c.v) < 1.5 ? (R.slow ?? 0) + advance : 0;
    if (R.slow > 3) { out.problems.push(`stalled on ${c.track.id} at ${along.toFixed(0)} blocks`); out.done = true; break; }
    R.left = R.left || (!c.station && along > 20); // park: left the station once
    if (R.kind === "great" && c.station && along >= R.endAlong) { out.done = true; out.finished = true; }
    if (R.kind === "park" && R.left && c.station) { out.done = true; out.finished = true; }
  }
  return out;
};

const stamp = (() => { const t0 = Date.now(); return () => ((Date.now() - t0) / 1000).toFixed(0).padStart(5) + "s"; })();

/** Command. One target in its own page and browser tab. Returns the result object. */
async function rideTarget(browser, target) {
  const [kind, id] = [target.slice(0, target.indexOf(":")), target.slice(target.indexOf(":") + 1)];
  const page = await browser.newPage(), errors = [];
  await page.setViewport({width: 640, height: 360});
  page.on("pageerror", e => errors.push(`pageerror: ${e.message.slice(0, 300)}`));
  page.on("console", m => { if (m.type() === "error" || m.text().includes("ERROR:")) errors.push(`console: ${m.text().slice(0, 300)}`); });
  page.on("error", e => errors.push(`PAGE CRASHED: ${e.message}`));
  page.on("response", r => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url().slice(0, 200)}`); });
  page.on("requestfailed", r => errors.push(`request failed: ${r.url().slice(0, 200)} ${r.failure()?.errorText}`));
  page.on("workercreated", w => w.url() && console.log(stamp(), target, "worker", w.url().split("/").pop().split("?")[0]));
  const result = {target, ok: false, problems: [], flags: []};
  try {
    const url = kind === "demo" ? `${BASE}?demo=${id}&scripted=1&theme=dark` : `${BASE}?scripted=1&theme=dark&backdrop=off`;
    await page.goto(url, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
    if (kind === "place") {
      await page.waitForFunction("window.__voxel", {timeout: LOAD_TIMEOUT_MS});
      await page.evaluate(() => __voxel.startWorld({name: "coaster295", seed: "penguin", mode: "creative", time: 0.4, player: {x: 0, y: 80, z: 0, yaw: 0, pitch: 0}}));
    }
    const loadStart = Date.now();
    for (;;) { // wait for the world, saying how far the loading bar is (a slow load is a finding too)
      try { await page.waitForFunction(WORLD_READY, {timeout: LOAD_REPORT_MS, polling: 500}); break; }
      catch (e) {
        if (errors.some(m => m.startsWith("PAGE CRASHED"))) throw new Error("the tab crashed while the world was loading"); // a crashed tab answers nothing, so say so at once
        if (Date.now() - loadStart > LOAD_TIMEOUT_MS) throw new Error("the world did not load in time");
        console.log(stamp(), target, "loading:", (await page.evaluate(() => document.body.innerText.match(/Loading[^%]*%/s)?.[0] ?? "").replace(/\n+/g, " ")));
      }
    }
    result.loadSeconds = Math.round((Date.now() - loadStart) / 1000);
    await page.evaluate(() => new Promise(r => setTimeout(r, 1500)));
    await page.evaluate(() => { if (window.gc) gc(); });
    const heap0 = (await page.metrics()).JSHeapUsedSize;
    const boarded = await page.evaluate(`(${BOARD})(${JSON.stringify(kind === "place" ? id : null)})`);
    if (boarded.error) { result.problems.push(boarded.error); return result; }
    Object.assign(result, boarded);
    console.log(stamp(), target, "boarded", boarded.name, `${boarded.length.toFixed(0)} blocks`);
    let game = 0, last, limit = boarded.length * GIVE_UP_S_PER_BLOCK, top = 0;
    for (;;) {
      const r = await page.evaluate(`(${STEP})(${CHUNK_S}, ${ADVANCE_S}, ${MAX_RIDER_OFFSET})`);
      game += CHUNK_S; last = r; top = Math.max(top, r.top ?? 0);
      console.log(stamp(), target, `game ${game}s`, r.along !== undefined ? `along ${r.along.toFixed(0)} v ${r.v.toFixed(1)} y ${r.y.toFixed(0)} gv ${r.gv.toFixed(2)} ${r.station ? "station" : ""}` : "", r.problems.join("; "));
      result.problems.push(...r.problems);
      if (r.done) { result.finished = !!r.finished; break; }
      if (game > limit) { result.problems.push(`no end station after ${game} game seconds (${boarded.length.toFixed(0)} blocks)`); break; }
    }
    result.lapSeconds = game; result.top = +top.toFixed(1);
    await page.evaluate(() => { if (window.gc) gc(); });
    const heap1 = (await page.metrics()).JSHeapUsedSize;
    result.heapMB = [Math.round(heap0 / 1e6), Math.round(heap1 / 1e6)];
    if (heap1 - heap0 > HEAP_FLAG_BYTES) result.flags.push(`heap grew ${Math.round((heap1 - heap0) / 1e6)} MB over the lap`);
    if (result.finished === false && !result.problems.length) result.problems.push("ended without reaching the station");
  } catch (e) {
    result.problems.push(`script: ${e.message.slice(0, 300)}`);
  } finally {
    result.errors = errors;
    result.ok = !result.problems.length && !errors.length;
    await page.close().catch(e => result.problems.push(`closing the page: ${e.message.slice(0, 100)}`)); // a crashed tab cannot be closed cleanly: said, not hidden
  }
  return result;
}

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--js-flags=--expose-gc"]});
  let failed = 0;
  try {
    for (const target of TARGETS) {
      const r = await rideTarget(browser, target);
      if (!r.ok) failed++;
      console.log("RESULT", JSON.stringify(r));
    }
  } finally { await browser.close(); }
  console.log(failed ? `${failed} ride(s) with problems` : "all rides ok");
  process.exit(failed ? 1 : 0);
})();
