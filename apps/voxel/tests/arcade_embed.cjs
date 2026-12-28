// Arcade cabinets in the real game, with the games next to it. Serves a static copy of the suite (voxel from a build folder, every other app from the repo's docs/) the way
// GitHub Pages does, opens a cabinet, and checks the overlay: the right sibling app in the frame, the keyboard in it, the pointer released, Escape (inside the frame) and the
// Close button closing it, the frame gone afterwards (so the game and its sound stop), the game's own hub button closing it, and all six games loading without a console error.
// A second server holds the voxel build alone with a dev-server style fallback page, to check the plain "games open when the suite is hosted" message.
//
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   NODE_PATH=$PWD/node_modules node <repo>/apps/voxel/tests/arcade_embed.cjs <voxel build folder> [outDir]
//   build folder: `npx vite build --outDir <folder> --emptyOutDir` in apps/voxel (it holds index.html and assets/).
const puppeteer = require("puppeteer");
const http = require("http");
const fs = require("fs");
const path = require("path");

const BUILD = path.resolve(process.argv[2] ?? "");
const OUT = path.resolve(process.argv[3] ?? path.join(__dirname, "../../../agents/.scratchpad/city289_arcade/out/embed"));
const DOCS = path.resolve(__dirname, "../../../docs");
if (!fs.existsSync(path.join(BUILD, "index.html"))) throw new Error(`pass the voxel build folder (with index.html) as the first argument, got "${process.argv[2]}"`);
fs.mkdirSync(OUT, {recursive: true});

const PROTOCOL_TIMEOUT_MS = 900000;
/** The machine runs at a high load, so pages and a world take minutes to come up. */
const PAGE_WAIT_MS = 600000, FRAME_WAIT_MS = 120000;
/** Ports for the two servers: a free one in the range kept for these helpers (the first free one from a random start). */
const PORT_FIRST = 33000, PORT_COUNT = 6000;
const MIME = {".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".txt": "text/plain", ".swf": "application/octet-stream", ".webp": "image/webp", ".ico": "image/x-icon"};
const GAMES = [["pinball", "Penguin Pinball"], ["tanks", "Penguin Artillery"], ["platform", "Penguin Platformer"], ["arcade", "Penguin Arcade"], ["retro", "Penguin Retro"], ["dominoes", "Penguin Dominoes"]];

/** Query. A static file server: `route(urlPath)` gives a file path (or null for 404). A directory serves its index.html; no X-Frame-Options, like GitHub Pages. */
function serve(route, fallbackPage = null) {
  return http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file = route(urlPath);
    if (file && fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!urlPath.endsWith("/")) { res.writeHead(301, {Location: `${urlPath}/`}); res.end(); return; }
      file = path.join(file, "index.html");
    }
    if (!file || !fs.existsSync(file)) {
      if (fallbackPage) { res.writeHead(200, {"Content-Type": "text/html"}); res.end(fs.readFileSync(fallbackPage)); return; }
      res.writeHead(404); res.end("Not found"); return;
    }
    res.writeHead(200, {"Content-Type": MIME[path.extname(file)] ?? "application/octet-stream"});
    fs.createReadStream(file).pipe(res);
  });
}
/** Command. Listens on the first free port from a random start in the helpers' range. @returns {Promise<number>} the port */
async function listen(server) {
  const start = PORT_FIRST + Math.floor(Math.random() * PORT_COUNT);
  for (let k = 0; k < PORT_COUNT; k++) {
    const port = PORT_FIRST + ((start - PORT_FIRST + k) % PORT_COUNT);
    const ok = await new Promise(resolve => { server.once("error", () => resolve(false)); server.listen(port, "0.0.0.0", () => resolve(true)); });
    if (ok) return port;
  }
  throw new Error("no free port");
}
/** Pure function. The file under a root for a URL path ("" is refused: no path may leave the root). */
const under = (root, urlPath) => { const file = path.join(root, urlPath); return file.startsWith(root) ? file : null; };

