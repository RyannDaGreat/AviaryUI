/**
 * Shared harness for the Ages playtests (tests/ages_solve_<id>.mjs). Launches headless Chromium with software WebGL, loads the game,
 * installs `window.A` (tests/ages/page.js) and starts a home world. Each test then links into its Age and plays it with real input.
 *
 * Run from agents/.scratchpad/tools through the browser slot, with VOXEL_URL pointing at a running dev server or build:
 *   NODE_PATH=$PWD/node_modules VOXEL_URL=http://localhost:PORT/ bash browser_slot.sh node ../../../apps/voxel/tests/ages_solve_kettle.mjs [outDir]
 */
import {createRequire} from "node:module";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const require = createRequire(import.meta.url); // honours NODE_PATH, which ES module imports do not
const puppeteer = require("puppeteer");
const HERE = path.dirname(fileURLToPath(import.meta.url));
/** A single page call (many seconds of simulated play under software rendering) may run long. */
const PROTOCOL_TIMEOUT_MS = 1800000;
/** Page load budget: the dev server is slow to first byte when the machine is loaded. */
const PAGE_LOAD_MS = 300000;
/** The first step (a home world) normally takes under a minute; when the page's workers fail to start it never ends. After this long the run exits with STALLED_EXIT so a wrapper can start it again. */
const BOOK_CLICKABLE_MS = 60000;
/** After the click on the book's picture the link starts at once (a fade of a second, then the new world). */
const LINK_START_MS = 15000;
const STARTUP_MS = 240000, STALLED_EXIT = 3, STALL_POLL_MS = 5000;
const VIEWPORT = {width: 1280, height: 800}, SIM_VIEWPORT = {width: 320, height: 180}; // the world is drawn small while the test plays (software GL cost follows the pixel count) and large for screenshots

/**
 * Command. Opens the game and runs `steps(ctx)`; prints a line per step and exits 1 on any failure or console error.
 *
 * @param {string} name - test name (output folder name)
 * @param {(ctx: {page: object, shot: Function, step: Function, out: string, big: Function}) => Promise<void>} steps
 */
/**
 * Query. Whether a module is the script node was started with (so a solve script runs itself when started alone and only exports when ages_solve_all imports it).
 * @param {string} url - import.meta.url of the module
 */
export const isMain = url => process.argv[1] === fileURLToPath(url);

