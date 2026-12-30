/**
 * Capture the hub's preview screenshots: for every app in hub/src/apps.json that is built (docs/<id>/index.html exists),
 * serve docs/ on a free port, open the app in headless Chrome, wait for it to render, open its first demo when it has an
 * obvious demo launcher, and save docs/previews/<id>.png (1600 x 1000) plus docs/previews/<id>.thumb.webp (800 x 500).
 * Writes docs/previews/previews.json, which the hub reads, and reports the apps that are not built yet and any failures.
 *
 * Run it through scripts/previews.sh (puppeteer lives in scripts/browser):
 *   scripts/previews.sh            # every app
 *   scripts/previews.sh beats pdf  # only these
 *
 * Per-app steps go in hub/scripts/preview-steps.json, keyed by app id (all optional):
 *   {"hash": "#/song/1", "click": ["css selector", …], "demo": false, "wait": 5000}
 * hash: added to the app's URL. click: selectors clicked in order instead of the demo search. demo: false skips the
 * demo search. wait: extra settle time in ms for apps that animate in.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {staticHandler} from './static-server.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DOCS = path.resolve(HERE, '../../docs');
const OUT = path.join(DOCS, 'previews');
const APPS = JSON.parse(fs.readFileSync(path.resolve(HERE, '../src/apps.json'), 'utf8'));
const STEPS_FILE = path.join(HERE, 'preview-steps.json');
const MANIFEST_FILE = path.join(OUT, 'previews.json');

const VIEWPORT = {width: 1600, height: 1000};  // the hub's preview size (16:10)
const THUMB_SCALE = 0.5;  // 800 x 500: sharp on a card about 400 px wide at 2x pixel density
const THUMB_QUALITY = 0.86;  // WebP quality: no visible artefacts on UI text, about a tenth of the PNG's size
const BLANK_SPREAD = 2;  // luminance standard deviation (0-255) below which a frame is one flat colour: nothing rendered
const CONCURRENCY = 4;  // apps captured at once; WebGL apps render in software, so more slows each one down
const LOAD_TIMEOUT = 180000;  // ms for the page to load: the largest bundles (WASM, models) on a machine busy with many builds
const SETTLE = 2000;  // ms after load (and after each click) for canvases, WebGL and entry animations
const CLICK_SETTLE = 1200;  // ms after opening a demo menu, for the menu to show
const DEMO_LAUNCHER = /\bdemos?\b|\bexamples?\b|\bsamples?\b/i;  // the words a demo menu or button carries
const NOT_A_DEMO = /cancel|close|back|dismiss|new|empty|blank|penguin suite/i;  // overlay choices that never open a demo

const requireFromCwd = createRequire(path.join(process.cwd(), 'package.json'));  // puppeteer lives where the script is run from
const puppeteer = requireFromCwd('puppeteer');

/**
 * Pure function. Split the registry into apps to capture and apps that are not built.
 *
 * @param {{id: string}[]} apps - Registry entries
 * @param {(id: string) => boolean} isBuilt - Whether docs/<id>/index.html exists
 * @param {string[]} only - Ids to limit to (empty: all)
 * @returns {{built: object[], missing: object[]}}
 *
 * @example partitionApps([{id: 'a'}, {id: 'b'}, {id: 'c'}], id => id !== 'b', [])  // {built: [{id: 'a'}, {id: 'c'}], missing: [{id: 'b'}]}
 * @example partitionApps([{id: 'a'}, {id: 'b'}], () => true, ['b'])  // {built: [{id: 'b'}], missing: []}
 */
export function partitionApps(apps, isBuilt, only) {
  const chosen = apps.filter(app => only.length === 0 || only.includes(app.id));
  return {built: chosen.filter(app => isBuilt(app.id)), missing: chosen.filter(app => !isBuilt(app.id))};
}

/**
 * Command (runs in the page). Click the first visible demo launcher; if that opens a menu, list or dialog, click its
 * first choice that is not Cancel, Close or New. Returns what it clicked, for the report.
 *
 * @param {string} launcherSource - DEMO_LAUNCHER.source
 * @param {string} skipSource - NOT_A_DEMO.source
 * @param {'launcher'|'choice'} phase - Click the launcher, or a choice in the overlay it opened
 * @returns {string|null} Label clicked, or null when there is nothing to click
 */
function clickDemoInPage(launcherSource, skipSource, phase) {
  const launcher = new RegExp(launcherSource, 'i'), skip = new RegExp(skipSource, 'i');
  const visible = element => {
    const box = element.getBoundingClientRect(), style = getComputedStyle(element);
    return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' && !element.disabled;
  };
  const label = element => (element.getAttribute('aria-label') || element.textContent || element.getAttribute('title') || element.dataset.tooltip || '').trim().replace(/\s+/g, ' ');
  const clickable = 'button, a[href], [role=button], [role=menuitem], [role=option], [role=tab], li.dd-item';
  if (phase === 'launcher') {
    const found = [...document.querySelectorAll(clickable)].find(element => visible(element) && launcher.test(label(element)));
    if (!found) return null;
    found.click();
    return label(found);
  }
  const overlays = [...document.querySelectorAll('dialog[open], [role=menu], [role=listbox], .dd-menu, :popover-open')].filter(visible);
  for (const overlay of overlays.reverse()) {  // the newest overlay is last in the document
    const choices = [...overlay.querySelectorAll('[role=menuitem], [role=option], li.dd-item, button, a[href]')].filter(element => visible(element) && !skip.test(label(element)) && label(element));
    if (choices.length) {
      choices[0].click();
      return label(choices[0]);
    }
  }
  return null;
}

