import puppeteer from 'puppeteer';
import fs from 'node:fs';

export const URL_BASE = process.env.PV_URL || 'http://localhost:49630/';
export async function launch(extra = {}) {
  const browser = await puppeteer.launch({
    args: ['--no-sandbox', '--window-size=1500,950', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    defaultViewport: { width: 1500, height: 940 },
    ...extra,
  });
  return browser;
}
export async function openPage(browser, url = URL_BASE) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  await page.goto(url, { waitUntil: 'networkidle0' });
  return { page, errors };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function shot(page, name) {
  fs.mkdirSync('out/shots', { recursive: true });
  return page.screenshot({ path: `out/shots/${name}.png` });
}
export const tid = (id) => `[data-testid="${id}"]`;

export function helpers(page) {
  const W = (wx, wy) => page.evaluate((wx, wy) => {
    const v = window.__pv.app.view, r = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
    return [r.left + wx * v.z + v.x, r.top + wy * v.z + v.y];
  }, wx, wy);
  const drag = async (x0, y0, x1, y1, steps = 8, mods = []) => {
    const [a, c] = await W(x0, y0); const [d, e] = await W(x1, y1);
    for (const m of mods) await page.keyboard.down(m);
    await page.mouse.move(a, c); await page.mouse.down();
    for (let i = 1; i <= steps; i++) await page.mouse.move(a + ((d - a) * i) / steps, c + ((e - c) * i) / steps);
    await page.mouse.up();
    for (const m of mods) await page.keyboard.up(m);
  };
  const click = async (x, y, opts = {}) => { const [a, c] = await W(x, y); await page.mouse.click(a, c, opts); };
  const dbl = async (x, y) => { const [a, c] = await W(x, y); await page.mouse.click(a, c, { count: 2 }); };
  const tool = async (k) => { await page.keyboard.press(k); await sleep(50); };
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const key = async (k, mods = []) => { for (const m of mods) await page.keyboard.down(m); await page.keyboard.press(k); for (const m of mods) await page.keyboard.up(m); await sleep(40); };
  const nodes = () => page.evaluate(() => { const out = []; const w = (arr) => arr.forEach((n) => { out.push(n); if (n.type === 'group') w(n.children); }); window.__pv.app.doc.layers.forEach((l) => w(l.children)); return JSON.parse(JSON.stringify(out)); });
  return { W, drag, click, dbl, tool, ev, key, nodes };
}
export function reporter() {
  const results = [];
  const ok = (name, cond, extra = '') => { results.push([cond, name]); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra); };
  return { ok, results };
}
