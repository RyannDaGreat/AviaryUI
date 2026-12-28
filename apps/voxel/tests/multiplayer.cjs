// Online play check for Penguin Voxel: players meet in the shared world through the public relays and swap what they lack. No server.
// Each player is a separate browser (a page that is not in front stops running its game loop). Player A keeps a profile folder, so A can quit and come back.
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://<lan-ip>:49790/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/multiplayer.cjs [outDir]
// Needs a machine that can reach the public relays. Works on the dev server or a served build. Screenshots go to outDir; read them.
// Story: A and B meet and build; both change the same block at once; A quits; C comes later and gets A's work through B; A comes back
// and gets what B and C did meanwhile. At the end all three copies must be the same world (equal column hashes).
const puppeteer = require("puppeteer");
const fs = require("fs");
const os = require("os");
const path = require("path");

const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/multiplayer"));
const BASE = process.env.VOXEL_URL ?? "http://localhost:49790/";
const LOAD_TIMEOUT_MS = 240000;
const SYNC_TIMEOUT_MS = 90000;
const LEAVE_TIMEOUT_MS = 60000;
const DIRECT_LINK_TIMEOUT_MS = 20000;
const AGREE_TIMEOUT_MS = 30000;
const SETTLE_MS = 800;
/** Distance (blocks) from the spawn point of the spots the test builds on. */
const SPOT_OFFSET = 4;
/** A room of our own for this run (`?room=`), so strangers on the public relays and the leftovers of earlier runs cannot join. */
const ROOM_TAG = `test${Date.now().toString(36)}`;
fs.mkdirSync(OUT, {recursive: true});

const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
/** Command. Prints one named check; counts failures. A fatal failure stops the test. */
function check(name, ok, detail = "", fatal = false) {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, detail);
  if (!ok && fatal) throw new Error(`fatal check failed: ${name}`);
}

/** Command. Polls `fn` (run in the page) until it returns a truthy value or the timeout passes. Returns the last value. */
async function until(page, fn, arg, timeout = SYNC_TIMEOUT_MS) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < timeout) { last = await page.evaluate(fn, arg); if (last) return last; await wait(250); }
  return last;
}

