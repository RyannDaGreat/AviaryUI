// Carjacking a city car in the real page (dev server): the Lantern City demo, a street car near the player, C beside it: the driver steps out, the player drives it down the street;
// a second car is shot: its driver bails and the car stays empty. Stills: street, at the wheel, driven.
// Run (from the repo root): NODE_PATH=$PWD/scripts/browser/node_modules RUN_TIMEOUT=900 bash scripts/browser/slot.sh node apps/voxel/tests/carjack_still_browser295.cjs <dev url> <outdir>
const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");
const [BASE, OUT] = process.argv.slice(2);
const LOAD_MS = 600000, SETTLE_MS = 3000, TRAFFIC_WAIT_MS = 240000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);
(async () => {
  fs.mkdirSync(OUT, {recursive: true});
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const page = await browser.newPage();
  await page.setViewport({width: 1100, height: 620});
  const errors = [];
  page.on("pageerror", e => { errors.push(e.message.slice(0, 300)); log("pageerror", e.message.slice(0, 300)); });
  const shot = async name => { await page.evaluate(() => { for (const b of document.querySelectorAll("button")) if (/dismiss|close/i.test(b.textContent)) b.click(); }); await sleep(SETTLE_MS); await page.screenshot({path: path.join(OUT, name + ".png")}); };
  await page.goto(`${BASE}?demo=city&scripted=1&theme=dark`, {waitUntil: "load", timeout: LOAD_MS});
  await page.waitForFunction("window.__voxel && __voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud", {timeout: LOAD_MS, polling: 500});
  await page.waitForFunction("__voxel.game.military.vehicles.traffic.cars.filter(c => c.asm).length >= 3", {timeout: TRAFFIC_WAIT_MS, polling: 1000});
  const street = await page.evaluate(() => { const t = __voxel.game.military.vehicles.traffic; return {cars: t.cars.length, mobs: __voxel.game.mobs.list.length}; });
  log("street", JSON.stringify(street));
  // stand beside the car nearest the player, looking at it
  const near = () => page.evaluate(() => {
    const g = __voxel.game, t = g.military.vehicles.traffic, b = g.player.body;
    const car = [...t.cars].sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0];
    g.player.teleport(car.x + 3, car.asm.pos[1] + 0.2, car.z + 2); g.player.yaw = Math.atan2(-(car.x - (car.x + 3)), -(car.z - (car.z + 2)));
    return {x: car.x, z: car.z, look: car.asm.look, before: t.cars.length};
  });
  const target = await near();
  log("target", JSON.stringify(target));
  await shot("1_street_car");
  const taken = await page.evaluate(async () => {
    const g = __voxel.game, v = g.military.vehicles, t = v.traffic, b = g.player.body, car = [...t.cars].sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0];
    const asm = car.asm, mobs0 = g.mobs.list.length, lanes0 = t.cars.length;
    window.__bad = []; setInterval(() => { for (const m of g.alive.jobs.tagged) if (!m.job) window.__bad.push({kind: m.kind, removed: m.removed, flee: m.fleeTimer, colony: !!m.colony, staff: !!m.staff, puppet: !!m.puppet, ageNow: g.mobs.list.indexOf(m)}); }, 50);
    const stay = () => { if (g.assemblies.helm) return; const c = [...t.cars].sort((a, d) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(d.x - b.x, d.z - b.z))[0]; if (c) g.player.teleport(c.x + 3, c.asm.pos[1] + 0.2, c.z + 2); }; // the page runs at about 1 fps here and the car drives on: keep the player beside it until C registers
    stay(); g.input.press("vehicle"); for (let i = 0; i < 25; i++) { await new Promise(r => setTimeout(r, 100)); stay(); } g.input.down.delete(g.input.bindings.vehicle);
    const h = g.assemblies.helm;
    return {helmKind: h?.kind, vehicle: !!h?.vehicle, oldGone: !g.assemblies.list.includes(asm), lanesDropped: lanes0 - t.cars.length, newMobs: g.mobs.list.length - mobs0, fleeing: g.mobs.list.filter(m => m.fleeTimer > 0).map(m => m.kind + ":" + m.health + ":flee" + m.fleeTimer.toFixed(1)).join(","), hint: g.hud?.message ?? null};
  });
  log("taken", JSON.stringify(taken));
  await shot("2_at_the_wheel");
  const drive = await page.evaluate(async () => {
    const g = __voxel.game, h = g.assemblies.helm, c = h.controller, start = [...c.centre];
    g.input.press("forward"); let top = 0, jam = 0;
    const w = g.world ?? h.manager.world, probe = {centre: c.centre.map(v => +v.toFixed(2)), yaw: +c.yaw.toFixed(2), fits: c.fitsAt(w, c.centre[0], c.centre[1], c.centre[2], c.yaw), ahead: c.fitsAt(w, c.centre[0] - Math.sin(c.yaw), c.centre[1], c.centre[2] - Math.cos(c.yaw), c.yaw), occ: c.occupied, wrecked: c.wrecked, keys: JSON.stringify(c.keys), asmPos: h.pos}; await new Promise(r => setTimeout(r, 500)); probe.keys2 = JSON.stringify(c.keys); probe.speed = c.speed; const cols = []; for (let dz = -2; dz <= 2; dz++) { let row = ""; for (let dx = -3; dx <= 3; dx++) { let col = ""; for (let dy = -2; dy <= 4; dy++) col += w.getBlock(Math.floor(c.centre[0] + dx), Math.floor(c.centre[1] + dy), Math.floor(c.centre[2] + dz)).toString(36).padStart(3, "."); row += "|" + col; } cols.push(row); } probe.cols = cols; window.__probe = probe;
    for (let i = 0; i < 12; i++) { await new Promise(r => setTimeout(r, 500)); top = Math.max(top, c.speed); }
    g.input.down.delete(g.input.bindings.forward);
    return {bad: window.__bad.slice(0, 3), probe: window.__probe, moved: +Math.hypot(c.centre[0] - start[0], c.centre[2] - start[2]).toFixed(1), topSpeed: +top.toFixed(1), fuel: +c.fuel.toFixed(2), health: c.health, others: __voxel.game.military.vehicles.traffic.cars.length};
  });
  log("drive", JSON.stringify(drive));
  await shot("3_driven");
  // a shot at a second street car: the driver jumps out and the car stays
  await page.evaluate(() => { const g = __voxel.game; g.input.press("vehicle"); setTimeout(() => g.input.down.delete(g.input.bindings.vehicle), 400); }); await sleep(3000);
  await page.waitForFunction("__voxel.game.military.vehicles.traffic.cars.length >= 1", {timeout: TRAFFIC_WAIT_MS, polling: 1000});
  const shotAt = await page.evaluate(async () => {
    const g = __voxel.game, t = g.military.vehicles.traffic, b = g.player.body, car = [...t.cars].sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0];
    const asm = car.asm, mobs0 = g.mobs.list.length, p = asm.toWorld([0.5, 1.5, 0.5]);
    g.hitAssembly({asm, id: 1, x: 0, y: 0, z: 0, lx: 0, ly: 1, lz: 0}, 3, p, "player");
    const cars = g.military.vehicles.all.filter(a => a.kind === "car");
    return {oldGone: !g.assemblies.list.includes(asm), cars: cars.length, empty: cars.every(a => !a.controller.crew), driverOut: g.mobs.list.length - mobs0, health: cars.map(a => a.controller.health)};
  });
  log("shot", JSON.stringify(shotAt));
  await shot("4_shot_car_empty");
  await browser.close();
  const ok = taken.helmKind === "car" && taken.vehicle && taken.oldGone && taken.fleeing.startsWith("gnome:") && drive.moved > 5 && shotAt.oldGone && shotAt.driverOut >= 1 && errors.length === 0;
  log(ok ? "BROWSER OK" : "BROWSER FAIL");
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
