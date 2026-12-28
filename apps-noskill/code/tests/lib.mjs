import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SHOTS = path.join(HERE, 'shots');
export const TMP = path.join(HERE, 'tmp');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch() {
  return puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    defaultViewport: { width: 1360, height: 840 },
  });
}

export const results = [];
export function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + detail));
}

export async function section(name, fn) {
  console.log('\n## ' + name);
  try {
    await fn();
  } catch (e) {
    check(name + ' (crashed)', false, e.stack || String(e));
  }
}

export function track(page, errors) {
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push('console.error: ' + m.text());
  });
}

export const T = (id) => `[data-testid=${id}]`;
export const editorValue = (page) => page.$eval(T('editor'), (e) => e.value);

export async function chord(page, mods, key) {
  for (const m of mods) await page.keyboard.down(m);
  await page.keyboard.press(key);
  for (const m of [...mods].reverse()) await page.keyboard.up(m);
}

export async function previewFrame(page) {
  const h = await page.$(T('preview-frame'));
  return h.contentFrame();
}

export async function setEditor(page, text) {
  await page.click(T('editor'));
  await chord(page, ['Control'], 'a');
  await page.keyboard.press('Backspace');
  // type() is slow for long text; insert in one go via execCommand-like input
  await page.evaluate((t) => {
    const ta = document.querySelector('[data-testid=editor]');
    ta.focus();
    document.execCommand('insertText', false, t);
  }, text);
}

export async function toastText(page) {
  return page.$$eval('.toast', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
}

export async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}

export async function freshStart(page, url) {
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => {
    try {
      localStorage.clear();
    } catch (e) {}
  });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector(T('start-screen'));
}

export async function openDemo(page, id) {
  if (!(await page.$(T('start-screen')))) {
    await page.click('.brand');
    await page.waitForSelector(T('start-screen'));
  }
  await page.click(T('demo-' + id));
  await page.waitForFunction(() => !document.querySelector('[data-testid=start-screen]'));
  await sleep(1200);
}