/**
 * Command. Open one app, bring it to its first demo, and save its screenshot and thumbnail.
 *
 * @param {object} browser - Puppeteer browser
 * @param {string} origin - Static server origin, e.g. http://127.0.0.1:41234
 * @param {{id: string}} app - Registry entry
 * @param {object} steps - This app's preview-steps.json entry ({} when none)
 * @returns {Promise<{demo: string, errors: string[]}>} What was clicked, and the page errors seen
 */
async function captureApp(browser, origin, app, steps) {
  const context = await browser.createBrowserContext();  // fresh storage: no theme or document left from another app or run
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport(VIEWPORT);
  await page.emulateMediaFeatures([{name: 'prefers-color-scheme', value: 'light'}, {name: 'prefers-reduced-motion', value: 'reduce'}]);
  await page.goto(`${origin}/${app.id}/${steps.hash ?? ''}`, {waitUntil: 'networkidle2', timeout: LOAD_TIMEOUT});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.body.innerText.trim().length > 0 || document.querySelector('canvas'), {timeout: LOAD_TIMEOUT});
  await sleep(SETTLE);
  const clicked = [];
  if (steps.click) {
    for (const selector of steps.click) {
      await page.waitForSelector(selector, {visible: true, timeout: LOAD_TIMEOUT});  // a step may wait on a world or document still loading
      await page.click(selector);
      clicked.push(selector);
      await sleep(CLICK_SETTLE);
    }
  } else if (steps.demo !== false) {
    const launcher = await page.evaluate(clickDemoInPage, DEMO_LAUNCHER.source, NOT_A_DEMO.source, 'launcher');
    if (launcher) {
      clicked.push(launcher);
      await sleep(CLICK_SETTLE);
      const choice = await page.evaluate(clickDemoInPage, DEMO_LAUNCHER.source, NOT_A_DEMO.source, 'choice');
      if (choice) clicked.push(choice);
    }
  }
  await page.mouse.move(VIEWPORT.width / 2, VIEWPORT.height / 2);
  await page.mouse.move(-1, -1);  // leave the window: no hover outline or tooltip in the shot
  await sleep(SETTLE + (steps.wait ?? 0));
  const png = await page.screenshot({type: 'png'});
  const {webp, spread} = await thumbnail(context, png);
  await context.close();
  if (spread < BLANK_SPREAD) throw new Error(`rendered a blank frame (luminance spread ${spread.toFixed(2)}); no preview saved${errors.length ? `; page errors: ${errors.join(' | ')}` : ''}`);
  fs.writeFileSync(path.join(OUT, `${app.id}.png`), png);
  fs.writeFileSync(path.join(OUT, `${app.id}.thumb.webp`), webp);
  return {demo: clicked.join(' → '), errors};
}

/**
 * Command. Scale a screenshot down to THUMB_SCALE as WebP, in a blank page of the given browser context, and measure
 * how much its luminance varies (a blank frame barely varies).
 *
 * @param {object} context - Puppeteer browser context
 * @param {Buffer} png - VIEWPORT-sized PNG, e.g. 1600 x 1000
 * @returns {Promise<{webp: Buffer, spread: number}>} (VIEWPORT x THUMB_SCALE) WebP, e.g. 800 x 500; luminance standard deviation 0-255
 */
async function thumbnail(context, png) {
  const page = await context.newPage();
  const result = await page.evaluate(async (base64, width, height, quality) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), {width, height});
    const context2d = canvas.getContext('2d');
    context2d.imageSmoothingQuality = 'high';
    context2d.drawImage(image, 0, 0, width, height);
    const {data} = context2d.getImageData(0, 0, width, height);
    let sum = 0, squares = 0;
    for (let index = 0; index < data.length; index += 4) {
      const luminance = 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
      sum += luminance;
      squares += luminance * luminance;
    }
    const count = data.length / 4;
    return {url: canvas.toDataURL('image/webp', quality), spread: Math.sqrt(Math.max(0, squares / count - (sum / count) ** 2))};
  }, png.toString('base64'), VIEWPORT.width * THUMB_SCALE, VIEWPORT.height * THUMB_SCALE, THUMB_QUALITY);
  await page.close();
  return {webp: Buffer.from(result.url.split(',')[1], 'base64'), spread: result.spread};
}

/** Command. Wait. @param {number} ms */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Command. Run `task` over `items`, at most `limit` at a time, in order of start.
 *
 * @param {any[]} items
 * @param {number} limit
 * @param {(item: any) => Promise<void>} task
 */
