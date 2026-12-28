import { launch, newPage, shot, sleep, check, failCount, waitFor } from './lib.mjs';

const model = process.argv[2] || 'tiny';
const browser = await launch();
try {
  const page = await newPage(browser, { init: `localStorage.setItem('penguin-transcribe:settings:v1', JSON.stringify({model:'${model}', embedAudio:true}))` });
  globalThis.__page = page;
  await page.click('[data-demo="penguin-lecture"][data-testid="demo-card"]');
  await page.waitForSelector('[data-testid="transcript"] .w', { timeout: 20000 });
  await page.click('[data-testid="rerun-btn"]');
  const t0 = Date.now();
  await waitFor(page, () => document.querySelector('[data-testid="job-banner"]'), 15000);
  await shot(page, 'rerun-1-loading');
  await waitFor(page, () => /Transcribing/.test(document.querySelector('[data-testid="job-banner"]')?.textContent || ''), 60000);
  console.log('model loaded after', (Date.now() - t0) / 1000, 's');
  await sleep(6000);
  await shot(page, 'rerun-2-running');
  await waitFor(page, () => !document.querySelector('[data-testid="job-banner"]'), 280000);
  console.log('done after', (Date.now() - t0) / 1000, 's');
  await shot(page, 'rerun-3-done');
  const txt = await page.$eval('[data-testid="transcript"]', (e) => e.textContent);
  console.log(txt.slice(0, 400));
  console.log(page.logs.filter((l) => !l.includes('[vite]')).join('\n').slice(0, 3000));
  console.log('external:', page.external);
} catch (e) {
  console.log('ERR', e.message);
  console.log(globalThis.__page?.logs.join('\n').slice(0, 4000));
} finally {
  await browser.close();
}