/** Page-side helpers (the same as the other browser tests of the game). */
const HELPERS = () => {
  const g = () => __voxel.game;
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    frames: (n = 1) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    async sim(seconds) { for (let left = seconds; left > 1e-9; left -= 0.05) { g().advance(Math.min(left, 0.05)); await T.frames(1); } },
    async load(spec) {
      g().manualClock = false;
      if (g().settings.camera !== 0) g().setSettings({camera: 0});
      __voxel.startWorld(spec); g().input.scripted = true;
      const w0 = performance.now(), LOAD_MS = 240000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - w0 > LOAD_MS) throw new Error(`world did not load in ${LOAD_MS} ms`); await T.wait(100); }
      g().manualClock = true;
      await T.sim(0.3);
    },
  };
};

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/** Command. Opens the game page at a base URL, waits for the app and installs the helpers. */
async function openGame(browser, url, errors) {
  const page = await browser.newPage();
  await page.setViewport({width: 1280, height: 720});
  page.on("console", m => { if (m.type() === "error") errors.push(`[console] ${m.text().slice(0, 300)}`); });
  page.on("pageerror", e => errors.push(`[pageerror] ${e.message}`));
  page.on("error", e => errors.push(`[tab crashed] ${e.message}`));
  await page.goto(`${url}?theme=dark&backdrop=off`, {waitUntil: "load", timeout: PAGE_WAIT_MS});
  await page.waitForFunction("window.__voxel", {timeout: PAGE_WAIT_MS});
  await page.evaluate(HELPERS);
  return page;
}
/** Command. A flat stone arena with every cabinet in a row, two blocks ahead of the player (fronts toward the player), the player facing them. */
const buildArena = () => page => page.evaluate(async () => {
  await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.3});
  const g = __voxel.game, {ID} = __voxel.modules.blocks, b = g.player.body;
  const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
  for (let x = x0 - 10; x <= x0 + 10; x++) for (let z = z0 - 8; z <= z0 + 8; z++) {
    for (let y = y0 - 3; y < y0; y++) g.world.setBlock(x, y, z, ID.stone);
    for (let y = y0; y < y0 + 8; y++) g.world.setBlock(x, y, z, 0);
  }
  const ids = ["pinball", "tanks", "platform", "arcade", "retro", "dominoes"];
  ids.forEach((id, i) => g.world.setBlock(x0 - 5 + 2 * i, y0, z0 - 3, ID[`arcade_cab_${id}_s`]));
  window.P = {x0, y0, z0, ids};
  g.mobs.clear();
  g.player.teleport(x0 + 0.5, y0, z0 + 0.5); g.player.yaw = 0; g.player.pitch = 0;
  await T.sim(1.5);
  g.player.teleport(x0 + 0.5, y0, z0 + 0.5); g.player.yaw = 0; g.player.pitch = 0;
});
/** Command. Aims at cabinet number i of the row and right clicks it, like the player (the world is held still by the test clock). */
const clickCabinet = (page, i) => page.evaluate(async (i, aim) => {
  const g = __voxel.game, {x0, y0, z0, ids} = P;
  g.player.teleport(x0 - 5 + 2 * i + 0.5, y0, z0 + 0.5); g.player.yaw = 0; g.player.pitch = -aim;
  g.interact.update(0.05);
  const target = g.interact.target;
  if (target?.id !== __voxel.ID[`arcade_cab_${ids[i]}_s`]) throw new Error(`not aimed at cabinet ${ids[i]}: ${JSON.stringify(target)}`);
  g.interact.use(null);
  await T.sim(0.2);
}, i, AIM_DOWN);
/** How far the player looks down to aim at the middle of a cabinet three blocks ahead from eye height (radians; negative pitch looks down). */
const AIM_DOWN = 0.3;
const dialogState = page => page.evaluate(() => ({open: !!document.querySelector('dialog[open][aria-label$=" cabinet"]'), frames: document.querySelectorAll("iframe").length, stack: __voxel.escapeStack(), uiOpen: __voxel.game.uiOpen,
  note: document.querySelector(".cabinet-note")?.textContent ?? null, active: document.activeElement?.tagName ?? null}));
const waitFor = (page, fn, what, ms = FRAME_WAIT_MS) => page.waitForFunction(fn, {timeout: ms}).catch(() => { throw new Error(`timed out waiting for: ${what}`); });
/** Command. Waits until the cabinet is closed all the way: dialog shut, its frame removed by the app, the menu released (the close event runs a moment after the dialog shuts). */
const waitClosed = (page, what) => waitFor(page, () => !document.querySelector('dialog[open][aria-label$=" cabinet"]') && !document.querySelector("iframe") && !__voxel.game.uiOpen, what);
const gameFrame = page => page.frames().find(f => f !== page.mainFrame());
const shot = (page, name) => page.screenshot({path: path.join(OUT, `${name}.png`)});

