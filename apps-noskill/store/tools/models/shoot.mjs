// Usage: node tools/models/shoot.mjs --kinds tent,bag --views 3q,side --cols 4 --cell 400 --colors "#d9482b,#222" --out tools/models/out/sheet.png
// Run `npx vite build -c tools/models/vite.config.mjs` first (the `sheet.sh` wrapper does both).
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];

const list = (s) => (s ? s.split(',').filter(Boolean) : undefined);
const opts = {
  kinds: list(args.kinds),
  views: list(args.views) || ['3q'],
  colors: list(args.colors) || ['#d9482b'],
  cols: args.cols ? +args.cols : undefined,
  cell: args.cell ? +args.cell : 400,
  zoom: args.zoom ? +args.zoom : 1,
  label: args.label,
  accent: args.accent,
};
const out = path.resolve(args.out || path.join(here, 'out/sheet.png'));

const browser = await puppeteer.launch({
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage();
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /ERR/.test(t)) console.log('[page]', t); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(pathToFileURL(path.join(here, 'out/index.html')).href);
  await page.waitForFunction('window.ready === true', { timeout: 20000 });
  if (args.tri) { console.log((await page.evaluate((k) => window.triReport(k, 14), args.tri)).join('\n')); }
  const res = await page.evaluate((o) => window.renderSheet(o), opts);
  fs.writeFileSync(out, Buffer.from(res.url.split(',')[1], 'base64'));
  console.log('wrote', out, res.info.map((i) => `${i.kind}:${i.tris}`).join(' '));
} finally {
  await browser.close();
}