async function eachLimited(items, limit, task) {
  const queue = [...items];
  await Promise.all(Array.from({length: Math.min(limit, queue.length)}, async () => {
    while (queue.length) await task(queue.shift());
  }));
}

/** Command. Capture the previews, write the manifest, print a report; exit code 1 when any capture failed. */
async function main() {
  const only = process.argv.slice(2);
  const unknown = only.filter(id => !APPS.some(app => app.id === id));
  if (unknown.length) throw new Error(`Not in apps.json: ${unknown.join(', ')}`);
  const isBuilt = id => fs.existsSync(path.join(DOCS, id, 'index.html'));
  const {built, missing} = partitionApps(APPS, isBuilt, only);
  const steps = fs.existsSync(STEPS_FILE) ? JSON.parse(fs.readFileSync(STEPS_FILE, 'utf8')) : {};
  fs.mkdirSync(OUT, {recursive: true});
  const previous = fs.existsSync(MANIFEST_FILE) ? JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8')).apps : {};

// Puppeteer's default protocolTimeout is 180 s. Software WebGL on a 4-core CI runner needs longer for one screenshot of a heavy app (modular timed out in the first CI run), and a timeout fails the whole build.
const PROTOCOL_TIMEOUT_MS = 900_000;
// The heaviest app (modular) took 851 s of the 900 s in the CI run that passed and went over it in two later runs of the same code: four heavy apps share the runner's cores. A failed capture is retried once, alone, with twice the limit.
const RETRY_PROTOCOL_TIMEOUT_MS = 2 * PROTOCOL_TIMEOUT_MS;
  const server = http.createServer(staticHandler(DOCS));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  console.log(`Serving ${DOCS} at ${origin}; capturing ${built.length} app(s)`);
  const launchBrowser = protocolTimeout => puppeteer.launch({protocolTimeout, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']});
  const browser = await launchBrowser(PROTOCOL_TIMEOUT_MS);

  const captured = {}, failed = {};
  /** Command. Captures one app with the given browser: fills `captured[app.id]` and clears `failed[app.id]`, or sets `failed[app.id]` to the error message. */
  const tryCapture = async (browserToUse, app, label) => {
    const started = Date.now();
    try {
      const result = await captureApp(browserToUse, origin, app, steps[app.id] ?? {});
      captured[app.id] = result;
      delete failed[app.id];
      console.log(`  ok    ${app.id.padEnd(11)} ${((Date.now() - started) / 1000).toFixed(1)}s  ${label}demo: ${result.demo || '(none)'}${result.errors.length ? `  page errors: ${result.errors.length}` : ''}`);
      result.errors.forEach(error => console.log(`        page error: ${error}`));
    } catch (error) {
      failed[app.id] = failed[app.id] ? `${failed[app.id]}; retry: ${error.message}` : error.message;  // reported below and in the exit code; the other apps still get captured
      console.log(`  FAIL  ${app.id.padEnd(11)} ${label}${error.message}`);
    }
  };
  await eachLimited(built, CONCURRENCY, app => tryCapture(browser, app, ''));
  await browser.close();
  const retry = built.filter(app => failed[app.id]);
  if (retry.length) {  // one more try for each failed app, one at a time (nothing else competes for the cores); still failing = still FAILED below, exit code 1
    console.log(`Retrying ${retry.map(app => app.id).join(', ')} alone, protocolTimeout ${RETRY_PROTOCOL_TIMEOUT_MS / 1000} s`);
    const retryBrowser = await launchBrowser(RETRY_PROTOCOL_TIMEOUT_MS);
    for (const app of retry) await tryCapture(retryBrowser, app, '(retry) ');
    await retryBrowser.close();
  }
  server.close();

  const now = new Date().toISOString();
  const apps = Object.fromEntries(APPS.map(app => {
    const old = previous[app.id] ?? {};
    const fresh = captured[app.id];
    const kept = !fresh && old.preview && fs.existsSync(path.join(OUT, old.preview)) ? old : {};  // a preview from an earlier run stays until replaced
    const entry = fresh
      ? {preview: `${app.id}.png`, thumb: `${app.id}.thumb.webp`, width: VIEWPORT.width, thumbWidth: VIEWPORT.width * THUMB_SCALE, captured: now, demo: fresh.demo}
      : kept;
    return [app.id, {...entry, built: isBuilt(app.id)}];
  }));
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify({generated: now, apps}, null, 2) + '\n');

  console.log(`\nCaptured ${Object.keys(captured).length}, failed ${Object.keys(failed).length}, not built ${missing.length}. Manifest: ${path.relative(process.cwd(), MANIFEST_FILE)}`);
  if (missing.length) console.log(`Not built yet (skipped): ${missing.map(app => app.id).join(', ')}`);
  for (const [id, message] of Object.entries(failed)) console.log(`Failed: ${id}: ${message}`);
  process.exitCode = Object.keys(failed).length ? 1 : 0;
}

await main();