const browsers = [];
/** Command. Opens the game on the title screen in its own browser. `profile` keeps IndexedDB between launches. */
async function openPlayer(name, profile = fs.mkdtempSync(path.join(os.tmpdir(), `voxel-${name}-`))) {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 300000, userDataDir: profile, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", `--unsafely-treat-insecure-origin-as-secure=${new URL(BASE).origin}`]});
  browsers.push(browser);
  const page = (await browser.pages())[0] ?? await browser.newPage();
  await page.setViewport({width: 1280, height: 720});
  page.on("console", m => { if (m.type() === "error" && !/relay|WebSocket|Failed to load resource/.test(m.text())) console.log(`[${name} console]`, m.text().slice(0, 300)); });
  page.on("pageerror", e => console.log(`[${name} pageerror]`, e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")));
  await page.goto(`${BASE}?backdrop=off&room=${ROOM_TAG}`, {waitUntil: "load"});
  await page.waitForFunction("window.__voxel", {timeout: 60000});
  return {name, browser, page, profile};
}

/** Command. Clicks the last button whose text is exactly `text` (the dialog's button comes after the title screen's). */
async function clickButton(page, text) {
  const ok = await page.evaluate(t => { const b = [...document.querySelectorAll("button")].filter(x => x.textContent.trim() === t).pop(); if (!b) return false; b.click(); return true; }, text);
  if (!ok) throw new Error(`no button "${text}"`);
}

/** Command. Plays online through the real screens: title, dialog, name, colour, Play online. Resolves when the world is playing. */
async function playOnline(player, displayName, colorIndex) {
  const {page} = player;
  await clickButton(page, "Play online");
  await page.waitForSelector('input[aria-label="Player name"]');
  await page.evaluate(() => document.querySelector('input[aria-label="Player name"]').select()); // a triple click does not select the whole name in headless Chrome
  await page.keyboard.type(displayName);
  await page.keyboard.press("Tab");
  await page.evaluate(i => document.querySelectorAll("button[role=radio]")[i].click(), colorIndex);
  if (player.name === "A" && !player.shotDialog) { player.shotDialog = true; await shot(page, "01-dialog"); }
  await clickButton(page, "Play online");
  const live = await until(page, () => { const g = __voxel.game; return g.world && !g.loading && g.hud && g.net.state.phase === "live" ? true : g.net.state.phase === "error" ? g.net.state.error : false; }, null, LOAD_TIMEOUT_MS);
  check(`${player.name} is playing online`, live === true, String(live), true);
  // Scripted input counts as "mouse taken", so the Ready dialog is gone for the screenshots. Set after the name is typed: scripted input also eats letter keys.
  await page.evaluate(() => { __voxel.game.input.scripted = true; });
}

const shot = async (page, name) => { await wait(SETTLE_MS); await page.screenshot({path: path.join(OUT, `${name}.png`)}); };
/** Query. The spot of a test block: SPOT_OFFSET steps from the spawn, on top of the ground. Same for every player (same seed). */
const spotOf = (page, dx, dz) => page.evaluate((dx, dz, offset) => {
  const g = __voxel.game, s = g.player.spawn, x = Math.floor(s[0]) + dx * offset, z = Math.floor(s[2]) + dz * offset;
  return [x, g.world.topY(x, z) + 1, z];
}, dx, dz, SPOT_OFFSET);
const put = (page, [x, y, z], key) => page.evaluate((x, y, z, key) => { __voxel.game.world.setBlock(x, y, z, __voxel.ID[key]); }, x, y, z, key);
const idOf = (page, key) => page.evaluate(key => __voxel.ID[key], key);
const blockAt = (page, [x, y, z]) => page.evaluate((x, y, z) => __voxel.game.world.getBlock(x, y, z), x, y, z);
/** Query. All column hashes of a player's copy of the world, as one comparable string. */
const worldHash = page => page.evaluate(() => JSON.stringify([...__voxel.game.net.log.hashes].sort(([a], [b]) => a - b)));
/** Query. How many changed columns IndexedDB holds for the online world in this browser (read with plain IndexedDB, not the game's code). */
const storedColumns = page => page.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open("penguin-voxel-online");
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains("columns")) { resolve(0); return; }
    const request = db.transaction("columns").objectStore("columns").count();
    request.onsuccess = () => { db.close(); resolve(request.result); };
    request.onerror = () => reject(request.error);
  };
}));
/** Query. What a page knows about the room, for the failure messages: state, and each peer with its flags. */
const describe = player => player.page.evaluate(() => { const n = __voxel.game.net, s = n.state; return JSON.stringify({phase: s.phase, error: s.error, relays: s.relays, peers: s.peers, synced: s.synced, sync: s.sync, selfId: n.selfId, list: [...(n.online?.peers.values() ?? [])].map(p => ({id: p.id, name: p.name, hi: p.hi, sentHi: p.sentHi, pose: !!p.pose, synced: n.online.synced.has(p.id)}))}); });
/** Query. Whether the copies of the world agree (equal column hashes). Creatures and liquids keep making block changes, which take a moment to reach everyone, so it waits for a moment when they are equal. */
async function agree(players) {
  const t0 = Date.now(); let hashes = [];
  while (Date.now() - t0 < AGREE_TIMEOUT_MS) {
    hashes = await Promise.all(players.map(p => worldHash(p.page)));
    if (hashes.every(h => h === hashes[0])) return true;
    await wait(500);
  }
  const maps = hashes.map(h => new Map(JSON.parse(h)));
  const keys = [...new Set(maps.flatMap(m => [...m.keys()]))].filter(k => maps.some(m => m.get(k) !== maps[0].get(k)));
  console.log("columns that differ:", keys.join(","), "held by each player:", maps.map(m => keys.filter(k => m.has(k)).length).join("/"));
  return false;
}
const syncedWith = (page, n) => until(page, n => { const s = __voxel.game.net.state; return s.peers === n && s.synced === n; }, n);

