import { launch, newPage, sleep, shot, check, summary, BASE } from './lib.mjs';

const browser = await launch();
try {
  const page0 = await browser.newPage();
  const urls = [];
  page0.on('request', (r) => urls.push(r.url()));
  await page0.setViewport({ width: 1360, height: 820 });
  await page0.goto(BASE, { waitUntil: 'load' });
  await sleep(1500);
  await page0.close();
  const origin = new URL(BASE).origin;
  const foreign = urls.filter((u) => !u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:'));
  check('every request stays on this origin (no CDN, no web fonts)', foreign.length === 0, foreign.join(', '));
  check('assets load with relative URLs from the sub-folder', urls.some((u) => u.includes('/apps/graph/assets/')), urls.join('\n'));

  const { page, logs } = await newPage(browser);
  await sleep(1200);
  await shot(page, '00-start');
  check('start screen visible', !!(await page.$('.dlg')));
  const cards = await page.$$('.card');
  check('7 demo cards', cards.length === 7, String(cards.length));
  await cards[0].click();
  await sleep(1500);
  await shot(page, '01-penguin');
  console.log(JSON.stringify(logs));
  check('no page errors', logs.errors.length === 0, logs.errors.join('\n'));
} finally {
  await browser.close();
}
process.exit(summary() ? 1 : 0);
