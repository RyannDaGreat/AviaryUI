// Boards every coaster demo the way a player does, in the real game (software WebGL, one browser): stands on the station deck, aims at the car, the rails (overhead on the inverted
// coaster), the deck's edge, the gate post, then presses the real use button (input.press("use") and a game step, so the whole right-click chain of Interact runs). Records whether the
// click boarded, the one-line message and the label under the crosshair. Then boards the car and rides to the end station (no derail, no NaN, no stall, 0 page errors).
// Usage (a production build served; NODE_PATH holds puppeteer; start it through agents/.scratchpad/tools/browser_slot.sh):
//   node tests/coaster_board_browser295.cjs <base url> <shot dir> [target ...]       target: "demo:<demo id>" or "place:<Places row id>"
// With no target: the wooden, inverted and great coaster demos and the park, and the Places row of the inverted coaster. Prints one RESULT JSON line per target; exits 1 on a failure.
const puppeteer = require("puppeteer");
const path = require("path");

const [BASE, SHOTS, ...ARGS] = process.argv.slice(2);
const TARGETS = ARGS.length ? ARGS : ["demo:coaster_wooden", "demo:coaster_inverted", "demo:great_coaster", "demo:coaster_park", "place:coaster:inverted"];
const PROTOCOL_TIMEOUT_MS = 3600000, LOAD_TIMEOUT_MS = 900000, LOAD_REPORT_MS = 30000;
/** Game seconds per evaluate call (one advance each), and the longest ride (game seconds per block of track). */
const CHUNK_S = 5, ADVANCE_S = 1, GIVE_UP_S_PER_BLOCK = 0.5;
/** Blocks along the track from its start where the visitor stands (inside the 12 block station, as the demos' start). */
const STAND_ALONG = 2;
/** The prompt screenshot is taken from here (blocks along the track from its start): the car, at the stop 6 blocks along, is then a few blocks away, not filling the view. */
const SHOT_ALONG = 0.3;
/** BASELINE=1: only the click scenarios, no prompt shot and no ride: for a build from before the waiting car (the owner's bug, reproduced on the old code). */
const BASELINE = process.env.BASELINE === "1";
const WORLD_READY = "window.__voxel && __voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud";

/** In-page, async: stands the world still, finds the coaster's station, waits for its waiting car, stands the visitor on the deck. Returns the geometry or {error}. */
const PREP = async (placeId, CLICK_SRC) => {
  const g = __voxel.game, p = g.player, tick = () => new Promise(r => setTimeout(r, 0));
  g.manualClock = true; g.input.scripted = true;
  const settle = async seconds => { for (let t = 0; t < seconds; t += 0.25) { g.advance(0.25); await tick(); } };
  if (placeId) { window.__visited = await g.vignettes.visit(placeId, {bestTime: true}); while (!g.world || g.loading || !g.hud) await new Promise(r => setTimeout(r, 200)); await settle(2); }
  const stationTrack = () => [...g.rails.net.splines.values()].find(t => t.zones.some(z => z.kind === "station" && z.park));
  let track = null;
  for (let i = 0; i < 120 && !(track = stationTrack()); i++) await settle(1);
  if (!track) return {error: "no coaster with a station loaded", visited: window.__visited, at: [p.body.x, p.body.y, p.body.z].map(v => Math.round(v)), splines: g.rails.net.splines.size, plans: g.park.coasters.nearPlans(p.body.x, p.body.z, 400).length, loaded: g.park.coasters.loaded.size};
  for (let i = 0; i < 20 && !g.rails.parked?.some(e => e.waiting); i++) await settle(1);
  window.__st = {id: track.id}; window.__click = CLICK_SRC;
  return {track: track.id, hang: track.flags.hang ?? 0, waiting: g.rails.parked?.filter(e => e.waiting).length ?? "no waiting cars in this build", trainState: g.rails.trainState?.(), from: {x: p.body.x, y: p.body.y, z: p.body.z}};
};

