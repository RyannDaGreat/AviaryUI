// Browser test of the Tardis as a same-world portal: a scripted trip in and out of the box of the demo world. Asserts that the loading bar never shows, that no white overlay lasts over MAX_WHITE_MS, that
// no Age is linked (world id unchanged), that the trip in ends inside the interior region and the trip out ends in front of the box door. Stills: the door from outside, the doorway from inside looking out.
// Replaces tardis_enter_browser295.cjs (that one waited for a world switch and a loading bar, which no longer exist). Needs the DEV server.
//
// Run: cd agents/.scratchpad/tools && RUN_TIMEOUT=900 bash browser_slot.sh node ../../../apps/voxel/tests/tardis_portal_browser295.cjs <dev url> <outdir>
// Exit code 1 when a check fails.
const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");
const [BASE, OUT] = process.argv.slice(2);
const LOAD_MS = 900000, POLL_MS = 500, WALK_MS = 180000, MAX_WHITE_MS = 300, DOOR_REACH = 4, START_AHEAD = 5, SETTLE_MS = 4000, ROOM_AHEAD = 3, STILL_AHEAD = 6, STILL_PITCH = 0.25, OPEN_STILL_AHEAD = 3.5, OPEN_STILL_PITCH = 0.1, HANG_MS = 240000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);
let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; log(ok ? "ok  " : "FAIL", name, info); };

