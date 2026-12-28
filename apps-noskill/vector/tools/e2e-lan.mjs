import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage, shot, sleep, tid, helpers, reporter } from './lib.mjs';
const URL = process.argv[2] || (() => { throw new Error("set the first argument=http://<LAN address of this machine>:49630/ (an address other than localhost: this check needs an insecure context)"); })();
const DL = path.resolve('out/dl-lan');
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const b = await launch();
const { ok } = reporter();
try {
  const { page, errors } = await openPage(b, URL);
  const client = await page.createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  const h = helpers(page);
  await sleep(1200);
  const env = await page.evaluate(() => ({ secure: window.isSecureContext, save: typeof window.showSaveFilePicker, open: typeof window.showOpenFilePicker, uuid: typeof crypto.randomUUID, clip: typeof navigator.clipboard }));
  console.log('env', JSON.stringify(env), URL);
  ok('page is NOT a secure context', env.secure === false);
  ok('no File System Access API on http', env.save === 'undefined');
  const foot = await page.evaluate(() => document.querySelector('.foot')?.innerText || '');
  ok('start screen explains plain-http limitation', /plain http/i.test(foot), foot);
  await shot(page, 'lan-start');
  await page.click(tid('start-demo-poster')); await sleep(1500);
  const n0 = (await h.nodes()).length;
  ok('demo loads over LAN http', n0 > 50, String(n0));
  const status = await page.evaluate(() => document.querySelector('[data-testid=statusbar]').innerText);
  ok('status bar mentions plain http', /plain http/i.test(status), status);
  // draw + copy/paste + undo work (no clipboard API needed)
  await h.tool('r'); await h.drag(10, 10, 100, 100);
  await h.key('c', ['Control']); await h.key('v', ['Control']);
  ok('copy/paste works without Clipboard API', (await h.nodes()).length === n0 + 2);
  await h.key('z', ['Control']); await h.key('z', ['Control']);
  ok('undo works', (await h.nodes()).length === n0);
  await h.key('s', ['Control']);
  const t0 = Date.now(); let f = null;
  while (Date.now() - t0 < 10000 && !f) { f = fs.readdirSync(DL).find((x) => x.endsWith('.pvec')); await sleep(150); }
  ok('Ctrl+S downloads .pvec over http', !!f);
  const toast = await page.evaluate(() => document.querySelector('[data-testid=toasts]')?.innerText);
  ok('toast tells the user what happened and why', /http/i.test(toast) && /download/i.test(toast), toast);
  await shot(page, 'lan-toast');
  // export works too
  await page.evaluate(() => { window.__pv.app.dialog = 'export'; }); await sleep(300);
  await page.click(tid('fmt-png')); await page.click(tid('which-current')); await page.click(tid('do-export'));
  let png = null; const t1 = Date.now();
  while (Date.now() - t1 < 20000 && !png) { png = fs.readdirSync(DL).find((x) => x.endsWith('.png')); await sleep(200); }
  ok('PNG export works over http', !!png);
  ok('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) { console.log('ERR', e); } finally { await b.close(); }
