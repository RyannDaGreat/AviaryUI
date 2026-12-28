import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const APP = process.env.APP_URL || 'http://localhost:49520/';
export const OUT = path.join(here, 'shots');
fs.mkdirSync(OUT, { recursive: true });

export async function launch(extra = []) {
  return puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required',
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--window-size=1600,950', ...extra],
    defaultViewport: { width: 1600, height: 950 },
  });
}

export async function openPage(browser, url = APP) {
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (m) => { const t = m.type(); if (t === 'error' || t === 'warning') logs.push(`[${t}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  page.logs = logs;
  await page.goto(url, { waitUntil: 'load' });
  await sleep(800);
  return page;
}

export const shot = async (page, name) => {
  const p = path.join(OUT, name + '.png');
  await page.screenshot({ path: p });
  return p;
};
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
