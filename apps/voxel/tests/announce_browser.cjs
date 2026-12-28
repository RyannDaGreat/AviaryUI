// Banner and chime count in the real game (owner msg 251). Opens a demo (default buddy_meadow), then runs two 60 game-second loops of movement
// round the start: first with the OLD rule patched in (every zone change rings), then with the shipped rule. Counts banners (bannerT rising) and
// zone chimes (game.sound calls of bst_zone_up / bst_zone_down). Prints one JSON line per loop.
// Usage (cwd agents/.scratchpad/tools): VOXEL_URL=http://127.0.0.1:33417/ DEMO=buddy_meadow NODE_PATH=$PWD/node_modules RUN_TIMEOUT=900 bash browser_slot.sh node ../../../apps/voxel/tests/announce_browser.cjs
const puppeteer = require("puppeteer");

const BASE = process.env.VOXEL_URL ?? "http://127.0.0.1:33417/";
const DEMO = process.env.DEMO ?? "buddy_meadow";
const VIEW = {width: 960, height: 540};
const LOAD_TIMEOUT_MS = 500000;
/** The loop: game seconds, game seconds per step, walking speed (blocks/s), and the loop's radius (blocks) round the start. */
const LOOP_SECONDS = 60, STEP_S = 0.1, WALK_SPEED = 5, LOOP_RADIUS = 28;

/** Runs in the page. Walks the loop and returns the counts. `old` patches the pre-251 rule in. */
async function run({old, seconds, step, speed, radius}) {
  const g = __voxel.game, b = g.player.body, bst = g.bestiary;
  const zones = await import("/src/game/bestiary/zones.js"), ann = await import("/src/game/bestiary/announce.js");
  const realWatch = Object.getPrototypeOf(bst).watchZone;
  if (old) {
    // the rule before msg 251: any change of zone key shows the banner and rings
    bst.watchZone = function () {
      const zone = zones.zoneAt(g.world.terrain, this.sites.values(), b.x, b.z);
      if ((zone?.key ?? null) === (this.zone?.key ?? null)) return;
      const was = this.zone;
      this.zone = zone; this.shown = zone;
      if (!zone) return;
      this.bannerT = 4.5;
      g.sound(was && zone.danger < was.danger ? "bst_zone_down" : "bst_zone_up");
    };
  } else delete bst.watchZone;
  bst.zone = null; bst.shown = null; bst.bannerT = 0; bst.ann = ann.startAnnouncer(); bst.clock = 0; bst.zoneT = 0;
  const origin = {x: b.x, z: b.z}, names = [], chimes = [], startZone = zones.zoneAt(g.world.terrain, bst.sites.values(), b.x, b.z, [...bst.places.values()])?.key;
  const realSound = g.sound.bind(g);
  g.sound = (name, ...rest) => { if (String(name).startsWith("bst_zone")) chimes.push(name); return realSound(name, ...rest); };
  g.manualClock = true; // frames draw but do not move the world; `advance` does (world.update runs inside it)
  let banners = 0, prev = 0;
  const circumference = 2 * Math.PI * radius, laps = seconds * speed / circumference;
  for (let t = 0; t < seconds; t += step) {
    const a = 2 * Math.PI * laps * t / seconds, r = radius * (0.55 + 0.45 * Math.cos(t * 0.37)); // a loop that drifts in and out
    b.x = origin.x + r * Math.cos(a); b.z = origin.z + r * Math.sin(a);
    g.advance(step);
    if (bst.bannerT > prev) { banners++; names.push(bst.shown?.name); }
    prev = bst.bannerT;
  }
  g.sound = realSound; g.manualClock = false;
  delete bst.watchZone;
  const gx = Math.floor(b.x), gz = Math.floor(b.z), diag = {y: +b.y.toFixed(1), surfaceY: g.world.terrain.surfaceY(gx, gz), sky: g.world.getLight(gx, Math.floor(b.y) + 1, gz).sky};
  return {rule: old ? "before" : "after", startZone, diag, seconds, banners, chimes: chimes.length, names, place: [...bst.places.keys()].filter(k => !k.startsWith("gym_") && k !== "tank_arena"), start: [origin.x, origin.z].map(v => Math.round(v))};
}

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 900000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    const errors = [];
    const page = await browser.newPage();
    await page.setViewport(VIEW);
    await page.evaluateOnNewDocument(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
    page.on("pageerror", e => errors.push("pageerror: " + e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(`${BASE}?demo=${DEMO}&scripted=1&backdrop=off`, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
    await page.waitForFunction("window.__voxel && window.__voxel.game.world && !window.__voxel.game.loading && window.__voxel.game.hud", {timeout: LOAD_TIMEOUT_MS});
    const t1 = await page.evaluate(() => __voxel.game.playTime);
    await page.waitForFunction(t => __voxel.game.playTime >= t + 4, {timeout: LOAD_TIMEOUT_MS, polling: 200}, t1);
    const args = {seconds: LOOP_SECONDS, step: STEP_S, speed: WALK_SPEED, radius: LOOP_RADIUS};
    for (const old of [true, false]) console.log(JSON.stringify(await page.evaluate(run, {...args, old})));
    console.log(errors.length ? "console errors:\n" + errors.slice(0, 8).join("\n") : "no console errors");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
