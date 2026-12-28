// Escape for EVERY surface (owner msgs 179 and 243). One rule: with any popup, menu, card or overlay open, Escape closes exactly the top one and nothing
// else: no pause screen, no second close, no pointer-lock fight. Escape opens the pause screen only when nothing is open.
// The pointer lock is real (document.pointerLockElement is checked). A browser uses Escape to give the pointer back, and that unlock can come before the
// page sees the key, after it, or alone (a locked pointer swallows the key); a lock the page takes during the press is dropped again a moment later. So
// every surface is closed in several event orders (ORDERS for menus, CARD_ORDERS for overlays over a locked game). The pause screen is watched on every DOM change.
// Parts (argument 3, default all): menus (every dialog, the chat line and the palette x 4 orders), cards (overlays over the game x 3 orders, banners, blockers,
// the guard), sweep (every kind of station and container, opened by a real use of the block), nested (a surface over another, held Escape, the pause screen), title.
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):  node ../../../apps/voxel/tests/escape_lock.cjs <url> [outDir] [part] [menu name regexp]
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2];
if (!BASE) throw new Error("usage: node escape_lock.cjs <url> [outDir] [part]");
const OUT = path.resolve(process.argv[3] ?? path.join(__dirname, "../../../agents/.scratchpad/escape2/out"));
const PART = process.argv[4] ?? "all";
const MENU_FILTER = new RegExp(process.argv[5] ?? "");  // limits part menus to the menus whose name matches (one run of all of them outlasts the 900 s run limit under a software renderer)
const LOAD_TIMEOUT_MS = 900000;  // a busy machine (many browsers sharing it) can take minutes to make a world with a software renderer
const STATE_TIMEOUT_MS = 30000;
const SETTLE_MS = 400;
const QUEUED_CLICK_MS = 2500;  // a few frames of the software renderer
const USE_ATTEMPT_MS = 10000, USE_ATTEMPTS = 3;  // a held right click waits this long for its window, and is tried this many times
const AIM_STEPS = 60, AIM_STEP_MS = 250;  // the aim target updates on a game frame, which is slow under software WebGL
const DROP_AFTER_MS = 30;  // a browser drops a lock taken during an Escape press this soon after
const GUARD_WAIT_MS = 1500;  // the guard looks every 250 ms and needs two looks in a row
fs.mkdirSync(OUT, {recursive: true});
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const results = {};
function check(name, ok, detail = "") { results[name] = {ok: !!ok, detail}; if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, detail); }
const want = part => PART === "all" || PART === part;

