// Browser check: at the moment of the sound, the tool head of each Frontier act meets what it works on (touches it: not short, not through), and is at its closest then.
// Measured on the real creature's rig in the running game (helpers/work_probe.js, window.QA.contact). Usage: node work_contact.cjs <base url>
// Not covered here: mine, quarry, chop (worksee2's files, failing today), farm acts (the head meets a crop cell that exists only on some days and fields), farm repair, cast, bind.
const puppeteer = require("puppeteer"), path = require("node:path"), assert = require("node:assert/strict");
const BASE = process.argv[2], LOAD_MS = 900000, SETTLE_MS = 3000;
/** Blocks the head may be short of the surface at the sound (touch means about zero) and deepest inside it (a pick or blade sinks into earth or a pot; not through a wall). Invented, not approved by owner. */
const MAX_SHORT = 0.1, MAX_INSIDE = 0.25;
/** The head must be this close to its closest approach (blocks) at the sound, so the sound is the blow and not the swing before or after. Invented, not approved by owner. */
const AT_CLOSEST = 0.03;
/** [job, act, window of the day to look in, block name the head must meet (null: any)] */
// The smith is on the rig (smith.js): the head touching the bar on the plate is checked for four bodies in tests/rig_shops.mjs, so it is no case here.
const CASES = [["papermaker", "stir", [0.15, 0.38], "cauldron"], ["pyrotechnist", "stir", [0.15, 0.38], "cauldron"], ["fisher", "dig_bait", [0.17, 0.4], "dirt"],
  ["baker", "bake", [0.02, 0.3], null], ["sawyer", "saw", [0.02, 0.3], null]];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: LOAD_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let errors = 0;
  try {
    const page = await browser.newPage();
    page.on("pageerror", e => { errors++; console.log("pageerror", e.message.slice(0, 300)); });
    await page.goto(`${BASE}?demo=frontier&scripted=1&theme=dark`, {waitUntil: "load", timeout: LOAD_MS});
    await page.waitForFunction("window.__voxel && __voxel.game && __voxel.game.world && !__voxel.game.loading && __voxel.game.hud", {timeout: LOAD_MS, polling: 500});
    await sleep(SETTLE_MS);
    await page.addScriptTag({path: path.join(__dirname, "helpers", "work_probe.js")});
    const day = (await page.evaluate(() => QA.init())).daySeconds;
    for (const [job, act, [from, to], key] of CASES) {
      const found = await page.evaluate(async (job, act, from, to) => {
        for (const id of QA.byJob(job)) { const run = QA.scan(id, from, to).find(r => r.act === act); if (run) return {id, run}; }
        return null;
      }, job, act, from, to);
      assert.ok(found, `no ${job} does ${act} between ${from} and ${to} of the day`);
      await page.evaluate((id, tod) => QA.visit(id, tod), found.id, (found.run.round ? found.run.stroke0 : found.run.tod) + 0.3 / day);
      const c = await page.evaluate((id, act) => QA.contact(id, act), found.id, act);
      assert.ok(c.contacts.length && c.contacts.every(x => x.target), `${job} ${act}: the tool head was measured: ${JSON.stringify(c).slice(0, 200)}`);
      for (const x of c.contacts) {
        assert.ok(x.gap <= MAX_SHORT && x.gap >= -MAX_INSIDE, `${job} ${act} at ${x.t}s: the head is ${x.gap} blocks from ${x.targetKey} (must be ${-MAX_INSIDE}..${MAX_SHORT})`);
        if (key) assert.equal(x.targetKey, key, `${job} ${act}: the head meets ${x.targetKey}, not ${key}`);
      }
      assert.ok(c.sweep.contactAt !== undefined && c.contacts[0].gap <= c.sweep.localMin + AT_CLOSEST, `${job} ${act}: at the sound the head is ${c.contacts[0].gap}, but gets to ${c.sweep.localMin} within the blow`);
      console.log(`ok   ${job} ${act}: head ${c.contacts.map(x => x.gap).join(", ")} from ${c.contacts[0].targetKey}, closest within the blow ${c.sweep.localMin}`);
    }
    // the road crew at the front of a stretch under construction pounds the road itself
    const crew = await page.evaluate(() => QA.toCrew());
    assert.ok(crew.shown, `a road crew is shown at the front of a stretch (${crew.works} stretches under way)`);
    const cc = await page.evaluate(() => QA.contact(QA.crewMob(), "pound"));
    assert.ok(cc.contacts.length && cc.contacts.every(x => x.gap <= MAX_SHORT && x.gap >= -MAX_INSIDE && x.targetKey === "path"), `road crew: the hammer meets the road: ${JSON.stringify(cc.contacts).slice(0, 300)}`);
    assert.ok(cc.contacts[0].gap <= cc.sweep.localMin + AT_CLOSEST, "road crew: at the sound the hammer is at its closest to the road");
    console.log(`ok   road crew pound: head ${cc.contacts.map(x => x.gap).join(", ")} from ${cc.contacts[0].targetKey}, closest within the blow ${cc.sweep.localMin}`);
    assert.equal(errors, 0, "page errors");
    console.log("work contact: ok");
  } finally { await browser.close(); }
})().catch(e => { console.error("FAILED", e.message); process.exit(1); });
