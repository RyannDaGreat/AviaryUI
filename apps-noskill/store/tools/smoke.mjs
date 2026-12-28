import { launch, newPage, shot, settle, sleep, BASE } from './lib.mjs';

const browser = await launch();
const logs = [];
try {
  const page = await newPage(browser, { logs });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await settle(page);
  await shot(page, '01-start');
  await page.goto(BASE + '#/s/cairnfell', { waitUntil: 'networkidle0' });
  await settle(page);
  await shot(page, '02-cairnfell');
  console.log('title:', await page.title());
} finally {
  await browser.close();
  console.log(logs.join('\n') || 'no console issues');
}
