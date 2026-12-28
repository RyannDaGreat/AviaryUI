import { launch, openPage, shot, sleep } from './lib.mjs';

const browser = await launch();
try {
  const page = await openPage(browser);
  await shot(page, 'smoke-start');
  console.log('logs after load:', page.logs);
  // open first demo
  await page.evaluate(() => { document.querySelector('.dcard').click(); });
  await sleep(2500);
  await shot(page, 'smoke-demo1');
  console.log('logs:', page.logs);
} finally {
  await browser.close();
}
