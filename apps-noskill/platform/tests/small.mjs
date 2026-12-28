import { launch, sleep, shot, watch } from './lib.mjs';
const browser = await launch(); const errors = [];
try {
  const page = await browser.newPage(); watch(page, errors);
  await page.setViewport({ width: 1024, height: 620 });
  await page.goto('http://localhost:49550/', { waitUntil: 'networkidle0' }); await sleep(600);
  await shot(page, 'small-start');
  await page.click('[data-testid=edit-d3]'); await sleep(1200);
  await shot(page, 'small-editor');
  await page.click('[data-testid=ptab-enemy]'); await sleep(200);
  await page.click('[data-testid=menu-view]'); await sleep(300);
  await shot(page, 'small-menu');
} catch (e) { errors.push(e.stack); }
await browser.close(); console.log(errors.length ? errors.join('\n') : 'ok');
