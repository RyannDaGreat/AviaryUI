import puppeteer from 'puppeteer';
import fs from 'node:fs';

export const URL_BASE = process.env.PF_URL || 'http://localhost:49530/';
export const OUT = new URL('../shots/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

export async function launch(extra = {}) {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--window-size=1280,760'],
    defaultViewport: { width: 1280, height: 720 },
    ...extra,
  });
  return browser;
}

export async function openPage(browser, url = URL_BASE, { w = 1280, h = 720 } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h });
  const errors = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('[data-testid="sim-canvas"]');
  await page.waitForFunction(() => window.__pf && window.__pf.sim, { timeout: 30000 });
  return { page, errors };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// advance the sim deterministically (loop stopped) and render
export async function advance(page, n) {
  await page.evaluate((n) => { window.__pf.stopLoop(); window.__pf.step(n); }, n);
}
export async function shot(page, name) {
  await page.screenshot({ path: OUT + name + '.png' });
}
