// Run against the built dist served from a subfolder: assets, workers, demos, export, hub link.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage, shot, sleep, clickText, menu } from './lib.mjs';

let fails = 0;
const ok = (c, msg) => { if (c) console.log('  ok  ', msg); else { fails++; console.log('  FAIL', msg); } };
const DL = '/tmp/pa-downloads3';
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const BASE = 'http://localhost:49600/apps/penguin-audio/';
const browser = await launch();
try {
  const client = await browser.target().createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
  const page = await openPage(browser, BASE, { beforeLoad: () => { delete window.showSaveFilePicker; } });
  const failed = [];
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()); });
  await page.reload({ waitUntil: 'networkidle0' });
  await shot(page, '100-subfolder-start');
  ok(!!(await page.$('.card')), 'start screen renders from the subfolder');
  await clickText(page, '.card', 'Noisy Recording Rescue');
  await page.waitForFunction(() => document.querySelector('.canvas-wrap') && !document.querySelector('.busy'), { timeout: 30000 });
  await sleep(800);
  // effect uses the web worker bundle
  await menu(page, 'Effect', 'Amplify…');
  await clickText(page, '.modal button', 'Apply');
  await page.waitForFunction(() => !document.querySelector('.busy') && !document.querySelector('.modal'), { timeout: 30000 });
  ok(/Amplify/.test(await page.evaluate(() => document.querySelector('.status .msg').textContent)), 'effect ran (worker bundle loads from the subfolder)');
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
  const t0 = Date.now(); let f;
  while (Date.now() - t0 < 20000 && !(f = fs.readdirSync(DL).find((x) => /\.pgaudio$/.test(x)))) await sleep(200);
  ok(!!f, 'project download works');
  const hub = await page.$eval('a.suite', (a) => a.href);
  ok(hub === 'http://localhost:49600/', `Penguin Suite link resolves to the hub (${hub})`);
  await Promise.all([page.waitForNavigation(), page.click('a.suite')]);
  ok(/Penguin Suite hub/.test(await page.title()), 'link navigates to ../../ (hub page)');
  console.log('failed requests:', failed, 'logs:', page.logs);
  ok(failed.length === 0, 'no 4xx/5xx requests');
  ok(page.logs.length === 0, 'no console errors');
} catch (e) { fails++; console.log('TEST ERROR', e.stack || e.message); } finally { await browser.close(); }
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
