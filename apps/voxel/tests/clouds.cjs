// Clouds stay put in the world when the camera turns in place (software WebGL). Usage (cwd agents/.scratchpad/tools):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules RUN_TIMEOUT=900 bash browser_slot.sh node ../../../apps/voxel/tests/clouds.cjs [outDir] [variant,...]
// For each variant (weather dome or plain sky clouds, Balanced or Fancy graphics, the blocky layer or the volumetric option) it draws one frozen frame at yaw A and one at yaw A + TURN from the
// same point under the cloud base, maps every sky pixel of B back into A through the two cameras, and counts the pixels whose colour has no match in A
// (3x3 neighbourhood, and a strict exact check on pixels whose centres line up). A world-anchored sky changes ~0 pixels. Also the clouds' frame cost.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/clouds"));
const ONLY = process.argv[3] ? process.argv[3].split(",") : null;
fs.mkdirSync(OUT, {recursive: true});

/** The variants: whether the weather is on (its dome draws the clouds) and the graphics preset (2 Fancy adds bloom, SSAO, shafts, vignette). */
const VARIANTS = [
  {name: "sky-balanced", weather: false, graphics: 1},
  {name: "dome-balanced", weather: true, graphics: 1},
  {name: "sky-fancy", weather: false, graphics: 2},
  {name: "dome-fancy", weather: true, graphics: 2},
  {name: "volume-weather", weather: true, graphics: 1, volumetric: true},
  {name: "volume-fair", weather: false, graphics: 1, volumetric: true},
].filter(v => !ONLY || ONLY.includes(v.name));
/** Turn between the two frames (radians), pitch of the view, colour distance (0..255 per channel, max) that counts as changed, frames timed. */
const TURN = 0.06, PITCH = 0.32, CHANGED = 40;
/** Eye height: under the cloud base (clouds/cells.js CLOUD_BASE_Y, 224), so the view up meets the clouds, and above the land around the spawn. */
const EYE_Y = 200;
/** Cost: each timing is ROUNDS rounds of FRAMES draws, interleaved with its "off" case so the load of the machine hits both alike; the median round counts. */
const ROUNDS = 7, FRAMES = 8;
/** Fewest sky pixels a comparison must check (a test that checks nothing proves nothing), and the probe distance along a pixel ray (blocks, inside the far plane). */
const MIN_CHECKED = 5000, PROBE = 100;
/** A pixel is checked only where the view looks this far above the horizon (direction y), so terrain is never in the comparison. */
const SKY_ONLY_Y = 0.04;
/**
 * Strict check: B pixels whose centre lands within ALIGNED pixels of a pixel centre of A look along the same direction, so a world-anchored sky gives
 * them the same colour; more than STRICT levels apart counts (a screen-fixed dither flips pixels by ~25 levels). Pass: the shares of changed pixels,
 * minus the share a redraw of the same frame changes, stay under these (cell edges that pass through a sample give a few).
 */
