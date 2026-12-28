// Demo start checker (browser). Loads every demo (or the ones named in IDS) in one headless browser, one after the other, runs the checks of
// src/game/startcheck.js on the live world (subject in view and not hidden, standing on solid ground, no lava or drop or wall ahead), and takes a
// screenshot to OUT/<id>.png. Read the screenshots: the numbers do not replace looking.
// Usage (cwd agents/.scratchpad/tools): VOXEL_URL=http://localhost:49822/ OUT=../voxel2/fix2/demos IDS=city,mine NODE_PATH=$PWD/node_modules timeout 3000 bash browser_slot.sh node ../../../apps/voxel/tests/demos.cjs
// Exit code 1 when any demo fails. Needs the dev server (the page imports the block table and the check by URL).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const BASE = process.env.VOXEL_URL ?? "http://localhost:49822/";
const OUT = path.resolve(process.env.OUT ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/demos"));
const IDS = process.env.IDS ? process.env.IDS.split(",") : null;
const VIEW = {width: 1280, height: 720};
/** Seconds of play time to wait after the world is ready so the player has landed (the check compares the height then and at the end). */
const SETTLE_S = 4;
/** The load limit for one demo (software WebGL under load is slow). */
const LOAD_TIMEOUT_MS = 500000;
/** Falling more than this many blocks in SETTLE_S means the start was in mid-air. */
const MAX_SETTLE_FALL = 1.5;
/** Two creatures closer than this (blocks) stand in one spot: they never separate. */
const STACKED_MOBS = 0.05;
const wait = ms => new Promise(r => setTimeout(r, ms));

/** Runs in the page. Returns the measurements of the current start. */
async function measure(id) {
  const {blocks} = __voxel.modules.blocks, {checkDemoStart} = __voxel.modules.arrival;
  const g = __voxel.game, p = g.player, b = p.body, w = g.world, cam = g.renderer.camera;
  const demo = __voxel.DEMOS.find(d => d.id === id);
  // the airship deck is an entity: the world holds no solid block under the feet there, so the ground checks are skipped like for a flying start
  const r = checkDemoStart({getBlock: (x, y, z) => w.getBlock(x, y, z), blocks, feet: [b.x, b.y, b.z], eyeHeight: p.eyeHeight, yaw: p.yaw, pitch: p.pitch, flying: !!p.flying || !!demo.spec.airship, onGround: !!b.onGround, subject: demo.subject, fov: cam.fov, aspect: cam.aspect || 16 / 9});
  return {id, pos: [b.x, b.y, b.z].map(v => +v.toFixed(2)), yaw: +p.yaw.toFixed(2), pitch: +p.pitch.toFixed(2), flying: !!p.flying, hp: p.health, mobPositions: g.mobs.list.map(m => [m.kind, m.body.x, m.body.y, m.body.z]), ...r};
}

(async () => {
  fs.mkdirSync(OUT, {recursive: true});
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 600000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const results = [];
  try {
    const errors = [];
    /** Command. A fresh page for every demo (a page that loaded many worlds in a row sometimes never finishes the next load). */
    const openPage = async () => {
      const page = await browser.newPage();
      await page.setViewport(VIEW);
      await page.evaluateOnNewDocument(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
      page.on("pageerror", e => errors.push("pageerror: " + e.message));
      page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
      return page;
    };
    let page = await openPage();
    await page.goto(`${BASE}?scripted=1&backdrop=off`, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
    await page.waitForFunction("window.__voxel", {timeout: LOAD_TIMEOUT_MS});
    const ids = IDS ?? await page.evaluate(() => __voxel.DEMOS.map(d => d.id));
    await page.close();
    for (const id of ids) {
      const t0 = Date.now();
      errors.length = 0;
      let r;
      try {
        console.log(`... ${id}: opening`);
        page = await openPage();
        await page.goto(`${BASE}?demo=${id}&scripted=1&backdrop=off`, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
        await page.waitForFunction("window.__voxel && window.__voxel.game.world && !window.__voxel.game.loading && window.__voxel.game.hud", {timeout: LOAD_TIMEOUT_MS});
        console.log(`... ${id}: loaded after ${Math.round((Date.now() - t0) / 1000)} s`);
        const [y0, t1] = await page.evaluate(() => [__voxel.game.player.body.y, __voxel.game.playTime]);
        await page.waitForFunction((t1, s) => __voxel.game.playTime >= t1 + s, {timeout: LOAD_TIMEOUT_MS, polling: 200}, t1, SETTLE_S);
        r = await page.evaluate(measure, id);
        r.fell = +(y0 - r.pos[1]).toFixed(2);
        if (r.fell > MAX_SETTLE_FALL) r.problems.push(`fell ${r.fell} blocks in the first ${SETTLE_S} s (started in mid-air)`);
        const stacked = r.mobPositions.filter((m, i) => r.mobPositions.some((n, j) => j < i && Math.hypot(m[1] - n[1], m[2] - n[2], m[3] - n[3]) < STACKED_MOBS));
        if (stacked.length) r.problems.push(`${stacked.length} creatures stand exactly on another (${stacked[0][0]})`);
        delete r.mobPositions;
        await page.screenshot({path: path.join(OUT, `${id}.png`)});
      } catch (e) {
        r = {id, problems: [`checker error: ${e.message}`]};
      }
      await page.close().catch(e => console.log("close failed:", e.message));
      r.errors = [...errors];
      if (errors.length) r.problems.push(`${errors.length} console errors: ${errors[0].slice(0, 120)}`);
      r.seconds = Math.round((Date.now() - t0) / 1000);
      results.push(r);
      console.log(r.problems.length ? "FAIL" : "ok  ", id.padEnd(16), r.problems.join("; "), JSON.stringify({pos: r.pos, yaw: r.yaw, subject: r.subject, ahead: r.ahead, s: r.seconds}));
      fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 1));
    }
  } finally { await browser.close(); }
  const bad = results.filter(r => r.problems.length);
  console.log(`${results.length - bad.length}/${results.length} demos pass`);
  process.exit(bad.length ? 1 : 0);
})();
