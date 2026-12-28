import { launch, newPage, shot, settle, sleep, BASE } from './lib.mjs';

const target = process.argv[2] || 'cairnfell/p/fj-aurora-2';
const browser = await launch();
const logs = [];
try {
  const page = await newPage(browser, { logs });
  await page.goto(BASE + '#/s/' + target, { waitUntil: 'networkidle0' });
  await settle(page);
  await shot(page, 'pdp-photo');
  await page.keyboard.press('3');
  await sleep(2500);
  await shot(page, 'pdp-3d');
  await page.evaluate(() => window.scrollTo(0, 900));
  await sleep(500);
  await shot(page, 'pdp-lower');
} finally {
  await browser.close();
  console.log(logs.join('\n') || 'no console issues');
}
