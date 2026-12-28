// Draw order of see-through things in the real game, with pixel checks (software WebGL, one browser). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh, a built or dev copy of apps/voxel served):
//   NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/transparency_order.cjs <url> <graphics 1|2> [shotDir]
// Graphics 1 is the single-pass renderer, 2 the water pass (glass reads a copy of the frame). Each check builds two scenes that differ in one block set, looks at the same
// pixels and compares the mean colour of a small window: no reference pictures. Checks:
//   swap       red glass near and blue far, then the other way round: the near pane must be the stronger colour (fails when the far pane is drawn on top, or is not drawn at all)
//   water      a pool seen through a glass wall: the water must show through (differs from a stone floor in its place; the water pass once drew the nearest layer only)
//   ice        a pool under ice seen from above: the water must show through the ice
//   effect     a particle cloud in front of a glass pane must look as it does with no pane (effects are drawn over glass, in both renderers)
const puppeteer = require("puppeteer");
const fs = require("fs");
const URL = process.argv[2], GFX = +process.argv[3], SHOTS = process.argv[4];
if (!URL || !(GFX === 1 || GFX === 2)) throw new Error("usage: transparency_order.cjs <url> <1|2> [shotDir]");
if (SHOTS) fs.mkdirSync(SHOTS, {recursive: true});
const VIEW = {width: 960, height: 540};
/** Pixels, half the side of the window whose mean colour is compared. */
const WINDOW = 12;
/** A pane or a layer must change the mean colour by this much (0..255, summed over the channels) to count as seen. */
const SEEN = 30;

const HELPERS = () => {
  const g = () => __voxel.game;
  const STEP = 1 / 30;
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    async real(seconds) { for (let left = seconds; left > 1e-9; left -= STEP) { g().advance(Math.min(left, STEP)); await T.wait(STEP * 1000); } },
    async load(spec) {
      g().manualClock = false;
      if (g().settings.camera !== 0) g().setSettings({camera: 0});
      __voxel.startWorld(spec); g().input.scripted = true;
      const w0 = performance.now(), LOAD_MS = 240000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - w0 > LOAD_MS) throw new Error("world did not load"); await T.wait(100); }
      g().manualClock = true;
      while (g().world.workersStarted < g().world.pool.length) await T.wait(200);
      await T.real(0.3);
    },
    /** Waits until the columns round the arena have no mesh job in flight and no dirty section near the floor. */
    async settle(limitMs = 240000) {
      const t0 = performance.now();
      for (;;) {
        await T.real(0.5);
        let busy = 0; const {x0, y0, z0} = window.P, sy0 = Math.floor(y0 / 16);
        for (const c of g().world.columns.values()) if (Math.abs(c.cx - Math.floor(x0 / 16)) <= 2 && Math.abs(c.cz - Math.floor(z0 / 16)) <= 2) { busy += c.jobOf.size; for (const sy of c.dirty) if (Math.abs(sy - sy0) <= 1) busy++; }
        if (!busy) return;
        if (performance.now() - t0 > limitMs) throw new Error("meshing did not settle: " + busy);
      }
    },
    /** Builds a scene in a stone arena round the player's start (local coords: dx east, dy up, dz south). `spec` is a list of [x0,y0,z0,x1,y1,z1,blockKey]. */
    async arena(spec) {
      const game = g(), {ID} = __voxel.modules.blocks, {x0, y0, z0} = window.P, R = 22;
      const fill = (ax, ay, az, bx, by, bz, id) => { for (let x = ax; x <= bx; x++) for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) game.world.setBlock(x0 + x, y0 + y, z0 + z, id); };
      fill(-R, -6, -R, R, -1, R, ID.stone); fill(-R, 0, -R, R, 14, R, 0);
      for (const [a, b, c, d, e, f, key] of spec) fill(a, b, c, d, e, f, ID[key]);
      await T.settle();
    },
    /** Puts the eye at local (x, y, z) looking along yaw / pitch; the settings and a short run of game time first. */
    async eye(x, y, z, yaw, pitch) {
      const p = g().player, {x0, y0, z0} = window.P;
      p.teleport(x0 + x + 0.5, y0 + y - 1.62, z0 + z + 0.5); p.yaw = yaw; p.pitch = pitch; p.body.vx = p.body.vy = p.body.vz = 0;
      await T.real(0.8);
    },
    /** Draws a frame and returns the mean colour (0..255 each) of the window round the screen position of the local point (x, y, z). */
    look(x, y, z, half) {
      const game = g(), R = game.renderer, {x0, y0, z0} = window.P, cam = R.camera;
      game.draw(1 / 60);
      const ndc = new cam.position.constructor(x0 + x + 0.5, y0 + y, z0 + z + 0.5).project(cam);
      const gl = R.gl.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = Math.round((ndc.x * 0.5 + 0.5) * W), py = Math.round((ndc.y * 0.5 + 0.5) * H);
      const x1 = Math.max(0, px - half), y1 = Math.max(0, py - half), w = Math.min(W - x1, half * 2), h = Math.min(H - y1, half * 2), buf = new Uint8Array(w * h * 4);
      gl.readPixels(x1, y1, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      const mean = [0, 0, 0]; for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) mean[c] += buf[i * 4 + c] / (w * h);
      return mean.map(v => Math.round(v * 10) / 10);
    },
  };
};

