import puppeteer from 'puppeteer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function chromePath() {
  const base = path.join(os.homedir(), '.cache/puppeteer/chrome');
  const vers = fs.readdirSync(base).sort();
  return path.join(base, vers[vers.length - 1], 'chrome-linux64/chrome');
}
export async function launch(extra = []) {
  return puppeteer.launch({
    executablePath: chromePath(), headless: 'new',
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--window-size=1400,900', ...extra],
    defaultViewport: { width: 1400, height: 900 },
  });
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function lanIp() {
  for (const list of Object.values(os.networkInterfaces())) for (const i of list) if (i.family === 'IPv4' && !i.internal) return i.address;
  return 'localhost';
}
export const SHOTS = path.resolve('tests/shots');
fs.mkdirSync(SHOTS, { recursive: true });
export async function shot(page, name) { await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }

export function watch(page, errors) {
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
}
