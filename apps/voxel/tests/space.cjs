// Browser test of the belt (space/): the launch climbs out of the air into space with the home cube below, a ship comes down onto the Moon
// (another world, the ship and its pilot carried), the Moon turns and its day follows the true sun, a portal ray from the Moon meets the home
// world in the sky, the portal API takes the player to a face of another cube world, the edge walk re-centres the chart with flat ground, the
// world pillar. Screenshots go to OUT. Needs a running Penguin Voxel (dev server or a served build): set VOXEL_URL.
// Run: node tests/space.cjs [outDir]     Exit code 1 when a check fails.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/space24/tests"));
const BASE = process.env.VOXEL_URL ?? "http://localhost:49320/";
const LOAD_TIMEOUT_MS = 300000;
/** Game seconds run per evaluate call (the page draws nothing while the test advances time, so steps are fast). */
const STEP = 0.5;
/** Seconds a launch may take to reach space holding the climb key (a climb from the yard takes about a minute, flight.js). */
const CLIMB_LIMIT = 120;
/** Seconds of walking toward the edge in the edge demo (it starts 24 blocks short of the edge, walking is about 4.3 blocks per second). */
const EDGE_WALK = 12;
fs.mkdirSync(OUT, {recursive: true});

let failed = 0;
/** Command. Prints one check. */
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, detail);
}

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const errors = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1100, height: 700});
    page.on("pageerror", e => errors.push(e.stack ?? e.message));
    const shot = async name => { await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.screenshot({path: path.join(OUT, `${name}.png`)}); };
    const open = async demo => {
      await page.goto(`${BASE}?demo=${demo}&theme=dark`, {waitUntil: "load"});
      await page.waitForFunction(() => window.__voxel?.game?.world && !window.__voxel.game.loading && window.__voxel.game.hud && window.__voxel.game.space, {timeout: LOAD_TIMEOUT_MS, polling: 500});
      await page.evaluate(() => { const g = __voxel.game; g.input.scripted = true; g.manualClock = true; });
    };
    /** Runs game time with keys held until `until` (a function source, evaluated in the page) is true or `seconds` pass; returns the seconds run. */
    const run = (seconds, keys = [], until = "() => false") => page.evaluate(async (seconds, keys, until, STEP) => {
      const g = __voxel.game, done = eval(until);
      for (const k of keys) g.input.press(k);
      let t = 0;
      for (; t < seconds && !done(); t += STEP) {
        g.advance(STEP);
        while (g.loading) { g.manualClock = false; await new Promise(r => setTimeout(r, 200)); g.manualClock = true; }
        await new Promise(r => setTimeout(r, 0));
      }
      for (const k of keys) g.input.releaseAction(k);
      return t;
    }, seconds, keys, until, STEP);

    // 1. launch: climb out of the air; in space the home cube is below (a ray straight down meets its top face)
    await open("launch");
    await shot("launch-pad");
    const climb = await run(CLIMB_LIMIT, ["jump"], "() => __voxel.game.space.inSpace");
    const up = await page.evaluate(() => { const g = __voxel.game, s = g.space; return {mode: s.ship?.controller.mode, down: s.raycastBodies(g.player.eye, [0, -1, 0], {bodies: ["home"]})}; });
    check("launch: the ship reaches space", up.mode === "space", `${climb.toFixed(1)} s`);
    check("launch: the home cube is below the ship in space", up.down?.body === "home" && up.down.face === 2, JSON.stringify(up.down));
    await page.evaluate(() => { const g = __voxel.game; g.player.pitch = -0.7; });
    await shot("launch-space");

    // 2. down onto the Moon: put the ship over the Moon's arrival face and sink; the world changes and the ship comes along
    await page.evaluate(() => {
      const g = __voxel.game, s = g.space, c = s.ship.controller, moon = s.constructor.bodies.moon, t = s.clock;
      c.space.pos = s.constructor.overFace(moon, 2, moon.N / 2 + 300, moon.N / 2, moon.entry - 40, t); c.space.vel = [0, 0, 0]; // under the landing height: down on the next step
    });
    await run(30, [], "() => __voxel.game.world.seed.startsWith('age:moon')");
    await run(4);
    const moon = await page.evaluate(() => { const g = __voxel.game, s = g.space; return {seed: g.world.seed, ship: !!s.ship, mode: s.ship?.controller.mode, helm: g.assemblies.helm === s.ship, gravity: g.world.terrain.gravityScale, time: g.timeOfDay}; });
    check("moon: the ship came down onto the Moon", moon.seed.startsWith("age:moon") && moon.ship && moon.mode === "air", JSON.stringify(moon));
    check("moon: the pilot is still at the helm", moon.helm);
    check("moon: low gravity", moon.gravity < 0.5);
    await page.evaluate(() => { __voxel.game.player.pitch = 0.3; });
    await shot("moon-arrival");

    // 3. the Moon turns: its day follows the true sun; a portal ray toward the home world meets it
    const day = await page.evaluate(() => {
      const g = __voxel.game, s = g.space, t0 = g.timeOfDay;
      s.clockOffset += 600; g.advance(0.1); const t1 = g.timeOfDay;
      const f = s.frameOfView(g.player.eye), home = s.constructor.bodies.home, rel = s.constructor.sub(home.centre, f.eyeBelt), d = s.constructor.qrot(f.toView, rel), n = Math.hypot(...d);
      return {t0, t1, hit: s.raycastBodies(g.player.eye, d.map(v => v / n))};
    });
    check("moon: ten minutes of the Moon's turn move its day", Math.abs(day.t1 - day.t0) > 0.05, `${day.t0.toFixed(3)} -> ${day.t1.toFixed(3)}`);
    check("moon: a ray toward the home world meets it", day.hit?.body === "home", JSON.stringify(day.hit));

    // 4. the portal API: to a face point of the Garden Cube (another world), on the ground there
    const spec = await page.evaluate(() => JSON.stringify(__voxel.game.space.surfaceSpec({body: "garden", face: 4, u: 5000, v: 7000}), (k, v) => v instanceof Map ? v.size : v));
    await page.evaluate(() => { __voxel.game.space.travelToSurface({body: "garden", face: 4, u: 5000, v: 7000}); }); // not awaited: the world loads while run() lets the clock go
    await run(30, [], "() => __voxel.game.world.seed.startsWith('age:garden')");
    await run(8, [], "() => __voxel.game.player.body.onGround");
    const garden = await page.evaluate(() => { const g = __voxel.game, s = g.space, b = g.player.body; return {seed: g.world.seed, chart: s.chart, at: s.constructor.locate(s.chart, b.x, b.z), onGround: b.onGround}; });
    check("portal: travelToSurface lands on the Garden Cube's face 4", garden.seed.startsWith("age:garden") && garden.at.face === 4 && Math.abs(garden.at.u - 5000) < 2 && Math.abs(garden.at.v - 7000) < 2, JSON.stringify({spec: JSON.parse(spec).y, at: garden.at}));
    check("portal: the player stands on the ground there", garden.onGround);
    await shot("portal-garden");

    // 5. the edge walk: over the edge the chart re-centres and the ground stays flat
    await open("cube_edge");
    const before = await page.evaluate(() => ({n: __voxel.game.space.chart.n.join(), y: __voxel.game.player.body.y}));
    let worst = 0, last = before.y;
    for (let i = 0; i < EDGE_WALK / STEP; i++) {
      await run(STEP, ["forward"]);
      const y = await page.evaluate(() => __voxel.game.player.body.y);
      worst = Math.max(worst, Math.abs(y - last)); last = y;
    }
    const after = await page.evaluate(() => ({n: __voxel.game.space.chart.n.join(), face: __voxel.game.space.constructor.locate(__voxel.game.space.chart, __voxel.game.player.body.x, __voxel.game.player.body.z).face}));
    check("edge: walking over the edge re-centres the chart on the next face", after.n !== before.n, `${before.n} -> ${after.n}`);
    check("edge: no step at the edge (half a second of walking climbs at most 1.5 blocks)", worst <= 1.5, worst.toFixed(2));
    await shot("edge-over");

    // 6. the world pillar
    await open("world_pillar");
    await shot("pillar");
    const pillar = await page.evaluate(() => { const g = __voxel.game, s = g.space, b = g.player.body, c = s.constructor.locate(s.chart, b.x, b.z); return s.constructor.cornerDistance(c.face, c.u, c.v, s.chart.N).r - g.world.terrain.cube.pillar.half; });
    check("pillar demo: the player stands just out from a world pillar", pillar > 0 && pillar < 120, pillar.toFixed(1));

    // 7. a Spaceship Keel placed on cleared ground becomes a shuttle; on a crowded spot it stays a keel
    const kit = await page.evaluate(() => {
      const g = __voxel.game, b = g.player.body, x = Math.floor(b.x), z = Math.floor(b.z), y = Math.floor(b.y), ships = () => g.assemblies.list.filter(a => a.kind === "spaceship").length;
      const before = ships(), crowded = g.space.placeKit(x, y, z, 0); // the player stands here: not clear unless the land is bare
      for (let dx = -12; dx <= 12; dx++) for (let dz = -12; dz <= 12; dz++) { for (let dy = 0; dy < 10; dy++) g.sim.set(x + dx, y + dy, z + dz + 30, 0); g.sim.set(x + dx, y - 1, z + dz + 30, 1); }
      const built = g.space.placeKit(x, y, z + 30, 0);
      return {before, after: ships(), built, crowded};
    });
    check("keel: on cleared ground it becomes a shuttle", kit.built && kit.after === kit.before + 1 + (kit.crowded ? 1 : 0), JSON.stringify(kit));
    check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  } catch (e) {
    check("test ran to the end", false, e.stack);
  } finally {
    await browser.close();
    console.log(failed ? `${failed} failed` : "all passed");
    process.exit(failed ? 1 : 0);
  }
})();