(async () => {
  fs.mkdirSync(OUT, {recursive: true});
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 1800000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const page = await browser.newPage();
  await page.setViewport({width: 960, height: 540});
  page.on("pageerror", e => log("pageerror", e.message.slice(0, 300), (e.stack || "").split("\n").slice(1, 7).join(" | ").slice(0, 900)));
  await page.goto(`${BASE}?demo=tardis&scripted=1&theme=dark`, {waitUntil: "load", timeout: LOAD_MS});
  await page.waitForFunction("window.__voxel && __voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud", {timeout: LOAD_MS, polling: 500});
  const shot = async name => { await page.evaluate(() => { for (const b of document.querySelectorAll("button")) if (/dismiss/i.test(b.textContent) || (/^close$/i.test(b.textContent.trim()) && /worker|stopped answering/i.test(b.parentElement?.parentElement?.textContent ?? b.parentElement?.textContent ?? ""))) b.click(); }); /* clicks the notes and the worker-health banner only: closing a menu would pause the game */ await sleep(1500); await page.screenshot({path: path.join(OUT, name + ".png")}); log("still", name); };
  /**
   * Command (in the page). One sample: the loading flags, whether a light overlay covers the screen (found by walking the DOM: document.elementsFromPoint hangs the page for minutes right after a door pass under software GL), where the
   * player is, and the door. `k` is the interior the player stands in, or -1.
   */
  const sample = () => page.evaluate(() => {
    const g = __voxel.game, b = g.player.body, W = innerWidth, H = innerHeight;
    const light = [...document.querySelectorAll("body *")].some(e => {
      if (e.tagName === "CANVAS") return false;
      const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.5) return false;
      const rgb = cs.backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0], r = e.getBoundingClientRect();
      return (rgb[3] ?? 1) > 0.5 && rgb[0] > 220 && rgb[1] > 220 && rgb[2] > 220 && r.width >= W * 0.9 && r.height >= H * 0.9;
    });
    const door = [...g.tardis.doors.values()][0];
    return {t: Math.round(performance.now()), loading: !!g.loading, linking: !!g.ages.linking, world: g.ages.id, bar: [...document.querySelectorAll("[role=progressbar]")].some(e => e.offsetParent !== null), fade: !!document.querySelector(".age-fade.on"), white: light,
      x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), k: g.tardis.interior ? g.tardis.interior.k : -1, door: door ? +door.p.toFixed(2) : null, pair: !!g.tardis.open, live: g.live, why: `seat=${!!g.player.seat} locked=${!!g.player.locked} dead=${g.player.dead} mode=${g.player.mode} ui=${!!g.uiOpen} act=${g.input.active()} fwd=${g.input.isDown("forward")} fly=${!!g.player.flying} gnd=${b.onGround} vy=${b.vy.toFixed(2)} yaw=${g.player.yaw.toFixed(2)} ahead=${[1, 2].flatMap(dz => [0, 1, 2].map(y => g.world.getBlock(Math.floor(b.x), Math.floor(b.y) + y, Math.floor(b.z) - dz))).join(",")} amb=${JSON.stringify({ref: g.soundscape.refine({wind: 0.5, water: 0.1, lava: 0, cave: 0, night: 0.6, rain: 0}), wa: !!g.weather?.active, wl: g.weather?.local, bio: g.biome()?.key, d: g.soundscape.env?.description, sea: g.soundscape.scene.sea, rs: g.soundscape.rainSmooth, t: g.timeOfDay, ly: g.world.terrain?.surfaceY ? g.world.terrain.surfaceY(Math.floor(b.x), Math.floor(b.z)) : "none", top: g.world.topY(Math.floor(b.x), Math.floor(b.z)), lt: g.world.getLight(Math.floor(b.x), Math.floor(b.y + 1), Math.floor(b.z))})} here=${[0, 1, 2].map(y => g.world.getBlock(Math.floor(b.x), Math.floor(b.y) + y, Math.floor(b.z))).join(",")}`, vz: +b.vz.toFixed(2), holes: !!b.holes,
      near: g.mobs.list.filter(m => Math.hypot(m.body.x - b.x, m.body.z - b.z) < 3).map(m => `${m.kind}@${(m.body.x - b.x).toFixed(1)},${(m.body.z - b.z).toFixed(1)}`).join(" ")}; // near: creatures within 3 blocks (they can block a walk)
  });
  const walk = on => page.evaluate(on => { const i = __voxel.game.input; if (on) i.press("forward"); else i.down.delete(i.bindings.forward); }, on);
  const put = (x, y, z, yaw, pitch = 0) => page.evaluate((x, y, z, yaw, pitch) => { const g = __voxel.game; g.player.teleport(x, y, z); g.player.yaw = yaw; g.player.pitch = pitch; }, x, y, z, yaw, pitch);
  const box = await page.evaluate(() => [...__voxel.game.tardis.boxes.values()][0]);
  const door0 = await page.evaluate(b => { const d = __voxel.game.tardis.frameOf(b); return {c: d.c, n: d.n}; }, box); // the door's middle (a large box's anchor cell is not in its middle)
  const [bx, bz] = door0.n.filter((_, i) => i !== 1), samples = [], ahead = d => [door0.c[0] + bx * d, door0.c[2] + bz * d];
  // A page that does not answer for HANG_MS is a failure, and the stack it is stuck in is printed (a frame of software GL takes about a second, so this is a real hang).
  const cdp = await page.createCDPSession(); await cdp.send("Debugger.enable");
  cdp.on("Debugger.paused", e => { log("PAUSED, stack:"); for (const f of e.callFrames.slice(0, 15)) log("  ", f.functionName, f.url.split("/").slice(-2).join("/"), f.location.lineNumber + 1); });
  const take = async tag => {
    const s = await Promise.race([sample(), sleep(HANG_MS).then(() => null)]);
    if (!s) { cdp.send("Debugger.pause"); await sleep(5000); throw new Error(`the page did not answer for ${HANG_MS} ms (${tag})`); }
    s.tag = tag; samples.push(s); return s;
  };
  log("box", JSON.stringify(box));
  const home = (await sample()).world;

  // ---- outside: the door, shut then open, still taken from outside
  await put(ahead(STILL_AHEAD)[0], box.y, ahead(STILL_AHEAD)[1], Math.atan2(bx, bz), STILL_PITCH); await sleep(SETTLE_MS);
  await shot("outside_shut");
  await put(ahead(2)[0], box.y, ahead(2)[1], Math.atan2(bx, bz));
  for (let i = 0; i < 120 && (await take("open")).door < 0.99; i++) await sleep(POLL_MS);
  await put(ahead(OPEN_STILL_AHEAD)[0], box.y, ahead(OPEN_STILL_AHEAD)[1], Math.atan2(bx, bz), OPEN_STILL_PITCH); // an open door stays open at this distance (door.js zoneWants)
  await sleep(POLL_MS * 4); await shot("outside_open");
  await put(ahead(START_AHEAD)[0], box.y, ahead(START_AHEAD)[1], Math.atan2(bx, bz)); await sleep(SETTLE_MS);

  // ---- walk in
  await walk(true);
  let start = Date.now(), s = null;
  while (Date.now() - start < WALK_MS) { s = await take("in"); log("  in", JSON.stringify(s)); if (s.k >= 0) break; await sleep(POLL_MS); }
  await walk(false);
  const inside = await take("inside");
  check("walking in ends inside the interior region of the same world", inside.k >= 0 && inside.world === home, JSON.stringify(inside));
  await sleep(SETTLE_MS);
  // still from inside, looking out through the doorway
  const door = await page.evaluate(() => { const o = __voxel.game.tardis.open; return o ? {c: o.inner.c, n: o.inner.n} : null; });
  check("a pair is open while inside (the doorway shows the land)", !!door);
  if (door) { await put(door.c[0] + door.n[0] * ROOM_AHEAD, door.c[1] - 0.95, door.c[2] + door.n[2] * ROOM_AHEAD, Math.atan2(door.n[0], door.n[2])); await sleep(SETTLE_MS); await shot("inside_looking_out"); await take("inside_view"); }

  // ---- walk out
  // the player already stands ROOM_AHEAD blocks from the inner door, facing it (from the still above)
  await sleep(SETTLE_MS);
  await walk(true);
  start = Date.now();
  while (Date.now() - start < WALK_MS) { s = await take("out"); log("  out", JSON.stringify(s)); if (s.k < 0) break; await sleep(POLL_MS); }
  await walk(false);
  const out = s; // the sample that saw the player outside again: after an exit the whole view distance of the home land has to stream back in (only the columns round the box stayed loaded), and a software-GL page is slow to answer for minutes
  const front = Math.hypot(out.x - door0.c[0], out.z - door0.c[2]);
  check("walking out ends in the same world, at the box door (4 blocks or fewer)", out.k < 0 && out.world === home && front <= DOOR_REACH, `${front.toFixed(2)} from the door: ${JSON.stringify(out)}`);
  await Promise.race([shot("outside_after"), sleep(HANG_MS).then(() => log("still outside_after NOT taken: the page was still streaming the land back in"))]);

  // ---- the assertions over the whole trip
  check("no loading state, no Age link, no loading bar, no fade on any sample", samples.every(x => !x.loading && !x.linking && !x.bar && !x.fade && x.world === home), `${samples.length} samples`);
  let whiteMs = 0, worst = 0, prev = null;
  for (const x of samples) { if (x.white) { whiteMs += prev && prev.white ? x.t - prev.t : 0; worst = Math.max(worst, whiteMs); } else whiteMs = 0; prev = x; }
  check(`no white overlay lasts over ${MAX_WHITE_MS} ms (sampled every ${POLL_MS} ms: a white sample twice in a row fails)`, worst <= MAX_WHITE_MS && !samples.some((x, i) => x.white && samples[i + 1]?.white), `longest ${worst} ms`);
  fs.writeFileSync(path.join(OUT, "samples.json"), JSON.stringify(samples, null, 1));
  await browser.close();
  log(failed ? `tardis_portal_browser295: ${failed} check(s) FAILED` : "tardis_portal_browser295: all checks passed");
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log("FAILED", e.stack.slice(0, 800)); process.exit(2); });
