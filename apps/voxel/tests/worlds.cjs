// The world store in a real browser: the list of worlds in the real IndexedDB, the Worlds screen, Fork, Rename, Delete, the zip download and import (a real file chooser), the storage
// folder (a REAL FileSystemDirectoryHandle: the page's showDirectoryPicker is replaced by one that returns an OPFS folder, because no test can drive the operating system's picker;
// everything after the pick is the real API), "clear the browser's data" and loading the worlds back from the folder, an old one-slot autosave becoming a world, and a hosted
// world keeping its link (same link after a reload, a guest joins it, New link, a fork has none).
// Needs a SECURE origin for the folder part: http://127.0.0.1 or localhost (a LAN address on plain http has no folder API: the test also checks the plain words shown there when VOXEL_LAN_URL is given).
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://127.0.0.1:38417/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/worlds.cjs [outDir]
const puppeteer = require("puppeteer");
const fs = require("fs");
const os = require("os");
const path = require("path");

const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/host297/shots"));
const BASE = process.env.VOXEL_URL ?? "http://127.0.0.1:38417/";
const LAN_URL = process.env.VOXEL_LAN_URL ?? "";
const ROOM_TAG = `worlds${Date.now().toString(36)}`;
const LOAD_TIMEOUT_MS = 240000;
const SYNC_TIMEOUT_MS = 90000;
const SETTLE_MS = 600;
const FOLDER_NAME = "worlds-test-folder";
const SEED = "worldstest";
const HOST_ERA = 8;
fs.mkdirSync(OUT, {recursive: true});

const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0, pageErrors = 0;
/** Command. Prints one named check; counts failures. A fatal failure stops the test. */
function check(name, ok, detail = "", fatal = false) {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, detail);
  if (!ok && fatal) throw new Error(`fatal check failed: ${name}`);
}
async function until(page, fn, arg, timeout = SYNC_TIMEOUT_MS) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < timeout) { last = await page.evaluate(fn, arg); if (last) return last; await wait(250); }
  return last;
}

