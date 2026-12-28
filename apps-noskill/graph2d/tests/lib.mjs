import puppeteer from 'puppeteer';
import fs from 'node:fs';

export const BASE = process.env.BASE || 'http://127.0.0.1:49620/apps/graph/';
export const SHOTS = '/tmp/pg-shots';
fs.mkdirSync(SHOTS, { recursive: true });

export async function launch(extraArgs = []) {
  return puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...extraArgs],
  });
}

export async function newPage(browser, { width = 1360, height = 820, url = BASE, dark = false } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  if (dark) await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  const logs = { errors: [], warns: [] };
  page.on('pageerror', (e) => logs.errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') logs.errors.push('console.error: ' + m.text());
    if (m.type() === 'warning') logs.warns.push(m.text());
  });
  page.on('requestfailed', (r) => logs.errors.push('requestfailed: ' + r.url()));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('.app', { timeout: 10000 });
  return { page, logs };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const shot = (page, name, opts = {}) => page.screenshot({ path: `${SHOTS}/${name}.png`, ...opts });

let passed = 0, failed = 0;
export function check(name, cond, detail = '') {
  if (cond) { passed++; console.log('  ok  ', name); }
  else { failed++; console.log('  FAIL', name, detail); }
}
export function summary() {
  console.log(`\n${passed} passed, ${failed} failed`);
  return failed;
}

/** wait until the view stops changing (smooth zoom / inertia finished) */
export async function settled(page, quietMs = 250, maxMs = 5000) {
  const t0 = Date.now();
  let last = '', since = Date.now();
  while (Date.now() - t0 < maxMs) {
    const v = await page.evaluate(() => JSON.stringify(window.__pg.doc.view));
    if (v !== last) { last = v; since = Date.now(); }
    else if (Date.now() - since >= quietMs) return;
    await sleep(60);
  }
}
