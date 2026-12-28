// Hosted worlds, two real pages: one player opens an offline world to friends, a second opens the invite link and joins THAT world. Real UI (the Online dialog, the Join card),
// real game, real Chromium; the players talk over the `local` transport (a BroadcastChannel, so both pages are in ONE browser). It proves the logic and the screens; it cannot prove
// NAT, TURN or the public relays (see multiplayer.cjs for the relays on one machine).
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://127.0.0.1:47315/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/hosted.cjs [outDir]
// Story: the host builds a block, opens the world to friends and gets a link; a guest opens it, joins, sees the block and the host's era; edits go both ways; the host sets the
// time and forces storm weather and the guest follows; a Commons player in the same room tag never meets them; a guest on an older page version is refused in plain words;
// the host makes a new link (the guest is dropped); the host stops sharing. Screenshots go to outDir; read them.
const puppeteer = require("puppeteer");
const fs = require("fs");
const os = require("os");
const path = require("path");

const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/host296/shots"));
const BASE = process.env.VOXEL_URL ?? "http://127.0.0.1:47315/";
/** The transport the pages use: the local BroadcastChannel by default; TRANSPORT=relay uses the public relays and WebRTC (the pages are still in one browser on one machine, so there is no NAT between them). */
const TRANSPORT = process.env.TRANSPORT === "relay" ? "" : "&transport=local";
const LOAD_TIMEOUT_MS = 240000;
const SYNC_TIMEOUT_MS = 90000;
const SETTLE_MS = 800;
/** Distance (blocks) from the spawn point of the spots the test builds on. */
const SPOT_OFFSET = 4;
/** The world era the host's world is made with: the guest must get the same one (a number other than the default 1). */
const HOST_ERA = 8;
/** How far (blocks) the guest is sent away to check that far creatures are not sent: well beyond any view distance. */
const FAR_BLOCKS = 400; // beyond what the host sends a guest (about 160 blocks at view 7)
/** How far apart (as a share of a day) host and guest clocks may be after the host's message: 5 seconds of a 720 second day. */
const TIME_TOLERANCE = 5 / 720;
/** How far apart (seconds) the weather clocks may be (the guest eases a difference under 3 s). */
const WEATHER_TOLERANCE_S = 4;
/** A room of our own for this run (`?room=`), so leftovers of earlier runs cannot join. */
const ROOM_TAG = `host${Date.now().toString(36)}`;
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

