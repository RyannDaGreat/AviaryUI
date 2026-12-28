import { launch, sleep, shot, watch, lanIp } from './lib.mjs';
const URL = process.argv[2] || 'http://localhost:49550/';
const browser = await launch();
const errors = [];
try {
  const page = await browser.newPage();
  watch(page, errors);
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await sleep(800);
  await shot(page, 'smoke-start');
  await page.click('[data-testid=play-d1]');
  await sleep(2500);
  await shot(page, 'smoke-play1');
  await page.keyboard.down('ArrowRight'); await sleep(1200);
  await page.keyboard.press('Space'); await sleep(300);
  await shot(page, 'smoke-play1b');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Escape'); await sleep(400);
  await shot(page, 'smoke-pause');
  await page.click('[data-testid=quit]'); await sleep(500);
  await page.click('[data-testid=edit-d2]'); await sleep(1500);
  await shot(page, 'smoke-editor');
} catch (e) { errors.push('script: ' + e.stack); }
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no errors');
