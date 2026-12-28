// Loads the production build from a nested folder, checks assets, worker, suite link and thumbnails.
import { launch, watch, sleep } from './helpers.mjs';
import os from 'node:os';

function lanIp() {
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i.family === 'IPv4' && !i.internal) return i.address;
  return 'localhost';
}
const base = `http://${lanIp()}:49610/suite/apps/penguin-graph-3d/`;
const b = await launch();
let fail = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fail++; };
try {
  const page = await b.newPage();
  const log = [];
  watch(page, log);
  const bad = [];
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await page.goto(base, { waitUntil: 'load' });
  await sleep(3500);
  ok(await page.$('[data-testid=start-dialog]') !== null, 'start dialog renders from a sub-folder');
  const imgs = await page.$$eval('.card img.thumb', (e) => e.map((i) => i.complete && i.naturalWidth > 0));
  ok(imgs.length >= 12 && imgs.every(Boolean), `thumbnails loaded (${imgs.filter(Boolean).length}/${imgs.length})`);
  await page.screenshot({ path: 'shots/prod-start.png' });
  await page.click('[data-demo="gyroid"]');
  await sleep(5000);
  const tris = await page.$eval('[data-testid=tri-count]', (e) => parseInt(e.textContent.replace(/[^\d]/g, ''), 10));
  ok(tris > 1000, 'gyroid meshed by the worker from the sub-folder (' + tris + ' triangles)');
  const hits = await page.evaluate(() => fetch('/__hits').then((r) => r.json()));
  ok(hits.some((h) => /implicit\.worker/.test(h)), 'worker script was requested');
  const href = await page.$eval('a.suite-link', (a) => a.href);
  ok(href === `http://${lanIp()}:49610/suite/`, 'Penguin Suite link resolves to the hub: ' + href);
  const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family));
  console.log('  loaded fonts:', [...new Set(fonts)].join(', ') || '(none yet)');
  const external = hits.filter((h) => !h.startsWith('/suite/') && h !== '/__hits' && h !== '/favicon.ico');
  ok(external.length === 0, 'no requests outside the app folder: ' + external.join(','));
  ok(bad.length === 0, 'no failed responses ' + bad.join(','));
  ok(log.length === 0, 'no console problems ' + log.join(' | '));
  await page.click('a.suite-link').catch(() => {});
  await sleep(600);
  ok(/Penguin Suite hub/.test(await page.title()), 'clicking Penguin Suite navigates to the hub page');
} finally {
  await b.close();
}
process.exit(fail ? 1 : 0);