/** Pure function. Station blocks (open the crafting window) and container blocks (open the crate window) of one kind each: tried by a real use. */
const STATION_KEYS = ["workbench", "kiln", "forge", "cauldron", "whetwheel", "stone_saw", "loom", "tinker_table", "fletch_bench", "map_table", "compost_bin", "buddy_box", "anvil"];
const CARD_HOLD_S = 3600;  // the real card fades after seconds of game time; a test under a slow renderer needs it to stay
const NO_WINDOW_KEYS = new Set(["anvil", "armoury_crate"]);  // anvil: a use mends the held tool and opens no window (sundries/runtime.js); armoury_crate: locked, needs an armoury key (military/blockdefs.js)
const CONTAINER_KEYS = ["crate", "vault_chest", "old_urn", "keep_chest", "nightstand_oak", "wardrobe_oak", "trunk", "toy_chest", "fridge", "filing_cabinet", "ammo_crate", "footlocker", "armoury_crate", "dg_chest_old"];

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: LOAD_TIMEOUT_MS + 60000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    const errors = [];
    page.on("pageerror", e => { errors.push(e.message); console.log("page error:", e.message); });
    page.on("console", m => { if (m.type() === "error") console.log("console error:", m.text().slice(0, 300)); if (m.type() === "error" && /\[modal stack\]|\[error\]/.test(m.text())) errors.push(m.text()); });
    await page.evaluateOnNewDocument(() => {
      window.__pausedSeen = false;
      new MutationObserver(() => { if (document.querySelector("section[aria-label='Paused']")) window.__pausedSeen = true; }).observe(document, {subtree: true, childList: true});
    });
    const settle = async () => { for (let i = 0; i < 2; i++) await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))))); await wait(SETTLE_MS); };
    const locked = () => page.evaluate(() => document.pointerLockElement === document.querySelector("canvas"));
    const lockedWait = () => page.waitForFunction(() => document.pointerLockElement === document.querySelector("canvas"), {timeout: STATE_TIMEOUT_MS});
    /** Command. Takes the pointer with a click on the world (or the pause card) and waits until the browser has locked it. */
    const lockIn = async () => {
      if (await page.$("section[aria-label='Paused']")) await page.click("section[aria-label='Paused'] .tile");
      else await page.mouse.click(640, 200);
      await lockedWait(); await settle();
    };
    /** Command. Locks the pointer again while the menu is open (a real browser can still hold the lock when a menu opens: the release is not instant). */
    const relock = () => page.evaluate(() => document.querySelector("canvas").requestPointerLock());
    const resetSeen = () => page.evaluate(() => { window.__pausedSeen = false; });
    /** Query. What is on screen: open dialogs, the stack, the pause card, the resume hint, the lock, the error banner. */
    const snap = () => page.evaluate(() => ({
      dialogs: [...document.querySelectorAll("dialog[open]")].map(d => d.getAttribute("aria-label")),
      chat: !!document.querySelector(".chat.open input"),
      dropdown: !!document.querySelector(".dd-menu"),
      stack: window.__voxel.escapeStack(),
      paused: !!document.querySelector("section[aria-label='Paused']"), pausedSeen: window.__pausedSeen,
      hint: !!document.querySelector(".resume-hint"), locked: !!document.pointerLockElement,
      banner: document.querySelector(".fault-banner .fault-text")?.textContent ?? null,
      dead: !!document.querySelector("section[aria-label='You died']"),
    }));
    const shot = name => page.screenshot({path: path.join(OUT, `${name.replace(/[^a-z0-9]+/gi, "-")}.png`)});
    const esc = async () => { await page.keyboard.press("Escape"); await settle(); };
    /** Command. Leaves nothing behind: closes what is open (reporting nothing: the case already judged it), answers the death card, locks the pointer. */
    const reset = async () => {
      for (let i = 0; i < 8; i++) {
        const s = await snap();
        if (s.dead) { await page.click("section[aria-label='You died'] button"); await settle(); continue; }
        if (!s.stack.length && !s.dialogs.length) break;
        await page.evaluate(() => { document.removeEventListener("pointerlockchange", window.__drop); window.__drop = null; });
        await esc();
      }
      await page.evaluate(() => { window.__fake = null; });
      await settle();
      if (!await locked()) await lockIn();
    };

    await page.goto(`${BASE}?seed=escape&mode=creative`, {waitUntil: "load"});
    console.log("page loaded, waiting for the game");
    await page.waitForFunction("window.__voxel", {timeout: LOAD_TIMEOUT_MS});
    console.log("game loaded, waiting for the world");
    // the loading screen is a blocker on the stack: Escape does nothing there
    await page.waitForFunction(() => window.__voxel.escapeStack().some(s => s.includes("loading screen")), {timeout: STATE_TIMEOUT_MS}).catch(() => {});
    const loadingStack = (await snap()).stack;
    await page.keyboard.press("Escape"); await wait(SETTLE_MS);
    const afterLoadingEscape = await snap();
    if (loadingStack.some(s => s.includes("loading screen"))) check("loading screen: Escape does nothing (a blocker on the stack)", afterLoadingEscape.stack.join() === loadingStack.join() && !afterLoadingEscape.paused, JSON.stringify(afterLoadingEscape.stack));
    await page.waitForFunction("window.__voxel.game.world && !window.__voxel.game.loading && window.__voxel.game.hud", {timeout: LOAD_TIMEOUT_MS})
      .catch(async err => { await shot("load-timeout"); console.log("load state:", JSON.stringify(await page.evaluate(() => ({loading: window.__voxel?.game.loading, load: window.__voxel?.game.hud?.load})))); throw err; });
    await page.waitForSelector("section[aria-label='Paused']", {timeout: STATE_TIMEOUT_MS});
    check("the first screen of a loaded world is the pause card (Ready), a layer on the stack", (await snap()).stack.join() === "pause: pause card", JSON.stringify((await snap()).stack));
    await lockIn();
    check("the pointer is really locked (document.pointerLockElement is the canvas)", await locked());

    // what this build has (the working copy of other agents' features is not always in the build under test)
    const has = await page.evaluate(async () => {
      const g = window.__voxel.game, src = await Promise.all([...document.querySelectorAll("script[src]")].map(s => fetch(s.src).then(r => r.text())));
      const text = src.join("\n");
      return {warp: text.includes("warp-options"), nameAnimal: text.includes("name-animal"), farm: !!g.farm, plan: text.includes("planView") || text.includes("Craft plan")};
    });
    console.log("build has:", JSON.stringify(has));
    // a fake HUD part: a creature card (or the Tank Arena result) for a build whose game has no such thing; the page decides what App shows, from hud.farm and hud.tanks
    await page.evaluate(() => {
      const g = window.__voxel.game, orig = g.onHud;
      if (!g.farm) g.farm = {shown: null};
      g.onHud = h => orig(window.__fake ? {...h, ...window.__fake(h)} : h);
    });
    const FAKE_CARD = {title: "Test sheep", temper: "passive", temperWord: "Passive", temperNote: "Keeps to itself", danger: "", flavour: "A test creature.", uses: [], health: 8, maxHealth: 8, states: []};
    /** Command. A creature card on screen: the real one when the game has farm creatures, else a fake one the test dismisses through game.farm.shown like the app does. */
    const showCard = () => page.evaluate((card, hold) => {
      const g = window.__voxel.game;
      if (g.farm.hud) { const b = g.player.body, mob = g.mobs.spawn("sheep", b.x + 3, b.y, b.z); g.farm.card(mob, undefined, false); g.farm.shown.t = hold; return; }  // the real card (only in a build that has the farm feature)
      g.farm.shown = {card, mob: null, t: hold};
      window.__fake = () => g.farm.shown ? {farm: {card: {...g.farm.shown.card}, mount: null}} : {farm: {card: null, mount: null}};
    }, FAKE_CARD, CARD_HOLD_S);
    const cardOpen = () => page.evaluate(() => window.__voxel.escapeStack().some(s => s.endsWith("creature card")));
    const showResult = () => page.evaluate(() => {
      const t = (name, you) => ({name, color: "#d33", health: 50, max: 100, score: 1, alive: true, ward: 0, current: you, you});
      const match = {phase: "over", mine: false, turn: "", round: 3, timer: 0, wind: {strength: 1, max: 4, turn: 0}, aim: {angle: 10, power: 50, heading: 0, fuel: 5, fuelMax: 10}, weapon: 0,
        weapons: [{name: "Shell", group: "basic", blurb: "A plain shell", left: Infinity}], tanks: [t("You", true), t("Bot", false)], feed: [], over: {won: true, winner: "You", ranking: [{name: "You", color: "#d33", score: 3, kills: 1, alive: true}, {name: "Bot", color: "#33d", score: 1, kills: 0, alive: false}]}};
      window.__fake = () => ({tanks: {match}});
    });
    const resultOpen = () => page.evaluate(() => window.__voxel.escapeStack().some(s => s.endsWith("tank arena result")));
    /** Command. Shows the error banner the way game/health.js does (its listeners hear the fault), without a console error. */
    const raiseFault = async text => { await page.evaluate(t => { const h = window.__voxel.modules.health; h.fault = {kind: "error", text: t}; for (const fn of h.listeners) fn(h.fault); }, text); await page.waitForSelector(".fault-banner", {timeout: STATE_TIMEOUT_MS}); };
    const noFaults = async () => errors.length === 0 && (await snap()).banner === null;

    // ---------- menus: a dialog, the chat line or the palette opened over a locked game ----------
    const dialogOpen = timeout => page.waitForSelector("dialog[open]", {timeout});
    const openDialog = name => async () => { await page.evaluate(n => window.__voxel.openDialog(n), name); await dialogOpen(STATE_TIMEOUT_MS); };
    const emit = (event, data) => async () => { await page.evaluate((e, d) => window.__voxel.game.emit(e, d), event, data); await dialogOpen(STATE_TIMEOUT_MS); };
    /** Command. A block of this kind in front of the player at foot level, aimed at (as tests/crafting.cjs). Returns whether the aim hit. */
    const setBlockAhead = (key, offset = 2) => page.evaluate(async (k, dx, STEPS, STEP_MS) => {
      const g = window.__voxel.game, ID = window.__voxel.ID, b = g.player.body, x = Math.floor(b.x) + dx, z = Math.floor(b.z), y = Math.floor(b.y);
      if (ID[k] === undefined) return {aimed: false, missing: true};
      for (let i = 1; i < dx; i++) for (const up of [0, 1]) g.world.setBlock(Math.floor(b.x) + i, y + up, z, 0);
      g.world.setBlock(x, y, z, ID[k]);
      const e = g.player.eye, ex = x + .5 - e[0], ey = y + .5 - e[1], ez = z + .5 - e[2];
      g.player.yaw = Math.atan2(-ex, -ez); g.player.pitch = Math.atan2(ey, Math.hypot(ex, ez));
      const aimed = () => { const t = g.interact.target; return t && t.x === x && t.y === y && t.z === z; };
      for (let i = 0; i < STEPS && !aimed(); i++) await new Promise(r => setTimeout(r, STEP_MS));
      return {aimed: !!aimed(), x, y, z};
    }, key, offset, AIM_STEPS, AIM_STEP_MS);
    /** Command. Opens a window by a real right click on a block placed and aimed at, with the pointer locked (the way a player does). Resolves to whether a dialog opened. */
    const useBlock = key => async () => {
      // The click that locked the pointer (lockIn) is still queued for the game's next frame, and in creative mode it breaks the block it finds: let that frame pass, then place the block
      await wait(QUEUED_CLICK_MS);
      const at = await setBlockAhead(key);
      if (!at.aimed) throw new Error(`${key}: could not aim at it (${JSON.stringify(at)})`);
      // held until the game has seen it: a software renderer draws a frame every second or so, and a click shorter than that is missed (as tests/crafting.cjs useOnce)
      // a click that lands while the game has not yet taken the pointer opens nothing: press again, once the aim is back
      for (let attempt = 1; ; attempt++) {
        await page.mouse.move(640, 360); await page.mouse.down({button: "right"});
        const opened = await dialogOpen(USE_ATTEMPT_MS).then(() => true, () => false);
        await page.mouse.up({button: "right"});
        if (opened) return;
        if (attempt === USE_ATTEMPTS) throw new Error(`${key}: no window opened after ${USE_ATTEMPTS} right clicks`);
        if (!await locked()) await lockIn();
        await setBlockAhead(key);
      }
    };
    const signKey = await page.evaluate(() => { const bs = window.__voxel.modules.blocks.blocks; return bs.find(b => b && b.decor && b.decor.type === "sign")?.key ?? null; });
    const menus = [
      ["Pack (E)", async () => { await page.keyboard.press("KeyE"); await dialogOpen(STATE_TIMEOUT_MS); }],
      ["Settings", openDialog("settings")],
      ["Help", openDialog("help")],
      ["Places", openDialog("places")],
      ["Play online dialog", openDialog("online")],
      ["Item list (I)", async () => { await page.keyboard.press("KeyI"); await dialogOpen(STATE_TIMEOUT_MS); }],
      ["Trade", emit("trade", {shop: "Test Shop", offers: [{give: ["gnome_coin", 2], get: ["torch", 4]}]})],
      ["Crate (opened by a real right click)", useBlock("crate")],
      ["Chest (vault chest, real right click)", useBlock("vault_chest")],
      ["Crafting table (real right click)", useBlock("workbench")],
      ["Book (a note in a book)", emit("book", {note: {title: "Test book", text: "A page of text."}})],
      ["Note", emit("vg-note", {title: "Test note", text: "Someone left this."})],
      ["Talk", emit("vg-talk", {name: "Test person", lines: ["Hello."], choices: [{index: 0, text: "Hi"}, {index: 1, text: "Bye"}]})],
      ["Chat (T)", async () => { await page.keyboard.press("KeyT"); await page.waitForSelector(".chat.open input", {timeout: STATE_TIMEOUT_MS}); }],
      ["Command palette (Ctrl+K)", async () => { await page.keyboard.down("Control"); await page.keyboard.press("KeyK"); await page.keyboard.up("Control"); await dialogOpen(STATE_TIMEOUT_MS); }],
    ];
    if (signKey) menus.push(["Sign editor", async () => { const at = await setBlockAhead(signKey); await page.evaluate(a => window.__voxel.game.emit("edit-sign", {x: a.x, y: a.y, z: a.z, lines: ["test"]}), at); await dialogOpen(STATE_TIMEOUT_MS); }]);
    if (has.warp) menus.push(["Warped noise options (Shift+P)", openDialog("warp")]);
    if (has.nameAnimal) menus.push(["Name an animal", async () => { await page.evaluate(() => window.__voxel.game.emit("name-animal", {mob: {name: "", kind: "sheep", def: {name: "sheep"}}})); await dialogOpen(STATE_TIMEOUT_MS); }]);
    const ORDERS = [
      ["unlock just before the Escape keydown", async () => { await page.evaluate(() => document.exitPointerLock()); await page.keyboard.press("Escape"); }],
      ["unlock just after the Escape keydown", async () => { await page.keyboard.down("Escape"); await page.evaluate(() => document.exitPointerLock()); await page.keyboard.up("Escape"); }],
      ["Escape while still locked (the page may lock again)", async () => { await page.keyboard.press("Escape"); }],
      // what a real browser did (owner msg 179): it gives the pointer back for Escape, and a lock the page takes during that press is dropped again a moment
      // later; headless Chromium keeps such a lock, so the test drops it the way the browser does
      ["the browser drops a lock taken during the Escape press", async () => {
        await page.evaluate(() => document.exitPointerLock());
        await page.waitForFunction(() => !document.pointerLockElement, {timeout: STATE_TIMEOUT_MS});
        await page.evaluate(ms => {
          window.__drop = () => { if (document.pointerLockElement) setTimeout(() => document.exitPointerLock(), ms); };
          document.addEventListener("pointerlockchange", window.__drop);  // removed after this case settles (a slow frame can delay the page's lock request by seconds)
        }, DROP_AFTER_MS);
        await page.keyboard.press("Escape");
      }],
    ];
    const stopDrop = () => page.evaluate(() => { if (window.__drop) document.removeEventListener("pointerlockchange", window.__drop); window.__drop = null; });

    if (want("menus")) for (const [menu, open] of menus.filter(([menu]) => MENU_FILTER.test(menu))) for (const [order, press] of ORDERS) {
      const name = `${menu}, ${order}`;
      try {
        if (!await locked()) await lockIn();
        await open();
        await relock(); await settle();
        const lockedInMenu = await locked();
        await resetSeen();
        await press(); await settle(); await stopDrop();
        const s = await snap();
        check(`${name}: it closes, nothing else happens, the pause screen never shows`, !s.dialogs.length && !s.chat && !s.paused && !s.pausedSeen && (s.hint || s.locked) && !s.stack.length && await noFaults(), JSON.stringify({lockedInMenu, ...s}));
        if (s.paused || s.stack.length || s.dialogs.length) await shot(name);
      } catch (err) { check(`${name}: ran`, false, err.message); await shot(name).catch(() => {}); }
      await reset();
    }

    // ---------- cards: overlays over a game that still holds the pointer ----------
    // The browser's Escape here is: the pointer unlock alone (a locked pointer swallows the key), or the key and the unlock together.
    const CARD_ORDERS = [
      ["the browser unlocks, the page gets no key (what a locked pointer does to Escape)", async () => { await page.evaluate(() => document.exitPointerLock()); }],
      ["the page sees Escape while still locked", async () => { await page.keyboard.press("Escape"); }],
      ["unlock just after the Escape keydown", async () => { await page.keyboard.down("Escape"); await page.evaluate(() => document.exitPointerLock()); await page.keyboard.up("Escape"); }],
    ];
    const cards = [
      ["Creature info card", showCard, cardOpen],
      ["Tank Arena win screen", showResult, resultOpen],
      ["Error banner", () => raiseFault("Test fault: a worker failed"), () => page.evaluate(() => !!document.querySelector(".fault-banner"))],
    ];
    if (want("cards")) for (const [card, open, isOpen] of cards) for (const [order, press] of CARD_ORDERS) {
      const name = `${card}, ${order}`;
      try {
        if (!await locked()) await lockIn();
        await open(); await settle();
        if (!await isOpen()) throw new Error("the card did not show");
        await resetSeen();
        await press(); await settle();
        const s = await snap();
        check(`${name}: the card closes and nothing else, the pause screen never shows`, !await isOpen() && !s.paused && !s.pausedSeen && (s.hint || s.locked) && !s.stack.length && !s.banner, JSON.stringify(s));
        if (s.paused) await shot(name);
      } catch (err) { check(`${name}: ran`, false, err.message); }
      await reset();
    }

    if (want("cards")) {
      // death card: nothing dismisses it; Escape does nothing, and no pause screen shows over it
      await page.evaluate(() => window.__voxel.game.emit("die")); await page.waitForSelector("section[aria-label='You died']", {timeout: STATE_TIMEOUT_MS}); await settle();
      await resetSeen(); await esc();
      let s = await snap();
      check("Death card: Escape does nothing (it is a blocker), no pause screen", s.dead && !s.paused && !s.pausedSeen && s.stack.some(l => l.includes("death card")), JSON.stringify(s));
      await page.evaluate(() => document.exitPointerLock()); await settle();
      s = await snap();
      check("Death card: a lost pointer does not open the pause screen either", s.dead && !s.paused && !s.pausedSeen, JSON.stringify(s));
      await page.click("section[aria-label='You died'] button"); await settle();
      s = await snap();
      check("Death card: Respawn answers it and the stack is empty again", !s.dead && !s.stack.some(l => l.includes("death card")), JSON.stringify(s));
      await reset();

      // the guard: a surface that takes the pointer (or opens a native dialog) without joining the stack is reported, loudly
      await page.evaluate(() => window.__voxel.game.setUiOpen(true));
      await wait(GUARD_WAIT_MS);
      s = await snap();
      check("Guard: a surface that took the pointer without a layer is reported in the error banner", !!s.banner && s.banner.includes("did not add a layer"), s.banner);
      await page.evaluate(() => window.__voxel.game.setUiOpen(false));
      s = await snap();
      check("Guard: the pause screen shows behind the banner (the unregistered surface is not a dialog)", s.paused, JSON.stringify(s));
      await esc();
      s = await snap();
      check("Guard: Escape closes the error banner and only it (the pause screen stays under it)", s.banner === null && s.paused && s.stack.join() === "pause: pause card", JSON.stringify(s));
      await page.evaluate(() => { const d = document.createElement("dialog"); d.id = "rogue"; d.textContent = "rogue"; document.body.append(d); d.showModal(); });
      await wait(GUARD_WAIT_MS);
      s = await snap();
      check("Guard: a native dialog open without a layer is reported", !!s.banner && s.banner.includes("dialog is open"), s.banner);
      await page.evaluate(() => document.getElementById("rogue").remove());
      await page.evaluate(() => { document.querySelector(".fault-banner button:last-of-type")?.click(); });
      await reset();
      errors.length = 0;  // the guard tests made the console errors above on purpose
    }

    // ---------- sweep: every kind of station and container, opened by a real use of the block ----------
    if (want("sweep")) for (const [kind, keys] of [["station", STATION_KEYS], ["container", CONTAINER_KEYS]]) for (const key of keys) {
      const name = `${kind} ${key}, real right click, Escape while still locked`;
      try {
        if (!await locked()) await lockIn();
        const idExists = await page.evaluate(k => window.__voxel.ID[k] !== undefined, key);
        if (!idExists) { console.log("skip", name, "(no such block in this build)"); continue; }
        await useBlock(key)();
        await relock(); await settle();
        await resetSeen();
        await page.keyboard.press("Escape"); await settle();
        const s = await snap();
        check(`${name}: closes, no pause screen`, !s.dialogs.length && !s.paused && !s.pausedSeen && (s.hint || s.locked) && !s.stack.length && await noFaults(), JSON.stringify(s));
      } catch (err) {
        const s = await snap();
        // only a block known to open no window may skip; any other that does not open is a failure (a silent skip would hide a broken popup)
        check(`${name}: opens a window`, NO_WINDOW_KEYS.has(key), `${err.message} ${JSON.stringify(s.dialogs)}`);
      }
      await reset();
    }

    // ---------- nested and the pause screen ----------
    /** Command. Presses Escape and checks what is left: dialogs (by title), the stack's depth, no pause screen, and whether the game shows the resume hint. */
    const step = async (label, expect) => {
      await resetSeen(); await esc();
      const s = await snap();
      const ok = (expect.dialogs === undefined || expect.dialogs.join("|") === s.dialogs.join("|")) && (expect.stack === undefined || expect.stack === s.stack.length)
        && (expect.paused ?? false) === s.paused && (expect.paused ? true : !s.pausedSeen) && (expect.hint === undefined || expect.hint === s.hint) && (expect.banner === undefined || (expect.banner === (s.banner !== null)))
        && (expect.chat === undefined || expect.chat === s.chat) && (expect.dropdown === undefined || expect.dropdown === s.dropdown);
      check(label, ok, JSON.stringify(s));
      return s;
    };
    const item = () => page.evaluate(() => { const g = window.__voxel.game, I = window.__voxel.modules.items.ITEM; g.inventory.add(I.torch, 3); });
    const hoverFirstItem = async () => {
      const slot = await page.waitForSelector("dialog[open] .slot canvas", {timeout: STATE_TIMEOUT_MS}), box = await slot.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {steps: 4}); await wait(SETTLE_MS);
    };
    const nested = async (name, body, {resetAfter = true} = {}) => { try { if (!await locked()) await lockIn(); await body(); } catch (err) { check(`${name}: ran`, false, err.message); await shot(name).catch(() => {}); } if (resetAfter) await reset(); };

    if (want("nested")) {
      await item();
      for (const [host, open] of [["Pack", async () => { await page.keyboard.press("KeyE"); await dialogOpen(STATE_TIMEOUT_MS); }], ["Crate", useBlock("crate")]]) {
        await nested(`${host} > recipe lookup`, async () => {
          await open(); await settle(); await hoverFirstItem();  // no lock here: a locked pointer sends its mouse moves to the canvas, not to the slot under it
          await page.keyboard.press("KeyR"); await page.waitForSelector("dialog.lookup", {timeout: STATE_TIMEOUT_MS}); await settle();
          await step(`${host} > recipe lookup: Escape closes only the lookup`, {dialogs: [host === "Pack" ? "Pack and crafting" : "Chest"], stack: 1, hint: false});
          await step(`${host} > recipe lookup: the next Escape closes the ${host} and nothing else`, {dialogs: [], stack: 0, hint: true});
        });
        await nested(`${host} > lookup, Escape held down`, async () => {
          await open(); await settle(); await hoverFirstItem();  // no lock here: a locked pointer sends its mouse moves to the canvas, not to the slot under it
          await page.keyboard.press("KeyR"); await page.waitForSelector("dialog.lookup", {timeout: STATE_TIMEOUT_MS}); await settle();
          await resetSeen();
          await page.keyboard.down("Escape"); await page.keyboard.down("Escape"); await page.keyboard.down("Escape"); await page.keyboard.down("Escape"); await page.keyboard.up("Escape"); await settle();
          const s = await snap();
          check(`${host} > lookup: Escape held down (key repeat) closes one layer, not several`, s.dialogs.length === 1 && s.stack.length === 1 && !s.paused && !s.pausedSeen, JSON.stringify(s));
        });
      }
      await nested("Pack > command palette", async () => {
        await page.keyboard.press("KeyE"); await dialogOpen(STATE_TIMEOUT_MS); await settle();
        await page.keyboard.down("Control"); await page.keyboard.press("KeyK"); await page.keyboard.up("Control"); await wait(SETTLE_MS);
        if (!(await snap()).stack.some(l => l.includes("command palette"))) { console.log("note: the palette does not open over the Pack in this build"); return; }
        await step("Pack > palette: Escape closes only the palette", {dialogs: ["Pack and crafting"], stack: 1});
        await step("Pack > palette: the next Escape closes the Pack", {dialogs: [], stack: 0, hint: true});
      });
      await nested("Settings > a dropdown", async () => {
        await page.evaluate(() => window.__voxel.openDialog("settings")); await dialogOpen(STATE_TIMEOUT_MS); await settle();
        await page.evaluate(() => document.querySelector("dialog[open] .dd-trigger").click()); await page.waitForSelector("dialog[open] .dd-menu", {timeout: STATE_TIMEOUT_MS});
        await step("Settings > dropdown: Escape closes only the dropdown", {dialogs: ["Settings"], stack: 1, dropdown: false});
        await step("Settings > dropdown: the next Escape closes Settings", {dialogs: [], stack: 0, hint: true});
      });
      await nested("Settings > confirm dialog", async () => {
        await page.evaluate(() => window.__voxel.openDialog("settings")); await dialogOpen(STATE_TIMEOUT_MS); await settle();
        await page.evaluate(() => { window.__answer = "pending"; window.__voxel.ask("Are you sure?", "This is a question over the Settings.", [{value: "cancel", label: "No"}, {value: "yes", label: "Yes"}]).then(a => { window.__answer = a; }); });
        await page.waitForFunction(() => document.querySelectorAll("dialog[open]").length === 2, {timeout: STATE_TIMEOUT_MS}); await settle();
        await step("Settings > confirm dialog: Escape closes only the question", {dialogs: ["Settings"], stack: 1});
        check("Settings > confirm dialog: Escape answers it with null", await page.evaluate(() => window.__answer) === null);
        await step("Settings > confirm dialog: the next Escape closes Settings", {dialogs: [], stack: 0, hint: true});
      });
      await nested("Settings > rebinding a key", async () => {
        await page.evaluate(() => window.__voxel.openDialog("settings")); await dialogOpen(STATE_TIMEOUT_MS); await settle();
        await page.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find(b => b.textContent.trim() === "W")?.click()); await settle();
        const before = (await snap()).stack.length;
        if (before !== 2) { console.log("note: could not start a rebinding in this build", before); return; }
        await step("Settings > rebinding: Escape cancels only the rebinding", {dialogs: ["Settings"], stack: 1});
        await step("Settings > rebinding: the next Escape closes Settings", {dialogs: [], stack: 0, hint: true});
      });
      await nested("Creature info card > chest", async () => {
        await showCard(); await settle();
        await useBlock("crate")(); await settle();  // no relock: the chest released the pointer, as in a real browser
        await step("Creature card under a chest: Escape closes only the chest", {dialogs: [], stack: 1, hint: true});
        check("the card is still there under it", await cardOpen());
        await step("Creature card: the next Escape closes the card, no pause screen", {dialogs: [], stack: 0, hint: true});
        await step("the next Escape (nothing open, click to resume showing) opens the pause screen", {paused: true, stack: 1});
        await step("Escape on the pause screen goes back to the game", {paused: false, stack: 0, hint: true});
      });
      await nested("Error banner > Settings", async () => {
        await page.evaluate(() => window.__voxel.openDialog("settings")); await dialogOpen(STATE_TIMEOUT_MS); await settle();
        await raiseFault("Test fault: over Settings"); await settle();
        await step("Error banner over Settings: Escape closes only the banner", {dialogs: ["Settings"], stack: 1, banner: false});
        await step("Error banner over Settings: the next Escape closes Settings", {dialogs: [], stack: 0, hint: true});
      });
      // plain play and the pause screen
      await nested("plain play and the pause screen", async () => {
        await resetSeen();
        await page.evaluate(() => document.exitPointerLock());
        await page.waitForSelector("section[aria-label='Paused']", {timeout: STATE_TIMEOUT_MS}).catch(() => {});
        let s = await snap();
        check("Escape in plain play (the browser gives the pointer back, nothing open) opens the pause screen", s.paused && s.stack.join() === "pause: pause card", JSON.stringify(s));
        await step("Escape on the pause screen goes back to the game (a click takes the mouse again)", {paused: false, stack: 0, hint: true});
        await step("Escape in the click-to-resume state opens the pause screen", {paused: true, stack: 1});
        await page.click("section[aria-label='Paused'] .tile"); await lockedWait(); await settle();
        s = await snap();
        check("Play on the pause screen takes the pointer and the pause layer is gone", s.locked && !s.paused && !s.stack.length, JSON.stringify(s));
        await page.keyboard.down("Escape"); await page.evaluate(() => document.exitPointerLock()); await page.keyboard.up("Escape");
        await page.waitForSelector("section[aria-label='Paused']", {timeout: STATE_TIMEOUT_MS}).catch(() => {}); await settle();
        check("also when the page sees that Escape's keydown", (await snap()).paused);
        await step("Escape closes the pause screen again", {paused: false, hint: true});
        // a menu opened from the pause screen goes back to the pause screen
        await step("Escape opens the pause screen", {paused: true});
        await page.evaluate(() => [...document.querySelectorAll("section[aria-label='Paused'] .tile")].find(b => b.textContent.includes("Settings")).click());
        await dialogOpen(STATE_TIMEOUT_MS); await settle();
        await step("Settings opened from the pause screen: Escape closes only Settings", {dialogs: [], stack: 1, paused: true});
        await step("then Escape closes the pause screen", {paused: false, stack: 0, hint: true});
      });
      await nested("dropdown over the click-to-resume state and over the pause screen", async () => {
        await page.evaluate(() => document.exitPointerLock()); await page.waitForSelector("section[aria-label='Paused']", {timeout: STATE_TIMEOUT_MS}); await settle();
        await step("(pause screen closed to the click-to-resume state)", {paused: false, hint: true});
        await page.evaluate(() => document.querySelector("button[aria-label='Demos menu']").click()); await page.waitForSelector(".dd-menu", {timeout: STATE_TIMEOUT_MS});
        await step("Top-bar dropdown over the click-to-resume state: Escape closes only it", {dropdown: false, stack: 0, hint: true, paused: false});
        await step("Escape opens the pause screen", {paused: true});
        await page.evaluate(() => document.querySelector("button[aria-label='Demos menu']").click()); await page.waitForSelector(".dd-menu", {timeout: STATE_TIMEOUT_MS});
        await step("Top-bar dropdown over the pause screen: Escape closes only it, the pause screen stays", {dropdown: false, stack: 1, paused: true});
        await step("then Escape closes the pause screen", {paused: false, hint: true});
      });
    }

    // ---------- the title screen ----------
    if (want("title")) {
      await nested("the title screen", async () => {
        await page.evaluate(() => document.exitPointerLock()); await settle();
        await page.evaluate(() => document.querySelector("button[aria-label='World menu']").click()); await page.waitForSelector(".dd-menu", {timeout: STATE_TIMEOUT_MS});
        await page.evaluate(() => [...document.querySelectorAll(".dd-menu li")].find(li => li.textContent.includes("New world")).click());
        await page.waitForSelector("section[aria-label='Start']", {timeout: STATE_TIMEOUT_MS}); await settle();
        await step("Title screen: Escape with nothing open does nothing", {dialogs: [], stack: 0, paused: false});
        const news = await page.evaluate(() => { const b = [...document.querySelectorAll("section[aria-label='Start'] button")].find(b => /what/i.test(b.textContent)); b?.click(); return !!b; });
        if (news) { await dialogOpen(STATE_TIMEOUT_MS); await settle(); await step("What's New: Escape closes it, the title stays", {dialogs: [], stack: 0, paused: false}); check("What's New: the title screen is still there", await page.$("section[aria-label='Start']") !== null); }
        else console.log("note: no What's New button found on the title screen");
        await page.evaluate(() => window.__voxel.openDialog("settings")); await dialogOpen(STATE_TIMEOUT_MS); await settle();
        await page.evaluate(() => document.querySelector("dialog[open] .dd-trigger").click()); await page.waitForSelector("dialog[open] .dd-menu", {timeout: STATE_TIMEOUT_MS});
        await step("Title screen > Settings > dropdown: Escape closes only the dropdown", {dialogs: ["Settings"], stack: 1, dropdown: false});
        await step("Title screen > Settings: the next Escape closes Settings", {dialogs: [], stack: 0});
        check("the title screen is still there", await page.$("section[aria-label='Start']") !== null);
      }, {resetAfter: false});  // no world is running behind the title screen: nothing to lock the pointer to
    }
    check("no page errors, no error banner, no report of the stack guard", errors.length === 0 && (await snap().catch(() => ({banner: null}))).banner === null, errors.slice(0, 5).join(" | "));
  } catch (err) {
    check("the run finished", false, err.message);  // a run cut short says so in its summary
    throw err;
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(OUT, `results-${PART}.json`), JSON.stringify(results, null, 1));
    console.log(failed ? `${failed} FAILED of ${Object.keys(results).length}` : `all ${Object.keys(results).length} passed`);
    process.exitCode = failed ? 1 : 0;
  }
})();
