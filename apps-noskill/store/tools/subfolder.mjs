// Serves dist/ from a deep subfolder URL (http://test.invalid/apps/penguin/store/) via request interception,
// to prove all asset paths are relative. No network port is used.
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, shot, settle, sleep } from './lib.mjs';

const DIST = path.resolve('dist');
const PREFIX = 'http://test.invalid/apps/penguin/store/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const browser = await launch();
const logs = [];
const external = [];
try {
  const page = await newPage(browser, { logs });
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const u = req.url();
    if (u.startsWith('data:') || u.startsWith('blob:')) return req.continue();
    if (!u.startsWith(PREFIX)) {
      external.push(u);
      return req.abort();
    }
    let rel = u.slice(PREFIX.length).split('?')[0].split('#')[0] || 'index.html';
    const f = path.join(DIST, rel);
    if (!f.startsWith(DIST) || !fs.existsSync(f)) return req.respond({ status: 404, body: 'nf ' + rel });
    req.respond({ status: 200, contentType: types[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await page.goto(PREFIX, { waitUntil: 'networkidle0' });
  await settle(page);
  const n = await page.$$eval('.scard', (e) => e.length);
  console.log('store cards:', n);
  await page.evaluate(() => (location.hash = '#/s/waveform/p/wf-lattice-61'));
  await sleep(500);
  await page.keyboard.press('3');
  await page.waitForSelector('.v3d canvas', { timeout: 20000 });
  await sleep(1500);
  await shot(page, 'subfolder-3d');
  console.log('suite href resolves to:', await page.$eval('a.suite', (a) => a.href));
  console.log('title:', await page.title());
} finally {
  await browser.close();
  console.log('external requests:', external.length ? external.join('\n') : 'none');
  console.log(logs.join('\n') || 'no console issues');
}
