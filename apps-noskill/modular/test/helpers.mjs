import puppeteer from 'puppeteer';
import fs from 'node:fs';

export const URL = process.env.APP_URL || 'http://localhost:49540/';
export const SHOTS = '/tmp/shots';
fs.mkdirSync(SHOTS, { recursive: true });

export async function launch(extra = []) {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', ...extra],
    defaultViewport: { width: 1440, height: 900 },
  });
  return browser;
}

export async function newPage(browser, { logs = true } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); if (logs && process.env.VERBOSE) console.log('[console]', m.text()); });
  page.errors = errors;
  return page;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