let browser;
const pages = [];
/** Command. Opens a page (a fresh tab of the one browser). */
async function openPage(name, url) {
  const page = await browser.newPage();
  pages.push(page);
  await page.setViewport({width: 1280, height: 900});
  const client = await page.createCDPSession();
  await client.send("Emulation.setFocusEmulationEnabled", {enabled: true});
  page.on("console", m => { if (m.type() === "error" && !/relay|WebSocket|Failed to load resource/.test(m.text())) console.log(`[${name} console]`, m.text().slice(0, 300)); });
  page.on("pageerror", e => { failed++; pageErrors++; console.log(`FAIL [${name} pageerror]`, e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")); });
  page.on("dialog", d => d.accept());
  await page.goto(url, {waitUntil: "load", timeout: LOAD_TIMEOUT_MS});
  return page;
}
const titleUrl = (extra = "", hash = "") => `${BASE}?backdrop=off&transport=local&room=${ROOM_TAG}${extra}${hash}`;
const gameReady = page => page.waitForFunction("window.__voxel", {timeout: LOAD_TIMEOUT_MS});
const playing = page => until(page, () => { const g = __voxel.game; return g.world && !g.loading && g.hud ? true : false; }, null, LOAD_TIMEOUT_MS);
const shot = async (page, name) => { await wait(SETTLE_MS); await page.screenshot({path: path.join(OUT, `${name}.png`)}); };

/** Command. Clicks the button whose text is exactly `text`, inside the row of a world when `worldId` is given. */
async function click(page, text, worldId = null) {
  const ok = await page.evaluate((t, id) => {
    const root = id ? document.querySelector(`[data-world="${id}"]`) : document;
    const b = [...root.querySelectorAll("button")].filter(x => x.textContent.trim() === t && !x.disabled).pop();
    if (!b) return false; b.click(); return true;
  }, text, worldId);
  if (!ok) throw new Error(`no enabled button "${text}"${worldId ? ` in world ${worldId}` : ""}`);
}
const rows = page => page.evaluate(() => [...document.querySelectorAll("[data-world]")].map(r => ({id: r.dataset.world, name: r.querySelector(".who")?.textContent, facts: r.querySelector(".facts")?.textContent})));
const rowsAfter = async (page, pred, timeout = 20000) => { const t0 = Date.now(); let r; while (Date.now() - t0 < timeout) { r = await rows(page); if (pred(r)) return r; await wait(200); } return r; };
const metas = page => page.evaluate(() => __voxel.worlds.list());
const folderFiles = page => page.evaluate(async name => {
  const root = await navigator.storage.getDirectory(), out = [];
  const walk = async (dir, prefix) => { for await (const [n, h] of dir.entries()) { if (h.kind === "directory") await walk(h, `${prefix}${n}/`); else out.push(`${prefix}${n}`); } };
  try { await walk(await root.getDirectoryHandle(name), ""); } catch (e) { if (e.name !== "NotFoundError") throw e; }
  return out.sort();
}, FOLDER_NAME);
/** Command. Replaces the folder picker by one that returns a real directory handle (OPFS), the same API object a picked folder is. */
const fakePicker = page => page.evaluate(name => { window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(name, {create: true}); }, FOLDER_NAME);

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "voxel-worlds-"));
  const downloads = fs.mkdtempSync(path.join(os.tmpdir(), "voxel-worlds-dl-"));
  browser = await puppeteer.launch({headless: "new", protocolTimeout: 300000, userDataDir: dataDir, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const fflate = await import("fflate");

  /* ---- an old one-slot autosave (the format of earlier versions) becomes a world, once ---- */
  const seeder = await openPage("seeder", `${BASE}sounds.html`);
  await seeder.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open("penguin-voxel-autosave", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("saves");
    req.onsuccess = () => {
      const text = JSON.stringify({format: "penguin-voxel-world", version: 2, name: "Old autosave", seed: "legacy", era: 1, mode: "survival", edits: [[0, [10, 3]]]});
      const tx = req.result.transaction("saves", "readwrite"); tx.objectStore("saves").put({name: "Old autosave", text, savedAt: Date.now() - 3600000, why: "timer"}, "latest");
      tx.oncomplete = () => { req.result.close(); resolve(); }; tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  }));
  await seeder.close();

  /* ---- the title screen of a browser with only the old autosave ---- */
  let page = await openPage("main", titleUrl());
  await gameReady(page);
  check("page is a secure context (the folder part needs it)", await page.evaluate(() => isSecureContext), BASE, true);
  await until(page, () => __voxel.worlds.list().then(l => l.length === 1), null, 20000);
  check("the old autosave became a world in the list", JSON.stringify(await page.evaluate(() => __voxel.worlds.list().then(l => l.map(m => m.name)))) === '["Old autosave"]');
  check("the old autosave database was deleted", await page.evaluate(async () => !(await indexedDB.databases()).some(d => d.name === "penguin-voxel-autosave")));
  const oldMeta = (await metas(page))[0];
  check("the adopted world keeps its saved time and edit count", Date.now() - oldMeta.savedAt > 3000000 && oldMeta.cells === 1, JSON.stringify(oldMeta));
  await until(page, () => [...document.querySelectorAll("button")].some(b => b.textContent.includes("Continue Old autosave, saved 1 h ago")), null, 20000);
  check("Continue names the newest world and how long ago", await page.evaluate(() => [...document.querySelectorAll("button")].some(b => b.textContent.includes("Continue Old autosave, saved 1 h ago"))));
  await page.reload({waitUntil: "load"}); await gameReady(page);
  check("a second load adopts nothing again", (await metas(page)).length === 1);

  /* ---- start a new world, change it, autosave ---- */
  await page.evaluate(era => __voxel.startWorld({name: "Test world", seed: "worldstest", era, mode: "survival"}), HOST_ERA);
  check("a new world is playing", await playing(page) === true, "", true);
  const spots = await page.evaluate(() => { const g = __voxel.game, s = g.player.spawn, x = Math.floor(s[0]), z = Math.floor(s[2]); return [1, 2, 3].map(i => [x + i * 2, g.world.topY(x + i * 2, z) + 1, z]); });
  for (const [x, y, z] of spots) await page.evaluate((x, y, z) => __voxel.game.world.setBlock(x, y, z, __voxel.ID.stone), x, y, z);
  check("autosave wrote the world", await page.evaluate(() => __voxel.game.autosave.now("test")) === true);
  const list1 = await metas(page);
  const main = list1.find(m => m.name === "Test world");
  check("the world is in the list with its seed, era and the 3 changed blocks", list1.length === 2 && main && main.seed === "worldstest" && main.era === HOST_ERA && main.cells === 3, JSON.stringify(main), true);
  const autosave2 = await page.evaluate(() => __voxel.game.autosave.now("test2"));
  const again = (await metas(page)).filter(m => m.name === "Test world");
  check("a second autosave updates the same world", autosave2 === true && again.length === 1 && again[0].id === main.id && again[0].createdAt === main.createdAt && again[0].savedAt >= main.savedAt);
  check("the world's folder files are not written (it is not in a folder)", (await folderFiles(page)).length === 0);

  /* ---- back to the title: a reload (the autosave on leaving is checked by the page's own pagehide path) ---- */
  await page.reload({waitUntil: "load"}); await gameReady(page);
  await until(page, () => [...document.querySelectorAll("button")].some(b => b.textContent.includes("Continue Test world")), null, 20000);
  check("after a reload Continue offers the world just played", await page.evaluate(() => [...document.querySelectorAll("button")].some(b => /Continue Test world, saved (just now|1 min ago)/.test(b.textContent))));

  /* ---- the Worlds screen ---- */
  await click(page, "Worlds");
  await page.waitForSelector("[data-world]");
  let r = await rowsAfter(page, x => x.length === 2);
  check("the Worlds screen lists both worlds, newest first, with their facts", r.length === 2 && r[0].name === "Test world" && /seed "worldstest".*3 changed blocks/.test(r[0].facts) && r[1].name === "Old autosave", JSON.stringify(r), true);
  check("the screen says where worlds are kept and the browser's promise", await page.evaluate(() => document.body.textContent.includes("Worlds are kept in this browser") && document.querySelector("[data-persistence]").textContent.length > 20), await page.evaluate(() => document.querySelector("[data-persistence]")?.textContent));
  await shot(page, "worlds-1-list");

  /* ---- fork ---- */
  await click(page, "Fork", main.id);
  r = await rowsAfter(page, x => x.length === 3);
  const fork = (await metas(page)).find(m => m.forkedFrom);
  check("Fork makes a new world named after the parent, that remembers it", r.length === 3 && fork && fork.name === "Test world fork" && fork.forkedFrom.id === main.id && fork.id !== main.id, JSON.stringify(fork), true);
  const forkText = await page.evaluate(async id => (await __voxel.worlds.get(id)).text, fork.id), mainText = await page.evaluate(async id => (await __voxel.worlds.get(id)).text, main.id);
  check("the fork has the same edits and state as the parent", forkText === mainText && JSON.parse(forkText).edits.length >= 1);
  check("the fork's row says it is a fork", (await rows(page)).find(x => x.id === fork.id).facts.includes('fork of "Test world"'));

  /* ---- rename ---- */
  await click(page, "Rename", fork.id);
  await page.waitForSelector(`[data-world="${fork.id}"] input`);
  await page.evaluate(id => document.querySelector(`[data-world="${id}"] input`).select(), fork.id);
  await page.keyboard.type("Side island"); await page.keyboard.press("Enter");
  r = await rowsAfter(page, x => x.some(w => w.name === "Side island"));
  check("Rename changes the name in the list", r.some(w => w.id === fork.id && w.name === "Side island"), JSON.stringify(r.map(w => w.name)));
  const startName = await page.evaluate(async id => (await __voxel.worlds.spec(id)).spec.name, fork.id);
  check("the game starts the renamed world under its new name", startName === "Side island", String(startName));

  /* ---- zip export: a real download ---- */
  const client = await page.createCDPSession();
  await client.send("Browser.setDownloadBehavior", {behavior: "allow", downloadPath: downloads});
  await click(page, "Zip", fork.id);
  let zipPath = "";
  for (let i = 0; i < 60 && !zipPath; i++) { await wait(250); zipPath = fs.readdirSync(downloads).find(f => f.endsWith(".zip")) ?? ""; }
  check("Zip downloads a file named after the world", zipPath === "side-island.penguin-world.zip", zipPath, true);
  const entries = Object.keys(fflate.unzipSync(new Uint8Array(fs.readFileSync(path.join(downloads, zipPath))))).sort();
  check("the zip holds the world's folder: world.json, state.json and edits", entries.some(e => e.endsWith("/world.json")) && entries.some(e => e.endsWith("/state.json")) && entries.some(e => /\/edits\/.*\.json$/.test(e)), entries.join(", "));

  /* ---- delete, then import the zip: the world comes back with its id ---- */
  await click(page, "Delete", fork.id); await click(page, "Delete for good", fork.id);
  r = await rowsAfter(page, x => x.length === 2);
  check("Delete (asked twice) removes the world", r.length === 2 && !r.some(w => w.id === fork.id));
  const chooser = page.waitForFileChooser();
  await click(page, "Import zip or world file");
  await (await chooser).accept([path.join(downloads, zipPath)]);
  r = await rowsAfter(page, x => x.length === 3);
  const back = (await metas(page)).find(m => m.id === fork.id);
  check("Import brings the zipped world back, same id, same name, same fork parent", r.length === 3 && back && back.name === "Side island" && back.forkedFrom?.id === main.id, JSON.stringify(back));
  const chooser2 = page.waitForFileChooser();
  await click(page, "Import zip or world file");
  await (await chooser2).accept([path.join(downloads, zipPath)]);
  r = await rowsAfter(page, x => x.length === 4);
  check("importing the same zip again makes another world and says so; it never replaces", r.length === 4 && r.filter(w => w.name === "Side island").length === 1 && r.some(w => w.name === "Side island (imported)") && await page.evaluate(() => document.body.textContent.includes("you already had a world with that id")), JSON.stringify(r.map(w => w.name)));
  const imported = (await metas(page)).find(m => m.name === "Side island (imported)");
  await click(page, "Delete", imported.id); await click(page, "Delete for good", imported.id);
  await rowsAfter(page, x => x.length === 3);

  /* ---- a damaged file is refused with the reason ---- */
  const junk = path.join(downloads, "junk.json"); fs.writeFileSync(junk, JSON.stringify({format: "penguin-voxel-world", version: 2, seed: "x", name: "Bad", edits: [[0, [999999999, 1]]]}));
  const chooser3 = page.waitForFileChooser();
  await click(page, "Import zip or world file");
  await (await chooser3).accept([junk]);
  await page.waitForFunction(() => document.body.textContent.includes("damaged edit"), {timeout: 20000});
  check("a damaged world file is refused with its reason and nothing is added", (await metas(page)).length === 3);
  await shot(page, "worlds-2-after-import");

  /* ---- the storage folder ---- */
  check("the folder section is shown (a secure page in Chromium)", await page.evaluate(() => !document.querySelector("[data-folder-unsupported]") && document.querySelector("[data-folder-state]").textContent === "No folder chosen."));
  await fakePicker(page);
  await click(page, "Choose folder");
  await until(page, () => document.querySelector("[data-folder-state]").textContent.includes("allowed"), null, 20000);
  check("choosing a folder shows it as allowed", await page.evaluate(() => document.querySelector("[data-folder-state]").textContent) === `Folder "${FOLDER_NAME}": allowed.`);
  await click(page, "Save to folder", main.id);
  await rowsAfter(page, x => x.find(w => w.id === main.id)?.facts.includes(`in folder ${FOLDER_NAME}/`));
  const files = await folderFiles(page);
  const dir = `test-world-${main.id.slice(0, 8).toLowerCase()}`;
  check("Save to folder writes the world as files", files.includes(`${dir}/world.json`) && files.includes(`${dir}/state.json`) && files.some(f => f.startsWith(`${dir}/edits/`)), files.join(", "), true);
  check("only that world is in the folder", files.every(f => f.startsWith(`${dir}/`)));
  await shot(page, "worlds-3-folder");
  // the folder keeps up with the game: play the world, change a block, autosave, read the folder
  await click(page, "Play", main.id);
  check("Play starts the stored world", await playing(page) === true, "", true);
  const extra = await page.evaluate(() => { const g = __voxel.game, s = g.player.spawn, x = Math.floor(s[0]) - 5, z = Math.floor(s[2]); const y = g.world.topY(x, z) + 1; g.world.setBlock(x, y, z, __voxel.ID.glass); return [x, y, z]; });
  await page.evaluate(() => __voxel.game.autosave.now("test3"));
  const savedFiles = await page.evaluate(async dir => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("worlds-test-folder"), d = await root.getDirectoryHandle(dir), e = await d.getDirectoryHandle("edits");
    let n = 0; for await (const [name, h] of e.entries()) n += JSON.parse(await (await h.getFile()).text()).reduce((s, [, flat]) => s + flat.length / 2, 0);
    return n;
  }, dir);
  check("a later autosave reaches the folder (the world has 4 changed blocks there now)", savedFiles === 4, `${savedFiles}`);

  /* ---- the browser's data is cleared: the folder still has the world ---- */
  await page.close();
  const wiper = await openPage("wiper", `${BASE}sounds.html`);
  await wiper.evaluate(() => new Promise((resolve, reject) => { const req = indexedDB.deleteDatabase("penguin-voxel-worlds"); req.onsuccess = resolve; req.onerror = () => reject(req.error); req.onblocked = () => reject(new Error("blocked")); }));
  await wiper.close();
  page = await openPage("main2", titleUrl()); await gameReady(page);
  await until(page, () => __voxel.worlds.list().then(l => l.length === 0), null, 20000);
  check("after the browser's data is cleared the list is empty (and the folder handle is forgotten with it)", (await metas(page)).length === 0 && await page.evaluate(() => __voxel.worlds.folder === null));
  check("the folder still holds the world", (await folderFiles(page)).includes(`${dir}/world.json`));
  check("the title offers no Continue, only Worlds", await page.evaluate(() => ![...document.querySelectorAll("button")].some(b => b.textContent.includes("Continue")) && [...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Worlds")));
  await click(page, "Worlds"); await page.waitForSelector("[data-folder-state]");
  await fakePicker(page);
  await click(page, "Choose folder");
  await until(page, () => document.querySelector("[data-folder-state]").textContent.includes("allowed"), null, 20000);
  await click(page, "Load worlds from folder");
  r = await rowsAfter(page, x => x.length === 1);
  const loaded = (await metas(page))[0];
  check("Load worlds from folder brings the world back with its own id, name and folder", r.length === 1 && loaded.id === main.id && loaded.name === "Test world" && loaded.folderName === dir && loaded.cells === 4, JSON.stringify(loaded), true);
  await click(page, "Play", main.id);
  check("the loaded world plays", await playing(page) === true, "", true);
  const blocksBack = await page.evaluate(([spots, extra]) => [...spots, extra].map(([x, y, z]) => __voxel.game.world.getBlock(x, y, z)), [spots, extra]);
  const ids = await page.evaluate(() => [__voxel.ID.stone, __voxel.ID.glass]);
  check("every block the player changed is back (3 stone, 1 glass)", JSON.stringify(blocksBack) === JSON.stringify([ids[0], ids[0], ids[0], ids[1]]), JSON.stringify([blocksBack, ids]));

  /* ---- hosted world: the world you open to friends is the one you picked, and its link stays with it ---- */
  await page.reload({waitUntil: "load"}); await gameReady(page);
  await until(page, () => __voxel.worlds.list().then(l => l.length === 1), null, 20000);
  await click(page, "Worlds"); await page.waitForSelector("[data-world]");
  await click(page, "Open to friends", main.id);
  const link1 = await until(page, () => __voxel.game.net.state.role === "host" && __voxel.game.net.state.link ? __voxel.game.net.state.link : false, null, LOAD_TIMEOUT_MS);
  check("Open to friends from the list starts that world and hosts it", typeof link1 === "string" && await page.evaluate(() => __voxel.game.name) === "Test world", String(link1), true);
  check("the Online dialog opens by itself and names the world", await until(page, () => document.body.textContent.includes('Your world is open to friends'), null, 30000) === true);
  const m1 = (await metas(page))[0];
  check("the link id is kept in the world's record", link1.endsWith(`#join=${m1.inviteId}`) && /^[A-Za-z0-9_-]{22}$/.test(m1.inviteId), `${link1} ${m1.inviteId}`);
  await shot(page, "worlds-4-hosting");
  const hash = link1.slice(link1.indexOf("#"));
  const guest = await openPage("guest", titleUrl("", hash)); await gameReady(guest);
  await guest.waitForSelector('input[aria-label="Player name"]', {timeout: LOAD_TIMEOUT_MS});
  await guest.evaluate(() => document.querySelector('input[aria-label="Player name"]').select()); await guest.keyboard.type("Guesty"); await guest.keyboard.press("Tab");
  await click(guest, "Join");
  check("a guest opening the link joins that very world", await playing(guest) === true, "", true);
  const gw = await guest.evaluate(() => ({seed: __voxel.game.seed, era: __voxel.game.world.era, name: __voxel.game.name}));
  check("the guest has the host's seed, era and name", gw && gw.seed === "worldstest" && gw.era === HOST_ERA && gw.name === "Test world", JSON.stringify(gw));
  // The village folk of the spawn change blocks near it within seconds (a farmer tills, the stone becomes turf), so the stored blocks are compared between the two pages, not with fixed ids.
  const diag = p => p.evaluate(([spots, extra]) => ({cells: __voxel.game.net.log?.cellCount, blocks: [...spots, extra].map(([x, y, z]) => __voxel.game.world.getBlock(x, y, z))}), [spots, extra]);
  let hostSide, guestSide;
  for (let i = 0; i < 120; i++) { [hostSide, guestSide] = [await diag(page), await diag(guest)]; if (JSON.stringify(hostSide) === JSON.stringify(guestSide)) break; await wait(500); }
  check("the guest holds every changed block of the stored world: the same count and the same blocks at the player's four changes", hostSide.cells > 4 && JSON.stringify(hostSide) === JSON.stringify(guestSide), JSON.stringify({host: hostSide, guest: guestSide}));
  await guest.close();
  // reload the host page: the same link opens the same world again
  await page.reload({waitUntil: "load"}); await gameReady(page);
  await until(page, () => __voxel.worlds.list().then(l => l.length === 1), null, 20000);
  await click(page, "Worlds"); await page.waitForSelector("[data-world]");
  check("the list says the world has a friends link", (await rows(page))[0].facts.includes("has a friends link"));
  await click(page, "Open to friends", main.id);
  const link2 = await until(page, () => __voxel.game.net.state.role === "host" && __voxel.game.net.state.link ? __voxel.game.net.state.link : false, null, LOAD_TIMEOUT_MS);
  check("after a reload the same world is opened with the SAME link", link2 === link1, `${link1} / ${link2}`, true);
  // New link changes the stored id
  await until(page, () => [...document.querySelectorAll("button")].some(b => b.textContent.trim() === "New link"), null, 30000);
  await click(page, "New link");
  const m3 = await until(page, ([id, old]) => __voxel.worlds.get(id).then(w => w.meta.inviteId !== old && w.meta.inviteId), [main.id, m1.inviteId], 20000);
  check("New link makes a new id and the record keeps it", typeof m3 === "string" && m3 !== m1.inviteId && (await page.evaluate(() => __voxel.game.net.state.link)).endsWith(m3), `${m1.inviteId} -> ${m3}`);
  // a fork of a hosted world has no link
  const forkOfHosted = await page.evaluate(id => __voxel.worlds.fork(id), main.id);
  check("a fork of a hosted world has its own id and no link", forkOfHosted.id !== main.id && forkOfHosted.inviteId === undefined);
  check("no page errors", pageErrors === 0, `${pageErrors}`);

  if (LAN_URL) {
    const lan = await openPage("lan", `${LAN_URL}?backdrop=off&transport=local`); await gameReady(lan);
    await click(lan, "Worlds"); await lan.waitForSelector("[data-folder-unsupported]");
    const why = await lan.evaluate(() => document.querySelector("[data-folder-unsupported]").textContent);
    check("on plain http the screen says plainly why there is no folder", /secure page \(https or localhost\).*plain http.*Export/.test(why), why);
    await shot(lan, "worlds-5-plain-http");
  }
  await browser.close();
  console.log(failed ? `${failed} FAILED` : "all checks passed");
  process.exit(failed ? 1 : 0);
})().catch(async err => { console.log("FAIL", err.stack || err.message); for (const p of pages) await p.screenshot({path: path.join(OUT, `fatal-${pages.indexOf(p)}.png`)}).catch(() => {}); await browser?.close().catch(() => {}); process.exit(1); });
