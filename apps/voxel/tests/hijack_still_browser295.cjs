// Scripted helicopter hijack in the real page: an enemy helicopter with a pilot hovers near the player, a bullet lands at the cockpit (game.hitAssembly, the path of the player's guns),
// the pilot bails out, the helicopter stays unattended, the C key takes it. Stills: before, after the bail-out, at the controls. Needs the DEV server.
// Run (from the repo root): NODE_PATH=$PWD/scripts/browser/node_modules RUN_TIMEOUT=900 bash scripts/browser/slot.sh node apps/voxel/tests/hijack_still_browser295.cjs <dev url> <outdir>
const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");
const [BASE, OUT] = process.argv.slice(2);
const LOAD_MS = 600000, SETTLE_MS = 4000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);

(async () => {
  fs.mkdirSync(OUT, {recursive: true});
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const page = await browser.newPage();
  await page.setViewport({width: 1100, height: 620});
  page.on("pageerror", e => log("pageerror", e.message.slice(0, 300)));
  const shot = async name => { await page.evaluate(() => { for (const b of document.querySelectorAll("button")) if (/dismiss|close/i.test(b.textContent)) b.click(); }); await sleep(SETTLE_MS); await page.screenshot({path: path.join(OUT, name + ".png")}); };
  await page.goto(`${BASE}?scripted=1&theme=dark`, {waitUntil: "load", timeout: LOAD_MS});
  await page.waitForFunction("window.__voxel && __voxel.startWorld", {timeout: LOAD_MS});
  await page.evaluate(() => __voxel.startWorld({name: "Hijack", seed: "penguin", mode: "creative", time: 0.4}));
  await page.waitForFunction("window.__voxel && __voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud", {timeout: LOAD_MS, polling: 500});
  await sleep(8000);
  await page.evaluate(() => { const g = __voxel.game, b = g.player.body; g.player.teleport(b.x, b.y + 90, b.z); g.player.flying = true; });
  await sleep(6000);
  const setup = await page.evaluate(() => {
    const g = __voxel.game, b = g.player.body, probe = g.fleet.launchRaiders(1, [b.x, b.y, b.z], false)[0], Brain = probe.controller.brain.constructor;
    g.assemblies.remove(probe);
    const yaw = 0, ahead = 4, x = b.x - Math.sin(yaw) * ahead, z = b.z - Math.cos(yaw) * ahead, y = b.y - 0.5;
    g.player.yaw = yaw; g.player.pitch = 0;
    const heli = g.fleet.spawnFlyer({type: "helicopter", team: "enemy", name: "Raider", x, y, z, yaw: Math.PI, speed: 0, brain: new Brain({role: "raider", anchor: [x, 0, z]})});
    heli.controller.brain.think = () => {}; // hold it still for the picture; the brain is the pilot (it is what hijacking removes)
    heli.controller.landed = false;
    return {kind: heli.kind, y, playerY: b.y, id: heli.id};
  });
  log("setup", JSON.stringify(setup));
  await page.evaluate(() => { __voxel.game.player.yaw = 0; });
  await shot("1_before");
  const hit = await page.evaluate(() => {
    const g = __voxel.game, asm = g.assemblies.list.find(a => a.kind === "plane" && a.controller.type === "helicopter"), c = asm.controller;
    const seat = asm.seatState.seats[0], p = asm.toWorld(seat.at), point = [p[0], p[1] + 0.5, p[2]];
    const before = {hp: c.hp, brain: !!c.brain, mobs: g.mobs.list.length};
    g.hitAssembly({asm, id: 1, x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0}, 2, point, "player"); // a bullet at the pilot, like the player's rifle
    return {before, after: {hp: c.hp, brain: !!c.brain, crewGone: c.crewGone, mobs: g.mobs.list.length, team: c.team}};
  });
  log("hit", JSON.stringify(hit));
  await shot("2_pilot_bailed");
  const taken = await page.evaluate(async () => {
    const g = __voxel.game, asm = g.assemblies.list.find(a => a.kind === "plane" && a.controller.type === "helicopter");
    const seat0 = asm.toWorld(asm.seatState.seats[0].at); g.player.teleport(seat0[0] + 2, seat0[1], seat0[2]); // fly up beside the seat (it kept sinking while the picture was taken)
    const b = g.player.body, seat = asm.toWorld(asm.seatState.seats[0].at), dist = Math.hypot(seat[0] - b.x, seat[1] - b.y, seat[2] - b.z);
    g.input.press("vehicle"); await new Promise(r => setTimeout(r, 1500)); g.input.down.delete(g.input.bindings.vehicle);
    const c = asm.controller;
    return {dist: +dist.toFixed(1), helm: g.assemblies.helm === asm, team: c.team, name: asm.name, owner: asm.owner, crewGone: c.crewGone, saved: g.assemblies.toJSON().list.some(a => a.kind === "plane" && a.controller.type === "helicopter")};
  });
  log("taken", JSON.stringify(taken));
  await shot("3_at_the_controls");
  const flew = await page.evaluate(async () => {
    const g = __voxel.game, asm = g.assemblies.helm, y0 = asm.pos[1];
    g.input.press("jump"); let vy = 0; const trace = []; for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 500)); vy = Math.max(vy, asm.vel[1]); if (i % 8 === 0) trace.push({y: +asm.pos[1].toFixed(2), vel: asm.vel.map(v => +v.toFixed(2)), landed: asm.controller.landed, keys: JSON.stringify(asm.controller.keys), down: [...g.input.down].join(), helm: g.assemblies.helm === asm, dt: g.lastDt, throttle: asm.controller.throttle}); } console.log("trace", JSON.stringify(trace)); g.input.down.delete(g.input.bindings.jump);
    return {trace, climbed: +(asm.pos[1] - y0).toFixed(2), maxVy: +vy.toFixed(2), climbKey: asm.controller.keys.climb};
  });
  log("controls", JSON.stringify(flew));
  await shot("4_flying");
  await browser.close();
  const ok = hit.after.crewGone && !hit.after.brain && taken.helm && taken.team === "player" && taken.saved && (flew.climbed > 0.5 || flew.maxVy > 0.5);
  log(ok ? "BROWSER OK" : "BROWSER FAIL");
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
