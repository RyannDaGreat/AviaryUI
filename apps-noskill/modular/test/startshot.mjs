import { launch, newPage, sleep, SHOTS } from './helpers.mjs';
const browser = await launch();
try {
  const page = await newPage(browser);
  await page.goto('http://localhost:49540/apps/penguin/', { waitUntil: 'networkidle0' });
  await sleep(500);
  await page.screenshot({ path: SHOTS + '/start-final.png' });
  console.log('errors', page.errors);
} finally { await browser.close(); }