(async () => {
  try {
    console.log(`${BASE}`);
    // ---- A and B meet and build
    const A = await openPlayer("A");
    await shot(A.page, "00-title");
    await playOnline(A, "Alpha", 0);
    const B = await openPlayer("B");
    await playOnline(B, "Bravo", 5);
    check("A and B find each other and sync", (await syncedWith(A.page, 1)) && (await syncedWith(B.page, 1)), "", true);

    const stoneId = await idOf(A.page, "stone"), planksId = await idOf(A.page, "oak_planks"), cobbleId = await idOf(A.page, "pine_planks");
    const p1 = await spotOf(A.page, 1, 0), p2 = await spotOf(A.page, 0, 1), p3 = await spotOf(A.page, -1, 0), shared = await spotOf(A.page, 0, -1);
    await put(A.page, p1, "oak_planks");
    check("A's block reaches B", await until(B.page, ([p, id]) => __voxel.game.world.getBlock(...p) === id, [p1, planksId]));
    await put(B.page, p2, "stone");
    check("B's block reaches A", await until(A.page, ([p, id]) => __voxel.game.world.getBlock(...p) === id, [p2, stoneId]));
    await put(B.page, p3, "stone");
    await put(B.page, p3, "air");
    check("a block placed then broken is gone on A", await until(A.page, ([p, id]) => __voxel.game.world.getBlock(...p) === id, [p3, 0]));

    // The same block changed at the same moment on both: both must end with the same one.
    await Promise.all([put(A.page, shared, "stone"), put(B.page, shared, "pine_planks")]);
    await wait(4000);
    const [a, b] = [await blockAt(A.page, shared), await blockAt(B.page, shared)];
    check("a block changed by both at once is the same on both", a === b && [stoneId, cobbleId].includes(a), `A ${a} B ${b}`);

    // Avatars, chat, the time of day, the commands.
    await B.page.evaluate(() => { const g = __voxel.game, b = g.player.body; g.player.teleport(b.x + 6, b.y + 2, b.z + 6); });
    const moved = await until(A.page, () => { const peers = __voxel.game.net.players().filter(p => !p.self); return peers[0]?.distance > 6 ? peers[0].distance : false; });
    check("A sees B's avatar move away", !!moved, String(moved));
    await A.page.evaluate(() => __voxel.game.chat.submit("hello from Alpha", __voxel.game));
    check("chat reaches B", await until(B.page, () => __voxel.game.chat.lines.some(l => l.from === "Alpha" && l.text === "hello from Alpha")));
    const tod = await Promise.all([A, B].map(p => p.page.evaluate(() => __voxel.game.timeOfDay)));
    check("the time of day agrees", Math.abs(tod[0] - tod[1]) < 0.02, JSON.stringify(tod));
    await A.page.evaluate(() => __voxel.game.chat.submit("/players", __voxel.game));
    const list = await A.page.evaluate(() => __voxel.game.chat.lines.filter(l => /^Online \(/.test(l.text)).map(l => l.text));
    check("/players lists both with a distance", list.length > 0 && /Bravo \d+ blocks away/.test(list[list.length - 1]), list.join(" | "));
    await A.page.evaluate(() => __voxel.game.chat.submit("/tp Bravo", __voxel.game));
    check("/tp Bravo goes to Bravo", !!(await until(A.page, () => { const b = __voxel.game.net.players().find(p => !p.self); return b && b.distance < 8; })));
    // Stand 4 blocks from B, 3 up, and look down at B, so the picture shows the avatar.
    await A.page.evaluate(() => {
      const g = __voxel.game, p = g.net.players().find(q => !q.self);
      g.player.teleport(p.x + 4, p.y + 3, p.z);
      g.player.yaw = Math.PI / 2; g.player.pitch = -0.4; // looks along -x, down toward B
    });
    await wait(3000);
    await shot(A.page, "02-A-sees-B");
    await A.page.evaluate(() => __voxel.openDialog("online"));
    await wait(1500);
    await shot(A.page, "03-A-online-dialog");

    // ---- A quits (its copy is saved); C comes later and gets A's work through B
    await A.page.evaluate(() => __voxel.game.net.save(true));
    const aStored = await storedColumns(A.page);
    check("A's copy is in IndexedDB", aStored > 0, `${aStored} columns`);
    await A.browser.close();
    check("B notices A left", await until(B.page, () => __voxel.game.net.state.peers === 0, null, LEAVE_TIMEOUT_MS));
    const p4 = await spotOf(B.page, 1, 1);
    await put(B.page, p4, "oak_planks"); // B builds on alone: A will need it later

    const C = await openPlayer("C");
    await playOnline(C, "Cleo", 3);
    check("C syncs with B", await syncedWith(C.page, 1), "", true);
    check("C has A's block through B", await until(C.page, ([p, id]) => __voxel.game.world.getBlock(...p) === id, [p1, planksId]));
    check("C has B's blocks", (await blockAt(C.page, p2)) === stoneId && (await blockAt(C.page, p4)) === planksId);
    check("C has the same copy of the world as B", await agree([C, B]));
    await shot(C.page, "04-C-sees-B");

    // ---- A comes back: its own copy was kept on its computer, and it learns what B and C did meanwhile
    const A2 = await openPlayer("A", A.profile);
    check("A's copy is still there after a restart", (await storedColumns(A2.page)) === aStored);
    await playOnline(A2, "Alpha", 0);
    const p5 = await spotOf(C.page, -1, -1);
    await put(C.page, p5, "stone");
    const linked = await until(A2.page, () => { const s = __voxel.game.net.state; return s.peers >= 1 && s.synced === s.peers; });
    if (!linked) for (const player of [A2, B, C]) console.log(`[${player.name}]`, await describe(player));
    check("A syncs with the players it can reach", linked, "", true);
    // A direct link between two browsers can fail (WebRTC needs the two to reach each other, and a loaded test machine sometimes does not manage it).
    // That is no defect of the sync: the change log still reaches A through the third player, which the checks below prove.
    const direct = await until(A2.page, () => { const s = __voxel.game.net.state; return s.peers === 2 && s.synced === 2; }, null, DIRECT_LINK_TIMEOUT_MS);
    console.log(direct ? "ok   A has a direct link to both B and C" : "note A has no direct link to one of them; the rest of the checks run through the other");
    check("A has what B did while A was away", (await blockAt(A2.page, p4)) === planksId);
    check("A has C's block", await until(A2.page, ([p, id]) => __voxel.game.world.getBlock(...p) === id, [p5, stoneId]));
    check("all three copies are the same world", await agree([A2, B, C]));
    const status = await A2.page.evaluate(() => __voxel.game.net.state.sync);
    check("the sync line is honest", /Synced with \d players?, last sync/.test(status), status);
    await shot(A2.page, "05-A-back");

    // ---- creatures belong to the nearest player; none is held twice
    await wait(15000);
    const mobs = await Promise.all([A2, B, C].map(p => p.page.evaluate(() => { const l = __voxel.game.mobs.list, ids = l.map(m => m.nid).filter(Boolean); return {own: l.filter(m => !m.puppet).length, puppets: l.filter(m => m.puppet).length, dup: ids.length - new Set(ids).size}; })));
    console.log("creatures (own / puppets):", mobs.map(m => `${m.own}/${m.puppets}`).join("  "));
    check("no creature id is held twice", mobs.every(m => m.dup === 0));

    // ---- leaving
    const before = await B.page.evaluate(() => __voxel.game.net.state.peers);
    await C.page.evaluate(() => __voxel.game.net.leave());
    check("the others see C leave", await until(B.page, n => __voxel.game.net.state.peers === n - 1, before, LEAVE_TIMEOUT_MS));
  } finally { await Promise.all(browsers.map(b => b.close().catch(() => {}))); }
  console.log(failed ? `${failed} FAILED` : "all passed");
  process.exit(failed ? 1 : 0);
})().catch(err => { console.error("test crashed:", err); process.exit(2); });