/** An error the page prints when a worker cannot start. Only seen while the machine is overloaded; it is printed as a warning, not a failure, once all steps passed. */
/** A page console line starting with this is echoed to the log: a step can print its progress with console.log("@@ ..."). */
const TRACE_PREFIX = "@@";
const LOAD_TROUBLE = /its script did not load or threw before starting/;
export async function runAgeTest(name, steps) {
  const url = process.env.VOXEL_URL ?? "http://localhost:49320/";
  const out = path.resolve(process.argv[2] ?? path.join(process.env.AGES_OUT ?? path.join(HERE, "out"), name));
  fs.mkdirSync(out, {recursive: true});
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"]});
  let failed = false, watchdog;
  try {
    const page = await browser.newPage();
    await page.setViewport(SIM_VIEWPORT);
    const errors = [];
    let stepsDone = 0;
    const started = Date.now();
    watchdog = setInterval(() => { if (!stepsDone && Date.now() - started > STARTUP_MS) { console.log("STALLED: no step finished in " + STARTUP_MS / 1000 + " s (page workers probably did not start)"); browser.process().kill("SIGKILL"); process.exit(STALLED_EXIT); } }, STALL_POLL_MS);
    page.on("pageerror", e => errors.push(`pageerror ${e.stack ?? e.message}`));
    page.on("console", m => { const t = m.text(); if (m.type() === "error" && !t.includes("403")) { errors.push(t); console.log("console error:", t.slice(0, 200)); } else if (t.includes("ERROR:")) errors.push(t); else if (t.startsWith(TRACE_PREFIX)) console.log("page:", t); });
    await page.goto(`${url}?theme=dark&backdrop=off&scripted=1`, {waitUntil: "load", timeout: PAGE_LOAD_MS});
    await page.waitForFunction("window.__voxel", {timeout: 120000});
    for (const file of ["page.js", "nav.js"]) await page.addScriptTag({content: fs.readFileSync(path.join(HERE, file), "utf8")});
    if (process.env.AGES_TRACE) await page.evaluate(() => { A.trace = true; }); // AGES_TRACE=1: every planned walk step is echoed to the log
    let n = 0;
    /** Command. Draws the current state to a PNG named by order. */
    const shot = async label => { await page.setViewport(VIEWPORT); await page.evaluate(() => { for (const b of document.querySelectorAll("button")) if (/^dismiss$/i.test(b.textContent.trim())) b.click(); }); /* the machine-load warning banner would cover the top of every shot (the warning itself is still in the console errors) */ await page.evaluate(() => A.frames(3)); const f = path.join(out, `${String(++n).padStart(2, "0")}_${label}.png`); await page.screenshot({path: f}); await page.setViewport(SIM_VIEWPORT); console.log("shot", f); return f; };
    /** Command. Runs one named page-side step; logs its result. */
    const step = async (label, fn, ...args) => { const t0 = Date.now(); const r = await page.evaluate(fn, ...args); stepsDone++; console.log(`ok   ${label} (${((Date.now() - t0) / 1000).toFixed(0)} s)`, r === undefined ? "" : JSON.stringify(r)); return r; };
    await step("home world", () => A.load({name: "t", seed: "penguin", mode: "survival", time: 0.3}));
    /** Command. Runs `fn` with the large viewport (dialogs and clicks need room), then goes back to the small one. */
    const big = async fn => { await page.setViewport(VIEWPORT); try { return await fn(); } finally { await page.setViewport(SIM_VIEWPORT); } };
    /**
     * Command. Waits for the open book's picture to be clickable (the page leaves riffle over it first), takes a shot of the book, and clicks the
     * picture with the mouse, as a player does. Throws naming the element that covers it when it never becomes clickable.
     */
    const touchBook = async shot => big(async () => {
      await page.waitForSelector(".book-panel", {timeout: 60000});
      const clickable = () => { const b = document.querySelector(".book-panel"), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); };
      await page.waitForFunction(clickable, {timeout: BOOK_CLICKABLE_MS}).catch(async e => { throw new Error("book picture never became clickable: " + await page.evaluate(() => { const b = document.querySelector(".book-panel"), r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.outerHTML.slice(0, 200); }) + " (" + e.message + ")"); });
      await shot("book");
      await page.setViewport(VIEWPORT); // a shot leaves the small viewport on; the click needs the big layout again
      await page.evaluate(() => A.frames(2));
      const c = await page.evaluate(() => { const r = document.querySelector(".book-panel").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); // page.click refuses: the book is drawn with a 3D transform
      await page.evaluate(() => { __voxel.game.manualClock = false; }); // the link loads the next world over real frames: it never finishes while the test steps the clock by hand
      await page.mouse.click(...c);
      await page.waitForFunction(() => __voxel.game.ages.linking, {timeout: LINK_START_MS}).catch(async e => { throw new Error("the click did not start a link: " + JSON.stringify(await page.evaluate(() => ({linking: __voxel.game.ages.linking, id: __voxel.game.ages.id, dialog: !!document.querySelector("dialog[open]"), loading: __voxel.game.loading}))) + " (" + e.message + ")"); });
    });
    await steps({page, shot, step, out, big, touchBook});
    const loadTrouble = errors.filter(e => LOAD_TROUBLE.test(e)), real = errors.filter(e => !LOAD_TROUBLE.test(e));
    if (loadTrouble.length) console.log(`WARNING: ${loadTrouble.length} worker start-up errors (an overloaded machine drops worker scripts; every step still passed):\n` + [...new Set(loadTrouble)].join("\n"));
    if (real.length) { failed = true; console.log("CONSOLE ERRORS:\n" + real.join("\n")); }
  } catch (e) {
    failed = true; console.log("FAIL", e.message);
  } finally { clearInterval(watchdog); await browser.close(); }
  console.log(failed ? "RESULT: FAIL" : "RESULT: PASS");
  process.exit(failed ? 1 : 0);
}
