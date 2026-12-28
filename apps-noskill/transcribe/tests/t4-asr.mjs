// Recognition: open a video file, live partial results + progress, language detection/selection, translate, cancel, undo.
import path from 'node:path';
import { launch, newPage, shot, sleep, check, failCount, waitFor, here } from './lib.mjs';

const SETTINGS = `localStorage.setItem('penguin-transcribe:settings:v1', JSON.stringify({model:'tiny', autoRun:true})); delete window.showOpenFilePicker;`;
const browser = await launch();
try {
  const page = await newPage(browser, { init: SETTINGS });
  const [chooser] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), page.click('[data-testid="start-open"]')]);
  await chooser.accept([path.join(here, 'tmp', 'video.mp4')]);
  // observe the run
  const seen = { loading: false, stream: 0, counts: [], banner: new Set(), progress: [] };
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const st = await page.evaluate(() => {
      const b = document.querySelector('[data-testid="job-banner"]');
      return {
        banner: b ? b.textContent.replace(/\s+/g, ' ').trim().slice(0, 100) : null,
        words: document.querySelectorAll('.w').length,
        stream: document.querySelector('.stream')?.textContent || '',
        bar: b?.querySelector('.bar i')?.style.width || '',
      };
    });
    if (st.banner) {
      seen.banner.add(st.banner.split('—')[0].split('…')[0].trim());
      if (/Loading/.test(st.banner)) seen.loading = true;
    }
    if (st.stream.length > 10) seen.stream++;
    if (st.bar) seen.progress.push(st.bar);
    if (seen.counts[seen.counts.length - 1] !== st.words) seen.counts.push(st.words);
    if (!st.banner && st.words > 5 && seen.counts.length > 2) break;
    await sleep(250);
  }
  console.log('banner phases:', [...seen.banner].join(' | '));
  console.log('word count progression:', seen.counts.join(' → '));
  check('model-loading phase shown', seen.loading);
  check('live partial words appear progressively', seen.counts.filter((c) => c > 0).length >= 2, seen.counts.join(','));
  check('live token stream text shown while decoding', seen.stream > 0, `${seen.stream} samples`);
  check('progress bar moved', new Set(seen.progress).size > 2, [...new Set(seen.progress)].slice(0, 6).join(' '));
  await sleep(600);
  const fin = await page.evaluate(() => ({
    words: document.querySelectorAll('.w').length,
    lang: document.querySelector('[data-testid="detected"]')?.textContent.trim(),
    video: (() => { const v = document.querySelector('video'); return { w: v.videoWidth, shown: getComputedStyle(v).display }; })(),
    title: document.querySelector('[data-testid="title-input"]').value,
    text: document.querySelector('[data-testid="transcript"]').textContent.slice(0, 160),
  }));
  console.log(JSON.stringify(fin));
  check('video file transcribed', fin.words > 25 && /English/.test(fin.lang), `${fin.words} words, ${fin.lang}`);
  check('video element shown for video files', fin.video.w > 0 && fin.video.shown !== 'none', JSON.stringify(fin.video));
  check('title from file name', fin.title === 'video');
  const engine = await page.$eval('[data-testid="engine-status"]', (e) => e.textContent.trim());
  check('engine status mentions engine in use', /WASM|WebGPU/.test(engine), engine);
  await shot(page, 't4-video-transcribed');

  // word timestamps sane & monotone
  const times = await page.$$eval('.w', (els) => els.map((e) => e.title.split(' – ').map(parseFloat)));
  check('word timestamps monotone and within duration', times.every((t, i) => t[1] >= t[0] && (i === 0 || t[0] >= times[i - 1][0] - 0.01)) && times[times.length - 1][1] < 62, `${times[0]} … ${times[times.length - 1]}`);

  // --- language selection + rerun
  await page.select('[data-testid="lang-select"]', 'es');
  await page.click('[data-testid="rerun-btn"]');
  await waitFor(page, () => !document.querySelector('[data-testid="job-banner"]') && !document.querySelector('.toast.error'), 90000).catch(() => {});
  await sleep(1500);
  const lang2 = await page.$eval('[data-testid="detected"]', (e) => e.textContent.trim()).catch(() => '');
  check('forcing a language is applied', /Spanish/.test(lang2), lang2);
  // --- undo returns to previous transcript
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await sleep(300);
  const back = await page.$eval('[data-testid="transcript"]', (e) => e.textContent);
  check('Ctrl+Z restores the previous transcript after a re-run', /Today|penguin|Emperor/.test(back), back.slice(0, 80));

  // --- cancel mid-run keeps old transcript
  await page.select('[data-testid="lang-select"]', 'auto');
  await page.click('[data-testid="rerun-btn"]');
  await waitFor(page, () => /Transcribing/.test(document.querySelector('[data-testid="job-banner"]')?.textContent || ''), 60000);
  await page.click('[data-testid="cancel-job"]');
  await waitFor(page, () => !document.querySelector('[data-testid="job-banner"]'), 60000);
  await sleep(500);
  const after = await page.$eval('[data-testid="transcript"]', (e) => e.textContent);
  check('cancel keeps previous transcript', /Today|penguin|Emperor/.test(after));
  const toastTxt = await page.$$eval('.toast', (e) => e.map((x) => x.textContent).join(' | '));
  check('cancel is announced', /cancel/i.test(toastTxt), toastTxt.slice(0, 120));

  // --- unsupported file gives a readable error
  const [chooser2] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), page.click('[data-testid="open-btn"]')]);
  await chooser2.accept([path.join(here, 'tmp', 'bad.penguin')]);
  await sleep(600);
  await page.evaluate(() => {});
  const [chooser3] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), page.click('[data-testid="open-btn"]')]);
  const junk = path.join(here, 'tmp', 'junk.mp3');
  (await import('node:fs')).writeFileSync(junk, Buffer.from('this is not audio'.repeat(50)));
  await chooser3.accept([junk]);
  await waitFor(page, () => [...document.querySelectorAll('.toast.error')].some((e) => /decode/i.test(e.textContent)), 8000);
  check('undecodable media gives a clear error', true);
  await shot(page, 't4-decode-error');

  const errs = page.logs.filter((l) => /error/i.test(l) && !/vite/.test(l) && !/decode|EncodingError/i.test(l));
  check('no unexpected console errors', errs.length === 0, errs.join(' | ').slice(0, 400));
  check('no external requests', page.external.length === 0, page.external.join(','));
} catch (e) {
  console.log('TEST CRASH', e.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
}
console.log(failCount() ? `${failCount()} FAILED` : 'DONE');
process.exit(failCount() || process.exitCode ? 1 : 0);
