import puppeteer from 'puppeteer';
import fs from 'node:fs';

export const URL_BASE = process.env.PCAD_URL || 'http://localhost:49640/';
export const SHOTS = new URL('../../shots/', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });

export async function launch() {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1500,950'],
    defaultViewport: { width: 1500, height: 950 },
  });
  return browser;
}

export async function open(browser, url = URL_BASE) {
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || m.type() === 'warn' || m.type() === 'warning') logs.push(`[${m.type()}] ${t}`); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__app && window.__app.ready, { timeout: 60000 });
  return { page, logs };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function shot(page, name) { await page.screenshot({ path: SHOTS + name + '.png' }); }

/** project a world point to page coordinates using the live three.js camera */
export function projectFn() {
  return (x, y, z) => {
    const cam = window.__vp.camera;
    cam.updateMatrixWorld();
    const m = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements;
    const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14], W = m[3] * x + m[7] * y + m[11] * z + m[15];
    const px = p[0] * X + p[4] * Y + p[8] * Z + p[12] * W, py = p[1] * X + p[5] * Y + p[9] * Z + p[13] * W, pw = p[3] * X + p[7] * Y + p[11] * Z + p[15] * W;
    const r = document.querySelector('[data-testid="viewport-canvas"]').getBoundingClientRect();
    return { x: r.left + ((px / pw + 1) / 2) * r.width, y: r.top + ((1 - py / pw) / 2) * r.height };
  };
}
