import puppeteer from 'puppeteer';
import fs from 'node:fs';

export const URL_BASE = process.env.APP_URL || 'http://localhost:49600/';
export const SHOTS = '/tmp/shots';
fs.mkdirSync(SHOTS, { recursive: true });

export async function launch(extra = []) {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...extra],
    defaultViewport: { width: 1440, height: 860 },
  });
  return browser;
}

export async function openPage(browser, url = URL_BASE, opts = {}) {
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (m) => { const t = m.type(); if (process.env.DEBUG) console.log('  [console]', m.text());
    if (t === 'error' || t === 'warning') logs.push(`[${t}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  page.on('requestfailed', (r) => logs.push('[reqfail] ' + r.url()));
  if (opts.beforeLoad) await page.evaluateOnNewDocument(opts.beforeLoad);
  await page.goto(url, { waitUntil: 'networkidle0' });
  page.logs = logs;
  return page;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function shot(page, name) {
  const p = `${SHOTS}/${name}.png`;
  await page.screenshot({ path: p });
  return p;
}

export async function clickText(page, selector, text) {
  const handles = await page.$$(selector);
  for (const h of handles) {
    const t = await h.evaluate((el) => el.textContent.trim());
    if (t === text || t.startsWith(text) || t.replace(/^✓\s*/, '').startsWith(text)) { await h.click(); return true; }
  }
  throw new Error(`No ${selector} with text "${text}"`);
}

export async function menu(page, top, item) {
  await clickText(page, '.menubar .top', top);
  await sleep(120);
  try {
    await clickText(page, '.menu .item', item);
  } catch (e) {
    const info = await page.evaluate(() => { const els = [...document.querySelectorAll('.menu .item')]; return els.map((x) => x.textContent.trim()).slice(0, 4).join('|') + ' :: ' + (document.querySelector('.scrim,.ctx-scrim,.busy')?.className || 'no overlay'); });
    await shot(page, 'menu-fail');
    throw new Error(e.message + ' [' + info + ']');
  }
  await sleep(150);
}
