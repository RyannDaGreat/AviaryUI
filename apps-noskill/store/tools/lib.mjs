// Shared puppeteer helpers for the test scripts.
import puppeteer from 'puppeteer';
import fs from 'node:fs';

export const BASE = process.env.BASE || 'http://localhost:49570/';
export const OUT = process.env.OUT || '/tmp/shots';
fs.mkdirSync(OUT, { recursive: true });

export async function launch() {
  return puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
  });
}

export async function newPage(browser, { w = 1360, h = 900, logs = [] } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h });
  page.on('console', (m) => {
    const t = m.type();
    if (t === 'error' || t === 'warning') logs.push(`[${t}] ${m.text()}`);
  });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  page.on('requestfailed', (r) => logs.push('[reqfail] ' + r.url()));
  return page;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function shot(page, name) {
  const p = `${OUT}/${name}.png`;
  await page.screenshot({ path: p });
  return p;
}

// wait until no shimmer placeholders remain (all images rendered)
export async function settle(page, timeout = 30000) {
  await page.waitForFunction(() => !document.querySelector('.shimmer'), { timeout }).catch(() => {});
  await sleep(300);
}
