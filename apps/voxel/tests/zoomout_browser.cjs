// Zoom-out rendering check in a real browser (WP1, audit295): climb the launch-demo shuttle over the home world in steps, hold it there, capture frames and score the thin dark lines on the far land
// (hline, vline: lower is better; the far land walls made a grid of them) and the frame to frame difference. Saves a picture and a difference picture per height.
// Run (puppeteer needed on NODE_PATH): node zoomout_browser.cjs <build dir of the voxel app> <out dir>
// env: HEIGHTS (comma list of heights over the sea, default 300,1500,4000,8000,11500), FRAMES (frames per height), PITCH (look down, default -0.7), PRE (JS run in the page before the climb),
//      GRAPHICS (settings graphics level 0..2 for fancy, default the demo's), CAMERA (still | creep: shift the eye by 0.01 block between frames), NOUI (hide the HUD, default on)
const puppeteer = require("puppeteer");
const http = require("http");
const path = require("path");
const fs = require("fs");
const [BUILD, OUT] = process.argv.slice(2);
const MIME = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".woff2": "font/woff2", ".svg": "image/svg+xml"};
const server = http.createServer((req, res) => {
  const file = path.join(BUILD, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); res.end(); return; } res.writeHead(200, {"Content-Type": MIME[path.extname(file)] ?? "application/octet-stream"}); res.end(data); });
});
fs.mkdirSync(OUT, {recursive: true});
const t0 = Date.now(), ts = () => ((Date.now() - t0) / 1000).toFixed(1) + "s", sleep = ms => new Promise(r => setTimeout(r, ms));
const HEIGHTS = (process.env.HEIGHTS ?? "300,1500,4000,8000,11500").split(",").map(Number), FRAMES = Number(process.env.FRAMES ?? 4);
const SUSPECTS = (process.env.SUSPECTS ?? "").split(",").filter(Boolean), CAMERA = process.env.CAMERA ?? "still";
// each toggle is JS run in the page; "none" runs nothing. They switch one stage off at a time.
const TOGGLES = {
  none: "",
  noshadow: "__voxel.game.renderer.shadows.enabled = false; for (const m of [__voxel.game.renderer.shadows]) m.strength = 0;",
  noclouds: "__voxel.game.renderer.clouds.update = () => {}; __voxel.game.renderer.clouds.group && (__voxel.game.renderer.clouds.group.visible = false); __voxel.game.renderer.clouds.mesh && (__voxel.game.renderer.clouds.mesh.visible = false);",
  nofarland: "__voxel.game.farTerrain.group.visible = false;",
  nochunks: "__voxel.game.renderer.chunkGroup.visible = false;",
  nopost: "__voxel.game.renderer.post && (__voxel.game.renderer.post = null);",
};
(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r)); const PORT = server.address().port;
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 600000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 800, height: 450});
    if (process.env.NOUI !== "0") await page.evaluateOnNewDocument(() => { document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = "body > *:not(canvas):not(script) { visibility: hidden !important }"; document.head.appendChild(st); }); });
    page.on("pageerror", e => console.log(ts(), "PAGEERROR", (e.stack ?? e.message).slice(0, 900)));
    page.on("error", e => { console.log(ts(), "PAGE CRASHED", e.message); process.exit(2); });
    page.on("console", m => { const t = m.text(); if (m.type() === "error") console.log(ts(), "console", m.type(), t.slice(0, 400)); });
    if (process.env.GRAPHICS === "2") await page.evaluateOnNewDocument(() => { localStorage.setItem("penguin-voxel.settings", JSON.stringify({graphics: 2, quality: 2, shadows: 2, rays: true, reflections: 1, softEdges: true, surfaceDetail: false, volumetricClouds: true})); });
    await page.goto(`http://127.0.0.1:${PORT}/?demo=launch&theme=dark`, {waitUntil: "load"});
    await page.waitForFunction(() => window.__voxel?.game?.world && !window.__voxel.game.loading && window.__voxel.game.space, {timeout: 300000, polling: 500});
    await page.evaluate(() => { __voxel.game.input.scripted = true; });
    if (process.env.GRAPHICS) await page.evaluate(g => { const gm = __voxel.game; gm.applySettings ? gm.applySettings({graphics: Number(g)}) : null; }, process.env.GRAPHICS);
    await page.evaluate(p => { const g = __voxel.game; g.space.ship.root.visible = false; g.renderer.handScene.visible = false; g.player.pitch = p; window.__pitch = p; }, Number(process.env.PITCH ?? -0.7));
    if (process.env.PRE) await page.evaluate(process.env.PRE);
    console.log(ts(), "ready");
    // install the frame grabber and the pose setter in the page
    await page.evaluate(() => {
      window.__grab = async () => {
        const {blob, width, height} = await __voxel.game.renderer.capturePicture();
        const bmp = await createImageBitmap(blob), cv = new OffscreenCanvas(width, height), cx = cv.getContext("2d"); cx.drawImage(bmp, 0, 0);
        return cx.getImageData(0, 0, width, height).data;
      };
      window.__diff = (a, b) => {
        let sum = 0, over = 0; const n = a.length / 4;
        for (let i = 0; i < a.length; i += 4) { const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; sum += d; if (d > 8) over++; }
        return {mean: sum / n, over: over / n};
      };
      // thin dark line score of the bottom of the frame (where the land is at pitch -0.7): mean of how much a pixel is darker than BOTH pixels two away, along x and along y
      window.__lines = (a, w, h, y0) => {
        const L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = 0.299 * a[i * 4] + 0.587 * a[i * 4 + 1] + 0.114 * a[i * 4 + 2];
        let sx = 0, sy = 0, n = 0;
        for (let y = y0 + 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
          const i = y * w + x, v = L[i];
          sx += Math.max(0, Math.min(L[i - 2], L[i + 2]) - v); sy += Math.max(0, Math.min(L[i - 2 * w], L[i + 2 * w]) - v); n++;
        }
        return {hline: sx / n, vline: sy / n};
      };
      window.__diffPng = async () => { const a = window.__prev, b = window.__prev2, w = __voxel.game.renderer.canvas.width, h = __voxel.game.renderer.canvas.height, out = new ImageData(w, h);
        for (let i = 0; i < a.length; i += 4) { const d = Math.min(255, 8 * (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]))); out.data[i] = out.data[i + 1] = out.data[i + 2] = d; out.data[i + 3] = 255; }
        const cv = new OffscreenCanvas(w, h); cv.getContext("2d").putImageData(out, 0, 0); const blob = await cv.convertToBlob({type: "image/png"}); const buf = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s); };
      window.__png = async name => { const {blob} = await __voxel.game.renderer.capturePicture(); const buf = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s); };
      window.__setHeight = (h, dx = 0) => { __voxel.game.player.pitch = window.__pitch ?? __voxel.game.player.pitch; const g = __voxel.game, a = g.space.flown ?? g.space.ship, p = a.pos.slice(); const sea = 0; a.setPose([p[0] + dx, h, p[2]], a.quat); a.controller.vel && (a.controller.vel = [0, 0, 0]); return {mode: a.controller.mode, y: a.pos[1]}; };
    });
    const info = () => page.evaluate(() => { const g = __voxel.game, r = g.renderer, c = (g.space.flown ?? g.space.ship)?.controller; return {mode: c?.mode, height: Math.round(c?.height ?? -1), camY: Math.round(r.camera.position.y), near: r.camera.near, far: Math.round(r.camera.far), fogFar: Math.round(r.fog.far), reach: Math.round(g.farTerrain.reach ?? -1), farShown: g.farTerrain.shown, graphics: g.settings.graphics}; });
    console.log(ts(), "start", JSON.stringify(await info()));
    const results = [];
    for (const h of HEIGHTS) {
      for (const sus of ["none", ...SUSPECTS]) {
        if (sus !== "none" && !TOGGLES[sus]) { console.log("unknown toggle", sus); continue; }
        const set = await page.evaluate(h => window.__setHeight(h), h); // y in blocks
        if (TOGGLES[sus]) await page.evaluate(TOGGLES[sus]);
        await sleep(Number(process.env.SETTLE_MS ?? 14000)); // the far land builds in the worker
        await page.evaluate(h => window.__setHeight(h), h);
        await sleep(2500);
        const inf = await info();
        const diffs = [];
        let prev = await page.evaluate(async () => { window.__prev = await window.__grab(); return 1; });
        for (let i = 0; i < FRAMES; i++) {
          if (CAMERA === "creep") await page.evaluate(({h, i}) => window.__setHeight(h, 0.01 * (i + 1)), {h, i});
          else await page.evaluate(h => window.__setHeight(h), h);
          if (process.env.DBG) console.log(ts(), "dbg", JSON.stringify(await page.evaluate(() => { const g = __voxel.game, c = g.renderer.camera, ft = g.farTerrain; return {cam: [c.position.x, c.position.y, c.position.z], yaw: c.rotation.y, gen: ft.gen, id: ft.nextId, pending: ft.pending, time: g.renderer.time, tod: g.timeOfDay ?? null}; })));
          const d = await page.evaluate(async () => { const cur = await window.__grab(), d = window.__diff(window.__prev, cur); window.__prev2 = window.__prev; window.__prev = cur; return d; });
          diffs.push(d);
        }
        const mean = diffs.reduce((s, d) => s + d.mean, 0) / diffs.length, over = diffs.reduce((s, d) => s + d.over, 0) / diffs.length;
        const lines = await page.evaluate(() => { const r = __voxel.game.renderer.canvas; return window.__lines(window.__prev, r.width, r.height, Math.round(r.height * 0.69)); });
        const png = await page.evaluate(() => window.__png());
        fs.writeFileSync(path.join(OUT, `h${h}_${sus}.png`), Buffer.from(png, "base64"));
        fs.writeFileSync(path.join(OUT, `h${h}_${sus}_diff.png`), Buffer.from(await page.evaluate(() => window.__diffPng()), "base64"));
        const row = {h, sus, hline: +lines.hline.toFixed(3), vline: +lines.vline.toFixed(3), mean: +mean.toFixed(3), over: +over.toFixed(5), ...inf};
        results.push(row); console.log(ts(), "RESULT", JSON.stringify(row));
        if (TOGGLES[sus]) { await page.reload({waitUntil: "load"}); throw new Error("toggle needs a fresh page: run one suspect per run (SUSPECTS=" + sus + ")"); }
      }
    }
    fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 1));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.log("FAILED", e.stack ?? e); process.exit(1); });
