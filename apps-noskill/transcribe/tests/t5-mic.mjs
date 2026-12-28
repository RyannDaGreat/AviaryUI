// Microphone: fake capture device fed with a demo wav; live captions while recording, then full transcription.
import path from 'node:path';
import { launch, newPage, shot, sleep, check, failCount, waitFor, here } from './lib.mjs';

const wav = path.join(here, 'tmp', 'mic.wav');
const browser = await launch(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`]);
try {
  const page = await newPage(browser, { init: `localStorage.setItem('penguin-transcribe:settings:v1', JSON.stringify({model:'tiny'}));` });
  const sup = await page.evaluate(() => ({ secure: window.isSecureContext, md: !!navigator.mediaDevices }));
  check('localhost is a secure context with mediaDevices', sup.secure && sup.md, JSON.stringify(sup));
  await page.keyboard.press('r');
  await waitFor(page, () => document.querySelector('[data-testid="rec-panel"]'), 8000);
  check('R starts recording and shows the panel', true);
  await sleep(2500);
  const t1 = await page.$eval('[data-testid="rec-panel"] .t', (e) => e.textContent);
  check('recording timer runs', /0:0[1-9]/.test(t1), t1);
  // wait for a live caption
  let cap = '';
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    cap = await page.$eval('[data-testid="live-caption"]', (e) => e.textContent.trim()).catch(() => '');
    if (cap.length > 12 && !/Listening|Loading/.test(cap)) break;
    await sleep(500);
  }
  console.log('live caption:', cap);
  check('live caption appears while recording', cap.length > 12 && !/Listening|Loading/.test(cap), cap.slice(0, 80));
  await shot(page, 't5-recording');
  await sleep(4000);
  await page.click('[data-testid="rec-stop"]');
  await waitFor(page, () => document.querySelector('[data-testid="title-input"]'), 15000);
  const title = await page.$eval('[data-testid="title-input"]', (e) => e.value);
  check('recording opens as a new document', /^Recording /.test(title), title);
  await waitFor(page, () => !document.querySelector('[data-testid="job-banner"]') && document.querySelectorAll('.w').length > 10, 120000);
  await sleep(500);
  const txt = await page.$eval('[data-testid="transcript"]', (e) => e.textContent);
  console.log(txt.slice(0, 200));
  check('recording transcribed', /Today|talk|toughest|animals|Emperor|penguin/i.test(txt), txt.slice(0, 100));
  await shot(page, 't5-recorded');
  // playback of the recording works
  const dur = await page.$eval('video', (v) => v.duration);
  check('recorded audio is playable', dur > 5, `duration ${dur}`);
  const errs = page.logs.filter((l) => /error/i.test(l) && !/vite/.test(l));
  check('no console errors', errs.length === 0, errs.join(' | ').slice(0, 300));
  check('no external requests', page.external.length === 0, page.external.join(','));
} catch (e) {
  console.log('TEST CRASH', e.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
}
console.log(failCount() ? `${failCount()} FAILED` : 'DONE');
process.exit(failCount() || process.exitCode ? 1 : 0);
