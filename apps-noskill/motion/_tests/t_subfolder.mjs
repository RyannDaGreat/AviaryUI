// Serves the production build from a deep sub-folder of a fake origin via request interception
// (no extra server port needed) to prove all asset URLs are relative.
import fs from 'node:fs';
import path from 'node:path';
import { launch, sleep, shot } from './lib.mjs';

const dist = path.resolve(process.argv[2] || 'dist');
const base = 'http://pm-suite.test/hub/apps/penguin-motion/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
let pass = 0, failN = 0;
const check = (n, c, e = '') => { if (c) { pass++; console.log('  PASS', n); } else { failN++; console.log('  FAIL', n, e); } };

const browser = await launch();
try {
  const page = await browser.newPage();
  const logs = [];
  const external = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror ' + e.message));
  await page.setRequestInterception(true);
  const served = [];
  page.on('request', (req) => {
    const u = new URL(req.url());
    if (u.protocol === 'data:' || u.protocol === 'blob:') return req.continue();
    if (u.origin !== 'http://pm-suite.test') { external.push(req.url()); return req.respond({ status: 404, body: 'no' }); }
    if (!u.pathname.startsWith('/hub/apps/penguin-motion/')) { served.push('404 ' + u.pathname); return req.respond({ status: 404, body: 'nf' }); }
    let rel = u.pathname.slice('/hub/apps/penguin-motion/'.length) || 'index.html';
    const f = path.join(dist, rel);
    if (fs.existsSync(f) && fs.statSync(f).isFile()) {
      served.push('200 ' + rel);
      return req.respond({ status: 200, contentType: types[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    }
    served.push('404 ' + rel);
    req.respond({ status: 404, body: 'nf' });
  });
  await page.goto(base, { waitUntil: 'load' });
  await sleep(1500);
  check('app mounted from sub-folder', await page.evaluate(() => !!document.querySelector('.dcard')));
  check('no external requests', external.length === 0, external.join(','));
  check('no 404s', !served.some((s) => s.startsWith('404')), served.filter((s) => s.startsWith('404')).join(','));
  const href = await page.evaluate(() => [...document.querySelectorAll('a')].filter((a) => a.textContent.includes('Penguin Suite')).map((a) => a.href));
  console.log('   Penguin Suite links:', href);
  check('Penguin Suite link resolves to the hub two levels up', href.length > 0 && href.every((h) => h === 'http://pm-suite.test/hub/'), href.join(','));
  await page.evaluate(() => document.querySelectorAll('.dcard')[2].click());
  await sleep(2500);
  check('demo loads from sub-folder', (await page.evaluate(() => window.__S.project.clips.length)) > 5);
  await page.evaluate(() => window.__player.seek(8));
  await sleep(1200);
  const stat = await page.evaluate(() => { const c = document.querySelector('canvas.cv'); const g = document.createElement('canvas'); g.width = 32; g.height = 18; const x = g.getContext('2d'); x.drawImage(c, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let mn = 255, mx = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; mn = Math.min(mn, l); mx = Math.max(mx, l); } return mx - mn; });
  check('renders from sub-folder', stat > 40, String(stat));
  console.log('   requests:', served.length, 'logs:', logs);
  check('no console problems', logs.length === 0);
  await shot(page, 'subfolder');
} finally { await browser.close(); }
console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