let browser;
const pages = [];
/** Command. Opens a page in the one browser. Every page believes it is in front, so none stops its game loop. */
async function openPage(name, query, hash = "") {
  const page = await browser.newPage();
  pages.push(page);
  await page.setViewport({width: 1280, height: 720});
  const client = await page.createCDPSession();
  await client.send("Emulation.setFocusEmulationEnabled", {enabled: true});
  page.on("console", m => { if (m.type() === "error" && !/relay|WebSocket|Failed to load resource/.test(m.text())) console.log(`[${name} console]`, m.text().slice(0, 300)); });
  page.on("pageerror", e => { failed++; console.log(`FAIL [${name} pageerror]`, e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")); });
  await page.goto(`${BASE}?backdrop=off${TRANSPORT}&room=${ROOM_TAG}${query}${hash}`, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
  await page.waitForFunction("window.__voxel", {timeout: LOAD_TIMEOUT_MS});
  return page;
}

/** Command. Clicks the last button whose text is exactly `text`. */
async function clickButton(page, text) {
  const ok = await page.evaluate(t => { const b = [...document.querySelectorAll("button")].filter(x => x.textContent.trim() === t).pop(); if (!b) return false; b.click(); return true; }, text);
  if (!ok) throw new Error(`no button "${text}"`);
}
/** Command. Types a name into the dialog's name field. */
async function typeName(page, displayName) {
  await page.waitForSelector('input[aria-label="Player name"]');
  await page.evaluate(() => document.querySelector('input[aria-label="Player name"]').select());
  await page.keyboard.type(displayName);
  await page.keyboard.press("Tab");
}
const shot = async (page, name) => { await wait(SETTLE_MS); await page.screenshot({path: path.join(OUT, `${name}.png`)}); };
const playing = page => until(page, () => { const g = __voxel.game; return g.world && !g.loading && g.hud ? true : false; }, null, LOAD_TIMEOUT_MS);
const scripted = page => page.evaluate(() => { __voxel.game.input.scripted = true; });
const netState = page => page.evaluate(() => { const s = __voxel.game.net.state; return {phase: s.phase, role: s.role, peers: s.peers, synced: s.synced, link: s.link, hostName: s.hostName, hostHere: s.hostHere, error: s.error, region: s.region, players: s.players.map(p => p.name)}; });
/** Query. The spot of a test block: SPOT_OFFSET steps from the spawn, on top of the ground. */
const spotOf = (page, dx, dz) => page.evaluate((dx, dz, offset) => { const g = __voxel.game, s = g.player.spawn, x = Math.floor(s[0]) + dx * offset, z = Math.floor(s[2]) + dz * offset; return [x, g.world.topY(x, z) + 1, z]; }, dx, dz, SPOT_OFFSET);
const put = (page, [x, y, z], key) => page.evaluate((x, y, z, key) => { __voxel.game.world.setBlock(x, y, z, key === "air" ? 0 : __voxel.ID[key]); }, x, y, z, key);
const idOf = (page, key) => page.evaluate(key => __voxel.ID[key], key);
const blockAt = (page, [x, y, z]) => page.evaluate((x, y, z) => __voxel.game.world.getBlock(x, y, z), x, y, z);
const blockIs = (page, spot, id) => until(page, ([x, y, z, id]) => __voxel.game.world.getBlock(x, y, z) === id, [...spot, id]);
const sky = page => page.evaluate(() => { const g = __voxel.game; return {tod: g.timeOfDay, days: g.sundries.days, t: g.weather.t, forced: g.weather.forced, running: g.weather.running}; });
const dayDiff = (a, b) => Math.abs(((b - a + 1.5) % 1) - 0.5);

(async () => {
  browser = await puppeteer.launch({headless: "new", protocolTimeout: 300000, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "voxel-hosted-")), args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", `--unsafely-treat-insecure-origin-as-secure=${new URL(BASE).origin}`]});

  /* ---- the host: an offline world of its own, with one block built before anyone is invited ---- */
  const host = await openPage("host", `&seed=hostedworld&era=${HOST_ERA}&mode=survival`);
  check("host: an offline world is playing", await playing(host) === true, "", true);
  check("host: offline, the role is solo and there is no link", await host.evaluate(() => __voxel.game.net.role === "solo" && __voxel.game.net.link === ""));
  const before = await spotOf(host, 1, 0), stoneId = await idOf(host, "stone"), glassId = await idOf(host, "glass"), planksId = await idOf(host, "oak_planks");
  await put(host, before, "stone");
  await host.evaluate(() => { __voxel.openDialog("online"); });
  await host.waitForSelector('input[aria-label="Player name"]');
  await typeName(host, "Hosty");
  await shot(host, "01-host-dialog-before");
  check("host: the dialog offers Open to friends", await host.evaluate(() => [...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Open to friends")), "", true);
  await clickButton(host, "Open to friends");
  const hs = await until(host, () => __voxel.game.net.state.role === "host" && __voxel.game.net.state.link ? __voxel.game.net.state.link : false, null, 30000);
  check("host: the world is open and the dialog shows an invite link", typeof hs === "string" && /^https:\/\/ryanndagreat\.github\.io\/AviaryUI\/voxel\/#join=[A-Za-z0-9_-]{22}$/.test(hs), String(hs), true);
  check("host: the Copy and New link buttons are there", await host.evaluate(() => ["Copy", "New link", "Stop sharing"].every(t => [...document.querySelectorAll("button")].some(b => b.textContent.trim() === t))));
  check("host: the link field shows the link", await host.evaluate(l => document.querySelector('input[aria-label="Invite link"]')?.value === l, hs));
  await shot(host, "02-host-dialog-open");
  const link = hs, hash = link.slice(link.indexOf("#"));
  await host.evaluate(() => { document.querySelector(".modal-close, button[aria-label=Close]")?.click(); });
  await scripted(host);

  /* ---- the guest opens the link ---- */
  const guest = await openPage("guest", "", hash);
  await guest.waitForSelector('input[aria-label="Player name"]', {timeout: LOAD_TIMEOUT_MS});
  check("guest: the invite link opens the Join card", await guest.evaluate(() => [...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Join")), "", true);
  await typeName(guest, "Guesty");
  await shot(guest, "03-guest-join-card");
  await clickButton(guest, "Join");
  check("guest: the world starts after the host's welcome", await playing(guest) === true, "", true);
  await scripted(guest);
  check("guest: the page address no longer holds the link", await guest.evaluate(() => !location.hash.includes("join=")));
  const gs = await until(guest, () => { const s = __voxel.game.net.state; return s.phase === "live" && s.peers === 1 && s.synced === 1 ? true : false; });
  check("guest: live, one other player, in step with the host", gs === true, JSON.stringify(await netState(guest)), true);
  const hs2 = await until(host, () => { const s = __voxel.game.net.state; return s.peers === 1 && s.synced === 1 ? true : false; });
  check("host: sees one guest, in step", hs2 === true, JSON.stringify(await netState(host)), true);
  const gst = await netState(guest), hst = await netState(host);
  check("guest: role guest, host's name shown, host here", gst.role === "guest" && gst.hostName === "Hosty" && gst.hostHere === true, JSON.stringify(gst));
  check("guest: not in a region room (the hosted world has none)", gst.region === "" || gst.region === null, String(gst.region));
  check("host: role host, sees the guest by name", hst.role === "host" && hst.players.includes("Guesty"), JSON.stringify(hst));
  const worlds = await Promise.all([host, guest].map(p => p.evaluate(() => { const g = __voxel.game; return {seed: g.seed, era: g.world.era, name: g.name, mode: g.player.mode}; })));
  check("guest: same seed and era as the host", worlds[0].seed === worlds[1].seed && worlds[0].era === worlds[1].era && worlds[1].era === HOST_ERA, JSON.stringify(worlds));
  check("guest: the host's world name and mode", worlds[1].name === worlds[0].name && worlds[1].mode === worlds[0].mode, JSON.stringify(worlds[1]));
  check("guest: sees the block the host built BEFORE opening the world", await blockIs(guest, before, stoneId) === true, `got ${await blockAt(guest, before)}`);
  await shot(guest, "04-guest-in-host-world");

  /* ---- edits go both ways ---- */
  const hostBuilt = await spotOf(host, 0, 1), guestBuilt = await spotOf(host, 0, -1);
  await put(host, hostBuilt, "glass");
  check("host's new block reaches the guest", await blockIs(guest, hostBuilt, glassId) === true, `got ${await blockAt(guest, hostBuilt)}`);
  await put(guest, guestBuilt, "oak_planks");
  check("guest's new block reaches the host", await blockIs(host, guestBuilt, planksId) === true, `got ${await blockAt(host, guestBuilt)}`);
  await put(guest, before, "air");
  check("guest breaking the block built before opening reaches the host (the seed does not win over later edits)", await blockIs(host, before, 0) === true, `got ${await blockAt(host, before)}`);

  /* ---- the same time of day and weather ---- */
  await host.evaluate(() => { __voxel.game.timeOfDay = 0.31; }); // the host sets the time (a guest cannot: /time is refused for it)
  await until(guest, tol => { const g = __voxel.game; return Math.abs(((0.31 - g.timeOfDay + 1.5) % 1) - 0.5) < tol; }, TIME_TOLERANCE, 20000);
  let [hk, gk] = [await sky(host), await sky(guest)];
  check("guest follows the host's time of day after the host sets it", dayDiff(hk.tod, gk.tod) < TIME_TOLERANCE, `host ${hk.tod.toFixed(4)} guest ${gk.tod.toFixed(4)}`);
  const guestCmd = await guest.evaluate(() => __voxel.game.chat.submit("/time set night", __voxel.game)); // false: refused
  await host.evaluate(() => { __voxel.game.weather.set("storm"); });
  const stormOnGuest = await until(guest, () => __voxel.game.weather.forced === "storm", null, 20000);
  check("guest gets the host's forced storm", stormOnGuest === true);
  [hk, gk] = [await sky(host), await sky(guest)];
  check("guest's weather clock is within a few seconds of the host's", Math.abs(hk.t - gk.t) < WEATHER_TOLERANCE_S, `host ${hk.t.toFixed(1)} guest ${gk.t.toFixed(1)}`);
  check("guest: the day count and time still agree", dayDiff(hk.tod, gk.tod) < TIME_TOLERANCE && hk.days === gk.days, `host ${hk.tod.toFixed(4)}/${hk.days} guest ${gk.tod.toFixed(4)}/${gk.days}`);
  await host.evaluate(() => { __voxel.game.weather.set("auto"); });
  check("guest gets the host's weather back to automatic", await until(guest, () => __voxel.game.weather.forced === null, null, 20000) === true);
  await host.evaluate(() => { __voxel.game.timeOfDay = 0.9; }); // a jump across the day
  await until(guest, tol => { const g = __voxel.game; return Math.abs(((0.9 - g.timeOfDay + 1.5) % 1) - 0.5) < tol; }, TIME_TOLERANCE, 20000);
  check("guest follows a time jump of the host (sleep or /time)", dayDiff((await sky(host)).tod, (await sky(guest)).tod) < TIME_TOLERANCE);
  const guestTime = await guest.evaluate(() => { try { return __voxel.game.net.timeLocked; } catch (e) { return e.message; } });
  check("guest cannot set the time with /time (the time is the host's)", guestTime === true && guestCmd === false, `refused: ${guestCmd === false}`);
  check("host can set the time (its own world)", await host.evaluate(() => !__voxel.game.net.timeLocked));

  /* ---- creatures far from a guest are not sent to it (the host sends each guest what it would draw) ---- */
  const sentTo = () => host.evaluate(() => { const g = __voxel.game, p = [...g.net.online.peers.values()].find(q => q.hi); return {sent: p?.simKeys?.size ?? -1, owned: g.mobs.list.filter(m => !m.puppet).length, view: p?.view ?? null}; });
  const sees = await until(host, () => { const p = [...__voxel.game.net.online.peers.values()].find(q => q.hi); return p && p.view !== undefined && (p.simKeys?.size ?? 0) > 0; }, null, 60000);
  const nearInfo = await sentTo();
  check("host: the guest said how far it sees, and the creatures near it are sent", sees === true && nearInfo.view > 0, JSON.stringify(nearInfo));
  await guest.evaluate(d => { __voxel.game.net.moveTo(d, 80, d); }, FAR_BLOCKS);
  await until(guest, () => !__voxel.game.loading, null, 180000); // the game sends nothing while the new place loads (net.update runs only after loading)
  const none = await until(host, () => { const p = [...__voxel.game.net.online.peers.values()].find(q => q.hi); return p !== undefined && (p.simKeys?.size ?? 0) === 0; }, null, 60000);
  const farInfo = await sentTo();
  check("host: a guest far away is sent none of the creatures the host owns", none === true && farInfo.owned > 0, JSON.stringify(farInfo));
  await guest.evaluate(() => { const g = __voxel.game, s = g.player.spawn; g.net.moveTo(s[0], s[1], s[2]); });
  await until(guest, () => !__voxel.game.loading, null, 180000);
  const back = await until(host, () => { const p = [...__voxel.game.net.online.peers.values()].find(q => q.hi); return p !== undefined && (p.simKeys?.size ?? 0) > 0; }, null, 30000);
  check("host: back near the creatures, the guest is sent them again", back === true, JSON.stringify(await sentTo()));

  /* ---- a Commons player with the same room tag never meets the host or the guest ---- */
  const commons = await openPage("commons", "");
  await clickButton(commons, "Play online");
  await typeName(commons, "Public");
  await clickButton(commons, "Play online");
  check("Commons player: playing", await until(commons, () => { const g = __voxel.game; return g.world && !g.loading && g.hud && g.net.state.phase === "live" ? true : false; }, null, LOAD_TIMEOUT_MS) === true, "", true);
  await wait(6000);
  const cs = await netState(commons);
  check("Commons player: in a region room, alone, never meets a hosted world", cs.role === "online" && cs.peers === 0 && cs.region !== "" && cs.region !== null, JSON.stringify(cs));
  check("host and guest still only see each other", (await netState(host)).peers === 1 && (await netState(guest)).peers === 1);

  /* ---- a guest whose page is older than the host is told so in plain words ---- */
  const old = await openPage("old", "", hash);
  await old.waitForSelector('input[aria-label="Player name"]', {timeout: LOAD_TIMEOUT_MS});
  await old.evaluate(() => { __voxel.game.net.appVersion = "1.0.0"; });
  await typeName(old, "Oldy");
  await clickButton(old, "Join");
  const text = await until(old, () => { const a = document.querySelector("[role=alert]"); return a?.textContent ?? false; }, null, 30000);
  check("old page: told the world runs a newer version", typeof text === "string" && /newer version/.test(text) && /Reload/.test(text), String(text));
  check("old page: back to solo, not half joined", await old.evaluate(() => __voxel.game.net.role === "solo"));
  await shot(old, "05-old-version");
  await old.close();

  /* ---- a new link drops the guest, then the host stops sharing ---- */
  await commons.close(); // pages of one browser share one renderer process and its heap: a world needs about 3 GB, so the pages that are no longer needed go before the next world starts
  await host.evaluate(() => __voxel.game.net.newLink());
  const newLink = await host.evaluate(() => __voxel.game.net.state.link);
  check("host: a new link is a different link", newLink !== link && newLink.includes("#join="), newLink);
  check("host: the guest of the old link is gone", await until(host, () => __voxel.game.net.state.peers === 0, null, 20000) === true);
  check("guest (old link): lost the host, keeps playing the world it has", await until(guest, () => !__voxel.game.net.state.hostHere, null, 30000) === true);
  await guest.close();
  const hostWorks = await host.evaluate(() => { const g = __voxel.game; return g.world && g.net.role === "host"; });
  check("host: still playing its world", hostWorks === true);
  const newHash = newLink.slice(newLink.indexOf("#"));
  const guest2 = await openPage("guest2", "", newHash);
  await typeName(guest2, "Guesty2");
  await clickButton(guest2, "Join");
  const joined2 = await playing(guest2);
  check("guest 2: the new link works", joined2 === true, JSON.stringify(await netState(guest2)), true);
  check("guest 2: has everything the host built", await blockIs(guest2, hostBuilt, glassId) === true);
  await host.evaluate(() => __voxel.game.net.leave());
  check("host: stopped sharing, the world is its own again", await host.evaluate(() => __voxel.game.net.role === "solo" && __voxel.game.world && __voxel.game.net.link === ""));
  check("guest 2: told that the host is gone", await until(guest2, () => !__voxel.game.net.state.hostHere, null, 30000) === true);
  await shot(guest2, "06-host-left");

  console.log(failed ? `\n${failed} CHECKS FAILED` : "\nall checks passed");
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch(async err => { console.error("TEST ERROR", err); for (const p of pages) await p.screenshot({path: path.join(OUT, `error-${pages.indexOf(p)}.png`)}).catch(() => {}); await browser?.close().catch(() => {}); process.exit(1); });
