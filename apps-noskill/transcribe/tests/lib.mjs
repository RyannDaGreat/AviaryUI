import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const shots = path.join(here, 'screenshots');
fs.mkdirSync(shots, { recursive: true });
export const URL_BASE = process.env.APP_URL || 'http://localhost:49590/';

export async function launch(extra = []) {
  return puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', ...extra],
  });
}

export async function newPage(browser, { width = 1360, height = 900, url = URL_BASE, init } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()}`));
  page.logs = logs;
  const external = [];
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('data:') && !u.startsWith('blob:') && !u.startsWith(new URL(url).origin)) external.push(u);
  });
  page.external = external;
  if (init) await page.evaluateOnNewDocument(init);
  await page.goto(url, { waitUntil: 'load' });
  return page;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function shot(page, name) {
  await page.screenshot({ path: path.join(shots, name + '.png') });
}

let failures = 0;
export function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
  if (!ok) failures++;
}
export const failCount = () => failures;

export async function waitFor(page, fn, timeout = 30000, arg) {
  return page.waitForFunction(fn, { timeout }, arg);
}