(async () => {
  const hosted = serve(u => under(u.startsWith("/voxel/") || u === "/voxel" ? BUILD : DOCS, u.startsWith("/voxel") ? u.slice("/voxel".length) : u));
  const dev = serve(u => under(BUILD, u), path.join(BUILD, "index.html"));
  const hostedPort = await listen(hosted), devPort = await listen(dev);
  console.log(`hosted suite: http://127.0.0.1:${hostedPort}/voxel/   voxel alone (dev-style fallback): http://127.0.0.1:${devPort}/`);
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  const errors = [];
  try {
    /* ---------- hosted: the suite is next to the game ---------- */
    const page = await openGame(browser, `http://127.0.0.1:${hostedPort}/voxel/`, errors);
    await buildArena()(page);
    await shot(page, "1-row-of-cabinets");

    await clickCabinet(page, 0);
    await waitFor(page, () => document.querySelector("iframe.cabinet-frame"), "the frame");
    await waitFor(page, () => document.querySelector("iframe.cabinet-frame").contentDocument?.title === "Penguin Pinball", "Penguin Pinball in the frame");
    await new Promise(r => setTimeout(r, 1500));
    let state = await dialogState(page);
    check("right click on the pinball cabinet opens a dialog with one frame", state.open && state.frames === 1, JSON.stringify(state));
    check("the dialog is a layer of the Escape stack and holds the pointer (menu open)", state.stack.some(s => s.includes("Pinball cabinet")) && state.uiOpen === true, JSON.stringify(state.stack));
    check("the frame holds the sibling by a relative path (../pinball/)", await page.evaluate(() => document.querySelector("iframe.cabinet-frame").getAttribute("src").endsWith("/pinball/") && new URL(document.querySelector("iframe.cabinet-frame").src).pathname === "/pinball/"));
    check("the keyboard is in the frame", state.active === "IFRAME" && await page.evaluate(() => document.querySelector("iframe.cabinet-frame").contentDocument.hasFocus()));
    check("the pointer is not locked while it is open", await page.evaluate(() => document.pointerLockElement === null));
    await shot(page, "2-pinball-open");

    await page.keyboard.press("Escape");  // a real key press: it goes to the focused frame, which forwards it
    await waitClosed(page, "Escape (pressed inside the frame) closing the dialog");
    state = await dialogState(page);
    check("Escape inside the frame closes the dialog, takes its layer off and removes the frame", !state.open && state.frames === 0 && state.stack.length === 0, JSON.stringify(state));
    check("the game has the menu released again (uiOpen false)", state.uiOpen === false);
    check("only the game page is left (the frame's document is gone, so its audio stops)", page.frames().length === 1, `${page.frames().length} frames`);

    await clickCabinet(page, 1);
    await waitFor(page, () => document.querySelector("iframe.cabinet-frame")?.contentDocument?.title === "Penguin Artillery", "Penguin Artillery in the frame");
    await page.click("dialog.cabinet footer button");
    await waitClosed(page, "the Close button closing the dialog");
    state = await dialogState(page);
    check("the Close button closes it and removes the frame", !state.open && state.frames === 0 && state.stack.length === 0 && state.uiOpen === false, JSON.stringify(state));

    await clickCabinet(page, 0);
    await page.keyboard.press("Escape");  // before the frame loads: the focus is on the Close button
    await waitClosed(page, "Escape on the page closing the dialog");
    state = await dialogState(page);
    check("Escape before the frame has loaded closes it too", !state.open && state.frames === 0 && state.stack.length === 0, JSON.stringify(state));

    await clickCabinet(page, 0);
    await waitFor(page, () => document.querySelector("iframe.cabinet-frame")?.contentDocument?.querySelector('a[href="../"]'), "the hub button of the pinball app");
    await gameFrame(page).click('a[href="../"]');
    await waitClosed(page, "the game's hub button closing the cabinet");
    state = await dialogState(page);
    check("the game's own Penguin Suite button closes the cabinet instead of showing the hub", !state.open && state.frames === 0 && state.stack.length === 0 && state.uiOpen === false, JSON.stringify(state));

    for (let i = 0; i < GAMES.length; i++) {
      const [id, title] = GAMES[i];
      await clickCabinet(page, i);
      await page.waitForFunction(t => document.querySelector("iframe.cabinet-frame")?.contentDocument?.title.includes(t), {timeout: FRAME_WAIT_MS}, title);
      await new Promise(r => setTimeout(r, 3000));
      const blank = await page.evaluate(() => { const d = document.querySelector("iframe.cabinet-frame").contentDocument; return d.body.innerText.length + d.body.querySelectorAll("*").length; });
      check(`${id}: the cabinet opens "${title}" and the app has drawn something`, blank > 10, `${blank}`);
      await shot(page, `3-game-${id}`);
      await page.keyboard.press("Escape");
      await waitClosed(page, `${id} closing`);
    }
    check("no console error from the game or from any of the six games", errors.length === 0, errors.join(" | "));
    await page.close();

    /* ---------- the game alone: no sibling next to it, a dev-server style page answers every path ---------- */
    const devErrors = [];
    const alone = await openGame(browser, `http://127.0.0.1:${devPort}/`, devErrors);
    await buildArena()(alone);
    await clickCabinet(alone, 2);
    await waitFor(alone, () => document.querySelector(".cabinet-note")?.textContent.includes("hosted"), "the plain message");
    state = await dialogState(alone);
    check("without the suite the cabinet says the games open when it is hosted, and holds no frame", state.open && state.frames === 0 && /games open when the suite is hosted/.test(state.note), JSON.stringify(state));
    await shot(alone, "4-not-hosted");
    await alone.keyboard.press("Escape");
    await waitClosed(alone, "Escape closing the message");
    state = await dialogState(alone);
    check("Escape closes the message", !state.open && state.stack.length === 0 && state.uiOpen === false, JSON.stringify(state));
    check("no console error in the game alone", devErrors.length === 0, devErrors.join(" | "));
  } finally {
    await browser.close();
    hosted.close(); dev.close();
  }
  console.log(failed ? `${failed} checks FAILED` : "all arcade embed checks passed");
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log("SCRIPT ERROR", e.stack ?? e.message); process.exit(1); });
