import { launch, openPage, shot, sleep, clickText } from './lib.mjs';

const browser = await launch();
try {
  const page = await openPage(browser);
  await shot(page, '01-start');
  await clickText(page, '.card', 'Podcast Intro');
  await page.waitForSelector('.canvas-wrap canvas', { timeout: 20000 });
  await sleep(2500);
  await shot(page, '02-podcast');
  console.log('logs', page.logs);
} finally {
  await browser.close();
}