const ALIGNED = 0.15, STRICT = 10, STRICT_SHARE = 0.01, LOOSE_SHARE = 0.002;

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 1800000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let failed = 0;
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 960, height: 540});
    page.on("pageerror", e => { console.log("[pageerror]", e.message); failed++; });
    page.on("console", m => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 300)); });
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:49320/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(async EYE_Y => {
      const g = () => __voxel.game, wait = ms => new Promise(r => setTimeout(r, ms));
      __voxel.startWorld({name: "t", seed: "penguin", mode: "creative", time: 0.3});
      while (!g().world || g().loading || !g().hud) await wait(200);
      await wait(1500);
      const game = g(), r = game.renderer;
      game.manualClock = true;
      game.input.scripted = true; // the world runs (an unlocked pointer pauses it, and then the weather never shows); no text is typed here
      const p = game.player; p.flying = true; p.body.y = EYE_Y - 1.6; p.body.vy = 0;
      window.__pose = null;
      const draw = r.render.bind(r);
      r.render = f => draw(window.__pose ? {...f, ...window.__pose, dt: 0, roll: 0} : f); // a frozen frame at the test's pose
      r.handScene.visible = false;
    }, EYE_Y);
    const results = {};
    for (const v of VARIANTS) {
      const res = await page.evaluate(async (v, TURN, PITCH, CHANGED, SKY_ONLY_Y, ROUNDS, FRAMES, PROBE, ALIGNED, STRICT) => {
        const game = __voxel.game, r = game.renderer, wait = ms => new Promise(res => setTimeout(res, ms));
        game.settings = {...game.settings, weather: v.weather, graphics: v.graphics, ...[{shadows: 0, rays: false, reflections: 0}, {shadows: 1, rays: false, reflections: 0}, {shadows: 2, rays: true, reflections: 1}][v.graphics], volumetricClouds: !!v.volumetric};
        game.applySettings();
        for (let i = 0; i < 4; i++) { game.advance(0.05); await wait(100); } // weather and settings settle
        const eye = [game.player.body.x, game.player.body.y + 1.6, game.player.body.z];
        const gl = r.gl.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
        /** Command. Draws the frozen frame at a yaw and returns its pixels (bottom row first) and a copy of the camera. */
        const grab = yaw => {
          window.__pose = {position: eye, yaw, pitch: PITCH};
          game.draw(0);
          const px = new Uint8Array(W * H * 4);
          gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
          return {px, cam: r.camera.clone()};
        };
        const A = grab(0), B = grab(TURN), B2 = grab(TURN);
        const V3 = r.camera.position.constructor;
        let checked = 0, changed = 0, again = 0, aligned = 0, strict = 0, strictAgain = 0;
        const heat = new Uint8ClampedArray(W * H * 4);
        const tmp = new V3(), far = new V3();
        const dist = (P, i, Q, j) => Math.max(Math.abs(P[i] - Q[j]), Math.abs(P[i + 1] - Q[j + 1]), Math.abs(P[i + 2] - Q[j + 2]));
        for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
          tmp.set((x + 0.5) / W * 2 - 1, (y + 0.5) / H * 2 - 1, 0.5).unproject(B.cam).sub(B.cam.position).normalize();
          if (tmp.y < SKY_ONLY_Y) continue;
          far.copy(tmp).multiplyScalar(PROBE).add(A.cam.position).project(A.cam); // both frames share the eye, so any distance inside the far plane maps to the same pixel
          const fx = (far.x * 0.5 + 0.5) * W - 0.5, fy = (far.y * 0.5 + 0.5) * H - 0.5, ax = Math.round(fx), ay = Math.round(fy);
          if (ax < 1 || ay < 1 || ax >= W - 1 || ay >= H - 1 || far.z > 1) continue;
          const bi = (y * W + x) * 4;
          let best = 1e9;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) best = Math.min(best, dist(A.px, ((ay + dy) * W + ax + dx) * 4, B.px, bi));
          checked++;
          const bad = best > CHANGED;
          if (bad) changed++;
          if (dist(B2.px, bi, B.px, bi) > CHANGED) again++;
          let off = false;
          if (Math.abs(fx - ax) < ALIGNED && Math.abs(fy - ay) < ALIGNED) { // B's pixel centre lands on A's: the same sky direction, so it must match closely
            aligned++;
            off = dist(A.px, (ay * W + ax) * 4, B.px, bi) > STRICT;
            if (off) strict++;
            if (dist(B2.px, bi, B.px, bi) > STRICT) strictAgain++;
          }
          const hi = ((H - 1 - y) * W + x) * 4; // the picture top row first
          heat[hi] = bad || off ? 255 : B.px[bi] * 0.35; heat[hi + 1] = bad ? 40 : off ? 200 : B.px[bi + 1] * 0.35; heat[hi + 2] = bad || off ? 40 : B.px[bi + 2] * 0.35; heat[hi + 3] = 255;
        }
        const c = document.createElement("canvas"); c.width = W; c.height = H;
        c.getContext("2d").putImageData(new ImageData(heat, W, H), 0, 0);
        const frame = document.createElement("canvas"); frame.width = W; frame.height = H;
        const fpx = new Uint8ClampedArray(W * H * 4);
        for (let y = 0; y < H; y++) fpx.set(B.px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
        frame.getContext("2d").putImageData(new ImageData(fpx, W, H), 0, 0);
        const drew = {skyClouds: r.skyMaterial.uniforms.uClouds?.value, domeClouds: game.weather?.dome?.uniforms?.uClouds?.value, dome: game.weather?.dome?.mesh?.visible, layer: r.clouds?.mesh?.visible};
        // Cost. A whole software-rendered frame swings by tens of ms with the machine's load, far more than the clouds cost, so the clouds are
        // timed on their own: each cloud mesh drawn alone into a scratch scene at this pose (GPU side), in ROUNDS interleaved with its "off" case,
        // median of each. Before: the sky with its plane clouds on vs off, the weather dome with its deck on vs off. After: the cloud layer vs
        // an empty scene. CPU side: the layer's own update per frame, and whole frames (game.draw) paused and playing for scale.
        const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];
        const probe = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe); // a read waits for the frame to be drawn (gl.finish only flushes to the GPU process)
        const alone = (mesh, setup) => {
          const parent = mesh?.parent, shown = mesh?.visible, scene = new r.scene.constructor();
          if (mesh) { scene.add(mesh); mesh.visible = true; }
          setup?.(); r.gl.render(scene, r.camera); sync();
          const t0 = performance.now();
          for (let i = 0; i < FRAMES; i++) { r.gl.render(scene, r.camera); sync(); }
          const ms = (performance.now() - t0) / FRAMES;
          if (mesh) { parent.add(mesh); mesh.visible = shown; }
          return ms;
        };
        const pairMs = (on, off) => { const a = [], b = []; for (let k = 0; k < ROUNDS; k++) { a.push(on()); b.push(off()); } return {onMs: +median(a).toFixed(3), offMs: +median(b).toFixed(3), cloudsMs: +(median(a) - median(b)).toFixed(3)}; };
        const sky = r.sky, su = r.skyMaterial.uniforms, dome = game.weather?.dome, du = dome?.uniforms;
        const gpu = {};
        if (su.uClouds) gpu.skyPlaneClouds = pairMs(() => alone(sky, () => { su.uClouds.value = 1; }), () => alone(sky, () => { su.uClouds.value = 0; }));
        if (dome && du.uClouds) gpu.domeDeck = pairMs(() => alone(dome.mesh, () => { du.uClouds.value = 1; }), () => alone(dome.mesh, () => { du.uClouds.value = 0; }));
        if (r.clouds) gpu.cloudLayer = pairMs(() => alone(v.volumetric ? r.clouds.volume.mesh : r.clouds.mesh), () => alone(null));
        if (su.uClouds) su.uClouds.value = 1;
        if (du?.uClouds) du.uClouds.value = 1;
        let updateMs = 0, updates = 0;
        if (r.clouds) { const up = r.clouds.update.bind(r.clouds); r.clouds.update = (...a) => { const t0 = performance.now(); up(...a); updateMs += performance.now() - t0; updates++; }; }
        const frames = step => { const t = []; for (let k = 0; k < ROUNDS; k++) { const t0 = performance.now(); for (let i = 0; i < FRAMES; i++) { if (step) game.advance(1 / 60); game.draw(1 / 60); sync(); } t.push((performance.now() - t0) / FRAMES); } return +median(t).toFixed(1); };
        const paused = frames(false), playing = frames(true);
        const cpu = {layerUpdateMs: updates ? +(updateMs / updates).toFixed(3) : null, framePausedMs: paused, framePlayingMs: playing};
        if (r.clouds) delete r.clouds.update; // back to the class method
        return {checked, changed, changedShare: changed / Math.max(1, checked), redrawChanged: again, aligned, strict, strictShare: strict / Math.max(1, aligned), strictRedraw: strictAgain / Math.max(1, aligned), drew, gpu, cpu,
          heat: c.toDataURL("image/png"), frame: frame.toDataURL("image/png")};
      }, v, TURN, PITCH, CHANGED, SKY_ONLY_Y, ROUNDS, FRAMES, PROBE, ALIGNED, STRICT);
      fs.writeFileSync(`${OUT}/${v.name}-turn.png`, Buffer.from(res.heat.split(",")[1], "base64"));
      fs.writeFileSync(`${OUT}/${v.name}-frame.png`, Buffer.from(res.frame.split(",")[1], "base64"));
      delete res.heat; delete res.frame;
      results[v.name] = res;
      console.log(v.name, JSON.stringify(res));
    }
    const ok = Object.entries(results).filter(([, r]) => r.checked < MIN_CHECKED || r.changedShare - r.redrawChanged / r.checked > LOOSE_SHARE || r.strictShare - r.strictRedraw > STRICT_SHARE).map(([k]) => k);
    if (ok.length) { console.log("clouds: sky shifts when the camera turns in:", ok.join(", ")); failed++; }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
