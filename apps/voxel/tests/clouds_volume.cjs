// The volumetric clouds are a fixed function of the world (owner msg 282), read on the GPU. Usage (cwd agents/.scratchpad/tools):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules RUN_TIMEOUT=900 bash browser_slot.sh node ../../../apps/voxel/tests/clouds_volume.cjs
// Checks, in software WebGL, with the cloud probe (src/game/clouds/probe.js) that runs the drawing shader's own density and interval functions:
//   1. the GPU's density at 2000 points equals the JS mirror (densityAt, the fog's) within the byte rounding of the textures;
//   2. the density at the same points is identical after the camera moved far away (the cell texture window refilled): the camera is not an input;
//   3. the march: the optical depth of a segment is the same from a ray starting further back and from the far end looking back (samples lie on planes fixed in cloud space),
//      and its error against a fine reference is a small share of the mean optical depth; the first version's scheme (samples counted from the slab entry, 3 steps) is printed for scale;
//   4. leaping over empty blocks changes nothing: the same frame with and without it (NO_LEAP) differs in no more than a few pixels;
//   5. samples a pixel the ray march takes (COUNT_SAMPLES) in four poses.
const puppeteer = require("puppeteer");
const assert = require("assert");

/** Tolerances: GPU against JS density (bytes of 1/255 in two textures), march error against the fine reference (share of the mean optical depth), the same ray from another origin, share of channels leaping may change. */
const DENSITY_TOLERANCE = 0.01, MARCH_ERROR_SHARE = 0.01, RAY_SHIFT_TOLERANCE = 1e-3, LEAP_CHANNEL_SHARE = 1e-4;
/** The first version's march for scale: this step in blocks counted from where the ray entered the slab (18 / 3 steps). */
const FIRST_VERSION_STEP = 6;

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 1800000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let failed = 0;
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 960, height: 540});
    page.on("pageerror", e => { console.log("[pageerror]", e.message); failed++; });
    page.on("console", m => { const t = m.text(); if (m.type() === "error" || /ERROR:|Shader Error/.test(t)) { console.log("[console]", t.slice(0, 400)); failed++; } });
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:49320/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    const res = await page.evaluate(async (FIRST_VERSION_STEP) => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), g = () => __voxel.game;
      __voxel.startWorld({name: "t", seed: "penguin", mode: "creative", time: 0.3});
      while (!g().world || g().loading || !g().hud) await wait(200);
      await wait(1500);
      const game = g(), r = game.renderer, gl = r.gl, ctx = gl.getContext(), W = ctx.drawingBufferWidth, H = ctx.drawingBufferHeight;
      game.manualClock = true; game.input.scripted = true;
      game.player.flying = true; game.player.body.vy = 0;
      window.__pose = null;
      const draw = r.render.bind(r);
      r.render = f => draw(window.__pose ? {...f, ...window.__pose, dt: 0, roll: 0} : f);
      r.handScene.visible = false;
      game.settings = {...game.settings, weather: false, graphics: 1, shadows: 1, rays: false, reflections: 0, volumetricClouds: true};
      game.applySettings();
      for (let i = 0; i < 4; i++) { game.advance(0.05); await wait(100); }
      const L = r.clouds, V = L.volume, base = L.uniforms.uBaseY.value, sky = {horizon: {x: 0.6, y: 0.7, z: 0.9}, dusk: 0, night: 0, day: 1}, out = {};
      const rnd = (() => { let s = 12345; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
      const norm = v => { const m = Math.hypot(...v); return v.map(x => x / m); };
      // a thick cloud near the eye: a cell of level 3 whose eight neighbours are at least level 2 (cloud space)
      const G = 64, wrap = t => ((t % G) + G) % G, d = L.data;
      let C = null, best = 1e9;
      for (let slot = 0; slot < G * G; slot++) {
        if (d[slot * 4] < 192) continue;
        const cx = L.owner[slot * 2], cz = L.owner[slot * 2 + 1];
        let ok = true; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (d[(wrap(cz + j) * G + wrap(cx + i)) * 4] < 128) ok = false;
        const dist = Math.hypot((cx + 0.5) * 16 - game.player.body.x, (cz + 0.5) * 16 - game.player.body.z);
        if (ok && dist < best) { best = dist; C = [(cx + 0.5) * 16, (cz + 0.5) * 16]; }
      }
      out.cloudCentre = C;
      const eyeA = [C[0] + L.drift.x, base + 5, C[1] + L.drift.y], eyeB = [eyeA[0] + 250, base - 30, eyeA[2] - 190];
      // 1 and 2: density
      const pts = []; for (let i = 0; i < 2000; i++) pts.push([C[0] - 120 + rnd() * 240, base + rnd() * 24, C[1] - 120 + rnd() * 240]);
      const asRays = ps => ps.map(p => ({origin: p, dir: [0, 1, 0], t0: 0, t1: 0}));
      L.update(eyeA, 1, sky); const gpuA = await V.probe(gl, asRays(pts)), cpu = pts.map(p => V.densityAt(p));
      L.update(eyeB, 1, sky); const gpuB = await V.probe(gl, asRays(pts));
      out.density = {points: pts.length, cloudy: cpu.filter(v => v > 0.01).length, gpuVsJsMaxErr: Math.max(...pts.map((_, i) => Math.abs(gpuA[i].density - cpu[i]))), cameraMovedMaxDiff: Math.max(...pts.map((_, i) => Math.abs(gpuA[i].density - gpuB[i].density)))};
      // 3: the march
      L.update(eyeA, 1, sky);
      const segs = []; for (let i = 0; i < 400; i++) segs.push({p: pts[i], d: norm([rnd() - 0.5, rnd() * 0.5 - 0.25, rnd() - 0.5]), len: 60 + rnd() * 60, back: 5 + rnd() * 80});
      const at = (s, t) => [s.p[0] + s.d[0] * t, s.p[1] + s.d[1] * t, s.p[2] + s.d[2] * t];
      const tauOf = async (opts, mk) => (await V.probe(gl, segs.map(mk), opts)).map(o => o.tau);
      const ref = new Array(segs.length).fill(0);
      for (let k = 0; k < 6; k++) (await V.probe(gl, segs.map(s => ({origin: s.p, dir: s.d, t0: k * 20, t1: Math.max(k * 20, Math.min(s.len, (k + 1) * 20))})), {stepLength: 0.5})).forEach((o, i) => { ref[i] += o.tau; });
      const rms = (x, y) => Math.sqrt(x.reduce((q, v, i) => q + (v - y[i]) ** 2, 0) / x.length), meanTau = ref.reduce((q, v) => q + v, 0) / ref.length;
      const march = {meanTau};
      for (const [name, entryPhase, step] of [["anchored", false, 2], ["firstVersion", true, FIRST_VERSION_STEP]]) {
        const o = {stepLength: step, entryPhase};
        const a = await tauOf(o, s => ({origin: s.p, dir: s.d, t0: 0, t1: s.len}));
        const back = await tauOf(o, s => ({origin: at(s, -s.back), dir: s.d, t0: s.back, t1: s.back + s.len}));
        const rev = await tauOf(o, s => ({origin: at(s, s.len), dir: s.d.map(x => -x), t0: 0, t1: s.len}));
        march[name] = {step, errorVsFine: rms(a, ref), errorShare: rms(a, ref) / meanTau, startedFurtherBackDiff: rms(a, back), fromTheFarEndDiff: rms(a, rev)};
      }
      out.march = march;
      // 4: leaping changes nothing
      const px = game.player.body.x, pz = game.player.body.z, ground = game.player.body.y + 1.6;
      const poses = {groundSky: {position: [px, ground, pz], yaw: 0, pitch: 0.32}, groundUp: {position: [px, ground, pz], yaw: 0.7, pitch: 0.9}, belowBase: {position: [px, base - 10, pz], yaw: 1, pitch: 0.2},
        aboveLooking: {position: [px, base + 60, pz], yaw: 3, pitch: -0.4}, nearCloud: {position: [C[0] + L.drift.x - 200, base + 14, C[1] + L.drift.y], yaw: 0, pitch: 0}};
      const grab = pose => { window.__pose = pose; game.draw(0); const b = new Uint8Array(W * H * 4); ctx.readPixels(0, 0, W, H, ctx.RGBA, ctx.UNSIGNED_BYTE, b); return b; };
      const setLeap = on => { V.material.defines = on ? {} : {NO_LEAP: 1}; V.material.needsUpdate = true; };
      const leap = {};
      for (const [name, pose] of Object.entries(poses)) {
        setLeap(true); const a = grab(pose), a2 = grab(pose); setLeap(false); const b = grab(pose); setLeap(true);
        let differ = 0; for (let i = 0; i < a.length; i++) if (a[i] === a2[i] && a[i] !== b[i]) differ++; // only where the same frame drawn twice agrees (birds and plants move between draws)
        leap[name] = {channelsDiffering: differ, share: differ / a.length};
      }
      out.leap = leap;
      // 5: samples a pixel
      const samples = {}, solo = new r.scene.constructor();
      for (const [name, pose] of Object.entries(poses)) {
        window.__pose = pose; L.update(pose.position, 1, sky); game.draw(0);
        const mat = V.material; mat.defines = {COUNT_SAMPLES: 1}; mat.blending = 0; mat.transparent = false; mat.needsUpdate = true;
        solo.add(V.mesh); V.mesh.visible = true; gl.setClearColor(0x000000, 0); gl.clear(true, true, true); gl.render(solo, r.camera);
        const b = new Uint8Array(W * H * 4); ctx.readPixels(0, 0, W, H, ctx.RGBA, ctx.UNSIGNED_BYTE, b);
        let n = 0, taken = 0, leaps = 0; for (let i = 0; i < W * H; i++) if (b[i * 4 + 3] > 0) { n++; taken += b[i * 4]; leaps += b[i * 4 + 2]; }
        samples[name] = {drawnShare: n / (W * H), samplesPerScreenPixel: taken / (W * H), leapsPerScreenPixel: leaps / (W * H)};
        mat.defines = {}; mat.blending = 1; mat.transparent = true; mat.needsUpdate = true; r.scene.add(V.mesh); gl.setClearColor(0x000000, 1);
      }
      out.samples = samples;
      return out;
    }, FIRST_VERSION_STEP);
    console.log(JSON.stringify(res, null, 1));
    assert.ok(res.density.cloudy > 100, "points in cloud to test");
    assert.ok(res.density.gpuVsJsMaxErr < DENSITY_TOLERANCE, `GPU density differs from the JS mirror by ${res.density.gpuVsJsMaxErr}`);
    assert.equal(res.density.cameraMovedMaxDiff, 0, "the density changed when the camera moved");
    assert.ok(res.march.anchored.errorShare < MARCH_ERROR_SHARE, `march error ${res.march.anchored.errorShare}`);
    assert.ok(res.march.anchored.startedFurtherBackDiff < RAY_SHIFT_TOLERANCE && res.march.anchored.fromTheFarEndDiff < RAY_SHIFT_TOLERANCE, "the march depends on where the ray starts");
    for (const [name, l] of Object.entries(res.leap)) assert.ok(l.share < LEAP_CHANNEL_SHARE, `leaping changed ${name}: ${l.share}`);
  } catch (e) { console.log("clouds_volume:", e.message); failed++; } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
