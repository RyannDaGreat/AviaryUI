import { launch, newPage, check, failCount, sleep } from './lib.mjs';
const browser = await launch();
try {
  const page = await newPage(browser);
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click('a.suite')]);
  check('Penguin Suite link goes to ../../', new URL(page.url()).pathname === '/suite/', page.url());
} finally { await browser.close(); }
process.exit(failCount() ? 1 : 0);