/** In-page, async: one scenario. `kind` says where to aim. Returns {boarded, message, prompt, ...}. */
const CLICK = async (kind, holdBlock, standing) => {
  const g = __voxel.game, p = g.player, tick = () => new Promise(r => setTimeout(r, 0)), I = g.interact;
  if (g.rails.riding) g.rails.dismount();
  const settle = async seconds => { for (let t = 0; t < seconds; t += 0.25) { g.advance(0.25); await tick(); } };
  const track = g.rails.net.splines.get(window.__st.id), zone = track.zones.find(z => z.kind === "station" && z.park), stop = zone.stop;
  const frame = {p: [0, 0, 0], t: [0, 0, -1], u: [0, 1, 0], k: [0, 0, 0]}, at = s => { const f = {p: [0, 0, 0], t: [0, 0, -1], u: [0, 1, 0], k: [0, 0, 0]}; track.sample(s, f); return f; };
  const f0 = at(standing.along), f1 = at(stop), hang = track.flags.hang ?? 0, side = [-f1.t[2], 0, f1.t[0]];
  p.teleport(f0.p[0], Math.floor(f0.p[1] - 0.25), f0.p[2]); // the deck's top: feet on it
  g.inventory.slots[0] = holdBlock ? {id: __voxel.ID.oak_planks, n: 5} : null; g.inventory.selected = 0;
  await settle(1.5); // a waiting car again, the view settled
  const car = g.rails.parked?.find(e => e.waiting)?.cart, cf = car?.frame ?? f1;
  const add = (a, b, k) => a.map((v, i) => v + b[i] * k), eye = () => p.eye;
  let aimPt;
  if (kind === "car") aimPt = add(cf.p, cf.u, 0.45);
  else if (kind === "rails_ahead") { const f = at(stop + 4); aimPt = add(f.p, f.u, hang); }
  else if (kind === "rails_overhead") aimPt = add(cf.p, cf.u, hang || 0.3);
  else if (kind === "rails_behind") { const f = at(0.3); aimPt = add(f.p, f.u, hang); } // behind the visitor: not through the car
  else if (kind === "deck_edge") { const f = at(stop - 2); aimPt = [Math.floor(f.p[0] + side[0] * 2) + 0.5, Math.floor(f.p[1] - 0.25), Math.floor(f.p[2] + side[2] * 2) + 0.5]; } // within a block's reach (5) of the deck
  else if (kind === "gate_post") { const f = at(0), s2 = [-f.t[2], 0, f.t[0]]; aimPt = [Math.floor(f.p[0] + s2[0] * 3) + 0.5, Math.floor(f.p[1] - 0.25) + 3.5, Math.floor(f.p[2] + s2[2] * 3) + 0.5]; }
  else if (kind === "sky") aimPt = add(eye(), hang ? side : f1.t, 50).map((v, i) => i === 1 ? eye()[1] + 40 : v); // up and away from the gate and the overhead rails
  else if (kind === "far_car") { p.teleport(f1.p[0] + side[0] * 14, Math.floor(f1.p[1] - 0.25), f1.p[2] + side[2] * 14); aimPt = add(cf.p, cf.u, 0.45); }
  else throw new Error("unknown aim " + kind);
  const e = eye(), d = [aimPt[0] - e[0], aimPt[1] - e[1], aimPt[2] - e[2]], len = Math.hypot(...d);
  p.yaw = Math.atan2(-d[0], -d[2]); p.pitch = Math.asin(d[1] / len);
  g.advance(0.05); await tick(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const a = g.rails.aimAt(I.target, I.held, p); window.__aim = a && {kind: a.kind, part: a.part, s: a.s && +a.s.toFixed(1), t: a.t && +a.t.toFixed(2)};
  const prompt = g.vignettes.hint ?? "", target = I.target ? {id: I.target.id, t: +I.target.t.toFixed(2)} : null;
  window.__prompt = prompt;
  g.toast = null;
  g.input.press("use"); g.advance(0.05); g.input.releaseAction("use"); await tick(); // released at once: a held use button repeats with a block in hand
  const boarded = g.rails.riding, message = g.toast?.text ?? "";
  const out = {kind, holdBlock, boarded, message, prompt, target, aim: window.__aim, dist: +len.toFixed(1), eyeAboveStop: +(e[1] - f1.p[1]).toFixed(2)};
  if (boarded && window.__keepRide) return out;
  if (boarded) { g.rails.dismount(); await settle(1.5); }
  return out;
};

/** In-page, async: boards the car with the real click, then rides until the end station. One chunk of CHUNK_S seconds per call; `start` boards first. */
const RIDE_CHUNK = async (start, chunk, advance, standing) => {
  const g = __voxel.game, p = g.player, tick = () => new Promise(r => setTimeout(r, 0));
  const out = {done: false, problems: []};
  if (start) { window.__keepRide = true; const r = await window.__click("car", false, standing); window.__keepRide = false; out.boardClick = r; if (!r.boarded) { out.problems.push("the click on the car did not board"); out.done = true; return out; } window.__R = {top: 0, slow: 0, left: false}; }
  for (let t = 0; t < chunk && !out.done; t += advance) {
    g.advance(advance); await tick();
    const ride = g.rails.ride;
    if (!ride) { out.problems.push("the rider is no longer in the cart (derailed or thrown)"); out.done = true; break; }
    const c = ride.cart, f = c.frame, cam = g.renderer.camera.position;
    const nums = [c.s, c.v, ...f.p, ...f.t, ...f.u, p.yaw, p.pitch, p.body.x, p.body.y, p.body.z, cam.x, cam.y, cam.z];
    if (!nums.every(Number.isFinite)) { out.problems.push("NaN in cart, player or camera"); out.done = true; break; }
    if (c.derailed) { out.problems.push("derailed"); out.done = true; break; }
    const R = window.__R;
    R.slow = !c.station && Math.abs(c.v) < 1.5 ? R.slow + advance : 0;
    if (R.slow > 3) { out.problems.push(`stalled on ${c.track.id} at s=${c.s.toFixed(0)}`); out.done = true; break; }
    R.left = R.left || !c.station;
    out.v = c.v; out.track = c.track.id; out.s = c.s;
    if (R.left && c.station && (!c.station.zone.park || c.track.flags.circuit)) { out.done = true; out.finished = true; } // the end station (a circuit: back in the first one)
  }
  return out;
};

const stamp = (() => { const t0 = Date.now(); return () => ((Date.now() - t0) / 1000).toFixed(0).padStart(5) + "s"; })();

/** Command. One target in its own page. Returns the result object. */
async function boardTarget(browser, target) {
  const [kind, id] = [target.slice(0, target.indexOf(":")), target.slice(target.indexOf(":") + 1)], safe = id.replace(/[^a-z0-9_]+/gi, "_");
  const page = await browser.newPage(), errors = [], result = {target, ok: false, problems: [], clicks: []};
  await page.setViewport({width: 960, height: 540});
  page.on("pageerror", e => errors.push(`pageerror: ${e.message.slice(0, 300)}`));
  page.on("console", m => { if (m.type() === "error" || m.text().includes("ERROR:")) errors.push(`console: ${m.text().slice(0, 300)}`); });
  page.on("error", e => errors.push(`PAGE CRASHED: ${e.message}`));
  page.on("response", r => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url().slice(0, 200)}`); });
  try {
    const url = kind === "demo" ? `${BASE}?demo=${id}&scripted=1&theme=dark` : `${BASE}?scripted=1&theme=dark&backdrop=off`;
    await page.goto(url, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
    if (kind === "place") {
      await page.waitForFunction("window.__voxel", {timeout: LOAD_TIMEOUT_MS});
      await page.evaluate(() => __voxel.startWorld({name: "board295", seed: "penguin", mode: "creative", time: 0.4, player: {x: 0, y: 80, z: 0, yaw: 0, pitch: 0}}));
    }
    const loadStart = Date.now();
    for (;;) {
      try { await page.waitForFunction(WORLD_READY, {timeout: LOAD_REPORT_MS, polling: 500}); break; }
      catch (e) {
        if (errors.some(m => m.startsWith("PAGE CRASHED"))) throw new Error("the tab crashed while the world was loading");
        if (Date.now() - loadStart > LOAD_TIMEOUT_MS) throw new Error("the world did not load in time");
        console.log(stamp(), target, "loading");
      }
    }
    result.loadSeconds = Math.round((Date.now() - loadStart) / 1000);
    const prep = await page.evaluate(`(${PREP})(${JSON.stringify(kind === "place" ? id : null)}, ${CLICK})`);
    if (prep.error) { result.problems.push(`${prep.error}: ${JSON.stringify(prep)}`); return result; }
    Object.assign(result, {prep});
    console.log(stamp(), target, "ready", JSON.stringify(prep));
    const standing = {along: STAND_ALONG}, park = prep.track.startsWith("coaster@");
    if (kind === "place") { // the Places visitor is not on the deck: the click on the car from where they stand says to walk up, if it is far
      const first = await page.evaluate(`(async () => { const g = __voxel.game, p = g.player, t = g.rails.net.splines.get(window.__st.id), f = {p: [0,0,0], t: [0,0,-1], u: [0,1,0], k: [0,0,0]}; t.sample(6, f); const d = Math.hypot(p.body.x - f.p[0], p.body.y - f.p[1], p.body.z - f.p[2]); return {distanceToCar: +d.toFixed(1)}; })()`);
      result.visitorStart = first;
    }
    // The park's coaster has no deck: its station is a platform over the ground, so a visitor teleported onto the rails' height falls under it and the platform is in the way of every
    // line of sight. Its scenarios are the three that do not depend on that (the car, the rails ahead and overhead, and the far hint).
    const scenarios = park ? [["car", false], ["rails_ahead", false], ["rails_overhead", false], ["far_car", false]]
      : [["car", false], ["rails_ahead", false], ["rails_overhead", false], ["deck_edge", false], ["gate_post", false], ["car", true], ["rails_behind", true], ["far_car", false], ["sky", false]];
    for (const [aim, block] of scenarios) {
      const r = await page.evaluate(`(${CLICK})(${JSON.stringify(aim)}, ${block}, ${JSON.stringify(standing)})`);
      result.clicks.push(r);
      const want = aim === "sky" ? "nothing" : aim === "far_car" ? "info" : block && aim !== "car" ? "put away" : "board";
      const ok = want === "board" ? r.boarded : want === "nothing" ? !r.boarded || r.target !== null /* a block of the station's own (a brace, the gate) in the line of sight boards, as designed */ : want === "info" ? true : /* far_car: the terrain may be in the way at 14 blocks, so only reported (tests/coaster_board295.mjs checks the far hint) */ !r.boarded && /Put your block away/.test(r.message);
      console.log(stamp(), target, ok ? "ok  " : "FAIL", aim, block ? "(block in hand)" : "", `boarded=${r.boarded}`, `message="${r.message}"`, `prompt="${r.prompt}"`, `dist=${r.dist}`);
      if (!ok) result.problems.push(`${aim}${block ? " with a block" : ""}: wanted ${want}, got boarded=${r.boarded} message="${r.message}"`);
    }
    if (BASELINE) return result; // the old build has no waiting car to shoot or to ride from
    // the prompt screenshot: aim at the car, let a frame draw, shoot
    await page.evaluate(`(async () => { window.__keepRide = false; await window.__click("car", false, ${JSON.stringify(standing)}); })()`);
    await page.evaluate(`(async () => { const SHOT_ALONG = ${SHOT_ALONG}; const g = __voxel.game, p = g.player, tr = g.rails.net.splines.get(window.__st.id), f0 = {p: [0, 0, 0], t: [0, 0, -1], u: [0, 1, 0], k: [0, 0, 0]}; tr.sample(SHOT_ALONG, f0); p.teleport(f0.p[0], Math.floor(f0.p[1] - 0.25), f0.p[2]); const c = g.rails.parked.find(e => e.waiting).cart.frame, e = p.eye, a = [c.p[0] + c.u[0] * 0.45, c.p[1] + c.u[1] * 0.45, c.p[2] + c.u[2] * 0.45], d = [a[0]-e[0], a[1]-e[1], a[2]-e[2]], l = Math.hypot(...d); p.yaw = Math.atan2(-d[0], -d[2]); p.pitch = Math.asin(d[1]/l); for (let i = 0; i < 3; i++) { g.advance(0.05); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); } })()`);
    result.shot = path.join(SHOTS, `board_${safe}_prompt.png`);
    await page.screenshot({path: result.shot});
    // the ride: the real click on the car, then to the end
    let game = 0, start = true, length = 1000;
    for (;;) {
      const r = await page.evaluate(`(${RIDE_CHUNK})(${start}, ${CHUNK_S}, ${ADVANCE_S}, ${JSON.stringify(standing)})`);
      start = false; game += CHUNK_S;
      console.log(stamp(), target, `ride ${game}s`, r.track ?? "", r.s !== undefined ? `s ${r.s.toFixed(0)} v ${r.v.toFixed(1)}` : "", r.problems.join("; "));
      result.problems.push(...r.problems);
      if (r.done) { result.finished = !!r.finished; break; }
      if (game > length * GIVE_UP_S_PER_BLOCK) { result.problems.push(`no end station after ${game} game seconds`); break; }
    }
    result.rideGameSeconds = game;
    if (result.finished === false && !result.problems.length) result.problems.push("ended without reaching the station");
  } catch (e) {
    result.problems.push(`script: ${e.message.slice(0, 300)}`);
  } finally {
    result.errors = errors;
    result.ok = !result.problems.length && !errors.length;
    await page.close().catch(e => result.problems.push(`closing the page: ${e.message.slice(0, 100)}`));
  }
  return result;
}

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let failed = 0;
  try {
    for (const target of TARGETS) {
      const r = await boardTarget(browser, target);
      if (!r.ok) failed++;
      console.log("RESULT", JSON.stringify(r));
    }
  } finally { await browser.close(); }
  console.log(failed ? `${failed} target(s) with problems` : "all targets ok");
  process.exit(failed ? 1 : 0);
})();
