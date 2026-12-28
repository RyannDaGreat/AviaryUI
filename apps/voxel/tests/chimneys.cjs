// Chimneys in the real game (software WebGL): four stacks built by hand the way a player builds them, side by side. Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/chimneys.cjs [outDir]
// A: brick sleeve, clear shaft, campfire at the foot, Smokestack on top (smokes).  B: the same with no fire (nothing).  C: fire, but a stone shuts the shaft (nothing).
// D: a forge in a brick tank with a Boiler Vent on its lid (steam). Counts the puffs of each from the sprite pool, screenshots the row. Exit code 1 on a failed check.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/repro/chimneys"));
fs.mkdirSync(OUT, {recursive: true});

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let failed = 0;
  const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    page.on("pageerror", e => { console.log("[pageerror]", e.message); failed++; });
    page.on("console", m => { if (m.type() === "error" || /ERROR: /.test(m.text())) console.log("[console]", m.text().slice(0, 300)); });
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:49320/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    const result = await page.evaluate(async () => {
      const g = () => __voxel.game, {ID} = __voxel, wait = ms => new Promise(r => setTimeout(r, ms));
      __voxel.startWorld({name: "t", seed: "penguin", mode: "creative", time: 0.3}); g().input.scripted = true;
      while (!g().world || g().loading || !g().hud) await wait(200);
      await wait(1000);
      const b = g().player.body, x0 = Math.floor(b.x), z0 = Math.floor(b.z), y0 = Math.floor(b.y), HALF = 18, HEIGHT = 30, W = g().world;
      for (let x = x0 - HALF; x <= x0 + HALF; x++) for (let z = z0 - HALF; z <= z0 + HALF; z++) { W.setBlock(x, y0 - 1, z, ID.stone); for (let y = y0; y < y0 + HEIGHT; y++) W.setBlock(x, y, z, 0); }
      /** A brick sleeve 3 x 3 and `h` tall round a clear shaft, a doorway at the foot, `foot` at the bottom of the shaft, `cap` on top. */
      const stack = (cx, cz, h, foot, cap, blocker) => {
        for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) for (let y = y0; y < y0 + h; y++) W.setBlock(x, y, z, ID.red_brick);
        for (let y = y0; y < y0 + h - 1; y++) W.setBlock(cx, y, cz, 0);
        W.setBlock(cx, y0, cz + 1, 0); // the doorway to see the fire through
        W.setBlock(cx, y0, cz, foot); W.setBlock(cx, y0 + h - 1, cz, cap);
        if (blocker) W.setBlock(cx, y0 + 4, cz, ID.stone);
      };
      const at = [[x0 - 9, z0 - 6], [x0 - 3, z0 - 6], [x0 + 3, z0 - 6], [x0 + 9, z0 - 6]];
      stack(at[0][0], at[0][1], 9, ID.campfire, ID.smokestack, false);
      stack(at[1][0], at[1][1], 9, 0, ID.smokestack, false);
      stack(at[2][0], at[2][1], 9, ID.campfire, ID.smokestack, true);
      stack(at[3][0], at[3][1], 4, ID.forge, ID.boiler_vent, false);
      g().player.teleport(x0 + 0.5, y0, z0 + 14.5); g().player.yaw = 0; g().player.pitch = 0.45;
      const near = () => g().fx.sites.near[5].length;
      const t0 = performance.now();
      while (near() < 4) { if (performance.now() - t0 > 90000) throw new Error(`only ${near()} stack sites after 90 s`); await wait(300); }
      // let seven seconds of play pass in 0.05 s steps (the page draws about one frame a second here), counting the plume puffs each stack throws:
      // plume puffs are the sprites that widen at 0.5 blocks a second or more (campfire smoke widens slower, embers not at all) and start over a stack
      const S = g().fx.sprites, add = S.add, counts = at.map(() => 0), PLUME_GROW = 0.5, MOUTH = 0.6;
      S.add = function (o) {
        if (o.grow >= PLUME_GROW) at.forEach(([cx, cz], k) => { if (Math.hypot(o.p[0] - cx - 0.5, o.p[2] - cz - 0.5) < MOUTH) counts[k]++; });
        return add.call(this, o);
      };
      for (let i = 0; i < 140; i++) g().fx.update(0.05);
      S.add = add;
      // what the stacks cost a frame: 2000 calls of the stack step at 60 frames a second (about 33 s of play: every shaft is looked down ~22 times) with the four stacks in range
      const air = g().fx.air, CALLS = 2000, FRAME = 1 / 60, t1 = performance.now();
      for (let i = 0; i < CALLS; i++) { air.stacks(FRAME); S.n = 0; } // S.n = 0 empties the pool so it never fills
      const stepMicros = (performance.now() - t1) / CALLS * 1000;
      return {stepMicros: +stepMicros.toFixed(1), counts, total: S.n, stackSites: near(), eye: g().player.eye, at, y0};
    });
    console.log(JSON.stringify(result));
    console.log(`stack step: ${result.stepMicros} microseconds per frame with 4 stacks near (frame budget at 60 fps: 16667)`);
    const [lit, cold, shut, steam] = result.counts;
    check("A: a fire under a clear shaft makes smoke", lit > 20, `${lit} puffs`);
    check("B: no fire, no smoke", cold === 0, `${cold} puffs`);
    check("C: a stone in the shaft, no smoke", shut === 0, `${shut} puffs`);
    check("D: a forge under a boiler vent makes steam", steam > 20, `${steam} puffs`);
    await new Promise(r => setTimeout(r, 1500));
    await page.screenshot({path: `${OUT}/row.png`});
    // close ups: the lit stack from the ground, the lit stack from above (its cap), the steam from above against the ground
    const SHOTS = [["smoke", 0, 11, 0, 9], ["cap", 0, 4, 12, 9], ["steam", 3, 5, 7, 4]]; // name, stack, distance south, height above the floor, height looked at
    for (const [name, k, dist, up, look] of SHOTS) {
      await page.evaluate(async (cx, cz, y0, dist, up, look) => {
        const g = __voxel.game, p = g.player, wait = ms => new Promise(r => setTimeout(r, ms));
        p.flying = true; p.teleport(cx + 0.5, y0 + up, cz + dist + 0.5); p.body.vy = 0; // creative flight: hold still in the air
        const e = p.eye, dx = cx + 0.5 - e[0], dy = y0 + look - e[1], dz = cz + 0.5 - e[2];
        p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        for (let i = 0; i < 80; i++) g.fx.update(0.05);
        await wait(700);
      }, result.at[k][0], result.at[k][1], result.y0, dist, up, look);
      await page.screenshot({path: `${OUT}/${name}.png`});
    }
  } finally {
    await browser.close();
  }
  console.log(failed ? `${failed} failed` : "chimneys: all checks passed");
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log("ERROR", e); process.exit(1); });
