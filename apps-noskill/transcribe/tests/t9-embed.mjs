// Sessions for opened files: embedded audio round trip, and the "audio not attached" path with Attach audio.
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, shot, sleep, check, failCount, waitFor, here } from './lib.mjs';

const MOCK = `
  localStorage.setItem('penguin-transcribe:settings:v1', JSON.stringify({model:'tiny'}));
  window.__saved = [];
  window.showSaveFilePicker = async (opts) => { const chunks = []; return { name: opts.suggestedName, createWritable: async () => ({ write: async (b) => chunks.push(b), close: async () => { const blob = new Blob(chunks); window.__saved.push({ name: opts.suggestedName, text: await blob.text() }); } }) }; };
  delete window.showOpenFilePicker;
`;
const wav = path.join(here, 'tmp', 'mic.wav');
const browser = await launch();
try {
  const page = await newPage(browser, { init: MOCK });
  const [ch] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), page.keyboard.down('Control').then(() => page.keyboard.press('o'))]);
  await page.keyboard.up('Control');
  await ch.accept([wav]);
  await waitFor(page, () => document.querySelector('[data-testid="job-banner"]'), 15000);
  await waitFor(page, () => !document.querySelector('[data-testid="job-banner"]') && document.querySelectorAll('.w').length > 50, 120000);
  await sleep(500);
  check('dropped file transcribed (auto-run)', true);
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
  await sleep(1500);
  const saved = await page.evaluate(() => window.__saved);
  const sj = JSON.parse(saved[0].text);
  check('session embeds the audio', !!sj.audio && sj.audio.base64.length > 100000 && /wav/.test(sj.audio.mime), `${(sj.audio?.base64.length / 1e6).toFixed(2)} MB base64, ${sj.audio?.mime}`);
  fs.writeFileSync(path.join(here, 'tmp', 'file-session.penguin'), saved[0].text);

  await page.reload({ waitUntil: 'load' });
  await sleep(400);
  const [ch2] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), page.click('[data-testid="load-btn"]')]);
  await ch2.accept([path.join(here, 'tmp', 'file-session.penguin')]);
  await waitFor(page, () => document.querySelectorAll('.w').length > 50 && document.querySelector('canvas[data-testid="waveform"]'), 20000);
  await sleep(800);
  await page.click('.w[data-i="60"]');
  await sleep(300);
  const ct = await page.$eval('video', (v) => v.currentTime);
  check('embedded audio plays/seeks after loading', ct > 10, `t=${ct.toFixed(2)}`);
  const rr = await page.$eval('[data-testid="rerun-btn"]', (b) => b.disabled);
  check('re-run is available (audio decoded from session)', rr === false);

  // Save WITHOUT audio, then load: transcript works, attach audio works
  await page.click('[data-testid="embed-chk"]');
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
  await sleep(1200);
  const saved2 = await page.evaluate(() => window.__saved);
  const s2 = JSON.parse(saved2[saved2.length - 1].text);
  check('embed unchecked -> no audio in file', !s2.audio && saved2[saved2.length - 1].text.length < 50000, `${saved2[saved2.length - 1].text.length} bytes`);
  fs.writeFileSync(path.join(here, 'tmp', 'noaudio.penguin'), saved2[saved2.length - 1].text);
  await page.reload({ waitUntil: 'load' });
  await sleep(400);
  const [ch3] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), page.click('[data-testid="load-btn"]')]);
  await ch3.accept([path.join(here, 'tmp', 'noaudio.penguin')]);
  await waitFor(page, () => document.querySelectorAll('.w').length > 50, 20000);
  await sleep(600);
  const noticeTxt = await page.$eval('[data-testid="doc-notice"]', (e) => e.textContent).catch(() => '');
  check('no-audio session explains itself', /no audio attached/i.test(noticeTxt), noticeTxt.slice(0, 80));
  check('attach-audio affordance shown', !!(await page.$('[data-testid="attach-audio"]')));
  await shot(page, 't9-no-audio');
  const rr2 = await page.$eval('[data-testid="rerun-btn"]', (b) => b.disabled);
  check('re-run disabled without audio', rr2 === true);
  // edit + export still work without audio
  await page.click('.w[data-i="3"]');
  await page.keyboard.press('Enter');
  await page.keyboard.type('edited');
  await page.keyboard.press('Enter');
  await sleep(200);
  check('editing works without audio', (await page.$eval('.w[data-i="3"]', (e) => e.textContent)) === 'edited');
  const [ch4] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), page.click('[data-testid="attach-audio"]')]);
  await ch4.accept([wav]);
  await waitFor(page, () => document.querySelector('canvas[data-testid="waveform"]'), 15000);
  await sleep(500);
  await page.click('.w[data-i="40"]');
  await sleep(300);
  check('attach audio enables playback', (await page.$eval('video', (v) => v.currentTime)) > 5);
  await shot(page, 't9-attached');
  const errs = page.logs.filter((l) => /error/i.test(l) && !/vite/.test(l));
  check('no console errors', errs.length === 0, errs.join(' | ').slice(0, 300));
} catch (e) {
  console.log('TEST CRASH', e.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
}
console.log(failCount() ? `${failCount()} FAILED` : 'DONE');
process.exit(failCount() || process.exitCode ? 1 : 0);