const sum = v => v[0] + v[1] + v[2];
const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"]});
  let failed = 0;
  const check = (label, ok, detail) => { console.log(ok ? "ok  " : "FAIL", label, detail ?? ""); if (!ok) failed++; };
  try {
    const page = await browser.newPage();
    await page.setViewport(VIEW);
    page.on("pageerror", e => console.log("[pageerror]", e.message));
    await page.goto(`${URL}?theme=dark&backdrop=off`, {waitUntil: "load", timeout: 300000});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(HELPERS);
    await page.evaluate(async gfx => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.4});
      const g = __voxel.game, b = g.player.body;
      const presets = {1: {shadows: 1, rays: false, reflections: 0, volumetricClouds: false}, 2: {shadows: 2, rays: true, reflections: 1, volumetricClouds: true}};
      g.setSettings({graphics: gfx, viewDistance: 4, ...presets[gfx]});
      g.weather.set("clear");
      window.P = {x0: Math.floor(b.x), y0: Math.floor(b.y), z0: Math.floor(b.z)};
    }, GFX);
    const shot = async name => { if (SHOTS) await page.screenshot({path: `${SHOTS}/g${GFX}_${name}.png`, clip: {x: 0, y: 0, width: VIEW.width, height: VIEW.height, scale: 0.67}}); };
    /** Builds the scene, puts the eye there and returns the mean colour at the local point. */
    const sample = async (name, spec, eye, point, extra) => {
      await page.evaluate(async (spec, eye) => { await T.arena(spec); await T.eye(...eye); }, spec, eye);
      if (extra) await page.evaluate(extra);
      const colour = await page.evaluate((p, w) => T.look(...p, w), point, WINDOW);
      await shot(name);
      return colour;
    };

    // swap: the same pixels, the two panes exchanging places. Eye on +z so the pane at z = 0 is near, the one at z = -3 far; looks along -z (yaw 0) at the wall's middle.
    const wall = (near, far) => [[-3, 0, 0, 3, 2, 0, near], [-3, 0, -3, 3, 2, -3, far]], front = [0, 1.6, 6, 0, 0], mid = [0, 1.2, 0];
    for (const [side, eye] of [["z+", front], ["z-", [0, 1.6, -9, Math.PI, 0]]]) {
      const redNear = await sample(`swap_red_near_${side}`, wall("glass_red", "glass_blue"), eye, mid);
      const blueNear = await sample(`swap_blue_near_${side}`, wall("glass_blue", "glass_red"), eye, mid);
      // from z- the near pane of the first scene is the one at z = -3 (blue): swap roles
      const [a, b] = side === "z+" ? [redNear, blueNear] : [blueNear, redNear]; // a: red nearest, b: blue nearest
      const redness = c => c[0] - c[2];
      check(`swap ${side}: the near pane is the stronger colour`, redness(a) - redness(b) > SEEN / 2, `red-nearest R-B ${redness(a).toFixed(1)}, blue-nearest R-B ${redness(b).toFixed(1)}`);
    }

    // water: a pool beyond a glass wall; compare with a stone floor in the pool's place
    const pool = [[-5, -2, -9, 5, -1, -1, "water_8"]], glassWall = [[-4, 0, 1, 4, 2, 1, "glass"]], dry = [[-5, -2, -9, 5, -1, -1, "stone"]];
    const poolEye = [0, 1.6, 6, 0, -0.15], poolPoint = [0, -1, -4];
    const wet = await sample("water_through_glass", [...pool, ...glassWall], poolEye, poolPoint);
    const stone = await sample("stone_through_glass", [...dry, ...glassWall], poolEye, poolPoint);
    check("water shows through glass", dist(wet, stone) > SEEN, `water ${wet} stone ${stone}`);

    // ice: a pool under a lid of ice, seen from above
    const iced = await sample("ice_over_water", [[-5, -2, -6, 5, -2, 4, "water_8"], [-5, -1, -6, 5, -1, 4, "ice"]], [0, 3, 8, 0, -0.35], [0, -1, -1]);
    const icedDry = await sample("ice_over_stone", [[-5, -2, -6, 5, -2, 4, "stone"], [-5, -1, -6, 5, -1, 4, "ice"]], [0, 3, 8, 0, -0.35], [0, -1, -1]);
    check("water shows through ice", dist(iced, icedDry) > SEEN, `water ${iced} stone ${icedDry}`);

    // effect: magenta particles 3 blocks in front of a glass pane, against the same cloud with no pane
    const cloud = async () => page.evaluate(() => { const g = __voxel.game, {x0, y0, z0} = P; g.particles.n = 0; for (let i = -1; i <= 1; i++) for (let j = 0; j <= 2; j++) g.particles.add([x0 + i + 0.5, y0 + j + 0.5, z0 + 3.5], [0, 0, 0], [1, 0, 1], 0.9, 1000, 0); });
    const withPane = await sample("particles_in_front_of_glass", [[-4, 0, 0, 4, 3, 0, "glass"]], [0, 1.6, 8, 0, 0], [0, 1.5, 3], cloud);
    const noPane = await sample("particles_no_glass", [], [0, 1.6, 8, 0, 0], [0, 1.5, 3], cloud);
    check("particles in front of glass look as they do without the pane", dist(withPane, noPane) < SEEN, `with pane ${withPane}, without ${noPane}`);
  } finally { await browser.close(); }
  console.log(failed ? `${failed} FAILED` : "all passed");
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
