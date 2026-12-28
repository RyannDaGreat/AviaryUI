import puppeteer from 'puppeteer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function findChrome() {
  try {
    const p = puppeteer.executablePath();
    if (p && fs.existsSync(p)) return p;
  } catch { /* fall through */ }
  const root = path.join(os.homedir(), '.cache/puppeteer/chrome');
  const dirs = fs.readdirSync(root).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]));
  for (const d of dirs) {
    const p = path.join(root, d, 'chrome-linux64', 'chrome');
    if (fs.existsSync(p)) return p;
  }
  throw new Error('no chrome found');
}

export async function launch(extra = []) {
  return puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle', '--ignore-gpu-blocklist', '--window-size=1440,900', ...extra],
    defaultViewport: { width: 1440, height: 900 },
  });
}

export const BASE = process.env.BASE || 'http://localhost:49610/';

export function watch(page, log) {
  page.on('console', (m) => {
    const t = m.type();
    if (t === 'error' || t === 'warning') log.push(`[console.${t}] ${m.text()}`);
  });
  page.on('pageerror', (e) => log.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => log.push(`[requestfailed] ${r.url()} ${r.failure() && r.failure().errorText}`));
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
