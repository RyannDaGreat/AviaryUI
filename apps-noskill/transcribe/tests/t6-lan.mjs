// Plain http from a LAN IP (not a secure context): everything must degrade with a clear message, never silently.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { launch, newPage, shot, sleep, check, failCount, waitFor, here } from './lib.mjs';

const ip = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
const port = new URL(process.env.APP_URL || 'http://localhost:49590/').port || '80';
const url = `http://${ip}:${port}${new URL(process.env.APP_URL || 'http://localhost:49590/').pathname}`;
console.log('LAN URL', url);
const dl = path.join(here, 'tmp', 'downloads-lan');
fs.rmSync(dl, { recursive: true, force: true });
fs.mkdirSync(dl, { recursive: true });

const browser = await launch();
try {
  const page = await newPage(browser, { url, init: `localStorage.setItem('penguin-transcribe:settings:v1', JSON.stringify({model:'tiny'}));` });
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl, eventsEnabled: true });
  await sleep(600);
  const env = await page.evaluate(() => ({ secure: window.isSecureContext, gpu: 'gpu' in navigator, md: !!navigator.mediaDevices, fsa: 'showSaveFilePicker' in window, caches: typeof caches }));
  console.log('env', JSON.stringify(env));
  check('page is NOT a secure context (test is meaningful)', env.secure === false);
  const notice = await page.$eval('[data-testid="notice"]', (e) => e.textContent).catch(() => '');
  check('http notice banner explains limits', /plain http/.test(notice) && /Microphone/.test(notice), notice.slice(0, 120));
  await shot(page, 't6-lan-start');

  await page.click('[data-testid="start-rec"]');
  await waitFor(page, () => document.querySelector('[data-testid="mic-dialog"]'), 4000);
  const reason = await page.$eval('[data-testid="mic-reason"]', (e) => e.textContent);
  check('Record shows a clear secure-context explanation', /secure context/.test(reason) && /https/.test(reason), reason.slice(0, 140));
  await shot(page, 't6-lan-mic-dialog');
  await page.keyboard.press('Escape');

  await page.click('[data-testid="demo-card"][data-demo="hola-pinguino"]');
  await waitFor(page, () => document.querySelectorAll('.w').length > 30, 20000);
  check('demo opens over http', true);
  await page.click('.w[data-i="20"]');
  await sleep(300);
  check('seek works over http', (await page.$eval('video', (v) => v.currentTime)) > 3);

  // re-run on WASM over http
  await page.click('[data-testid="rerun-btn"]');
  await waitFor(page, () => /Transcribing|Detecting/.test(document.querySelector('[data-testid="job-banner"]')?.textContent || ''), 90000);
  await waitFor(page, () => !document.querySelector('[data-testid="job-banner"]'), 120000);
  await sleep(500);
  const eng = await page.$eval('[data-testid="engine-status"]', (e) => e.textContent.replace(/\s+/g, ' ').trim());
  check('engine falls back to WASM with an explanation about http', /WASM/.test(eng) && /secure context|https/i.test(eng), eng);
  const txt = await page.$eval('[data-testid="transcript"]', (e) => e.textContent);
  check('recognition works over plain http', /pingüinos|colonia|amigos/i.test(txt), txt.slice(0, 100));
  await shot(page, 't6-lan-transcribed');

  // save / export fall back to downloads
  await page.click('[data-testid="exp-vtt"]');
  await page.click('[data-testid="save-btn"]');
  await sleep(1500);
  const files = fs.readdirSync(dl);
  check('downloads work over http', files.some((f) => f.endsWith('.vtt')) && files.some((f) => f.endsWith('.penguin')), files.join(', '));
  const sidebar = await page.$eval('aside', (a) => a.textContent);
  check('sidebar says downloads are used', /downloads the file/i.test(sidebar));

  await page.keyboard.press('?');
  await sleep(300);
  const rep = await page.$eval('[data-testid="env-report"]', (e) => e.textContent.replace(/\s+/g, ' '));
  check('help dialog reports the environment', /Secure context.*no/.test(rep) && /Microphone: unavailable/.test(rep), rep.slice(0, 200));
  await shot(page, 't6-lan-help');
  const errs = page.logs.filter((l) => /error/i.test(l) && !/vite/.test(l));
  check('no console errors', errs.length === 0, errs.join(' | ').slice(0, 400));
  check('no external requests', page.external.length === 0, page.external.join(','));
} catch (e) {
  console.log('TEST CRASH', e.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
}
console.log(failCount() ? `${failCount()} FAILED` : 'DONE');
process.exit(failCount() || process.exitCode ? 1 : 0);
