import { launch, newPage, shot, settle, sleep, BASE } from './lib.mjs';
const browser = await launch();
const logs = [];
try {
  const page = await newPage(browser, { logs });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(BASE + '#/s/cairnfell/p/fj-ptarmigan-45', { waitUntil: 'networkidle0' });
  await page.reload();
  await page.waitForSelector('#addtocart');
  await page.click('#addtocart');
  await sleep(300);
  await page.keyboard.press('c');
  await page.waitForSelector('.line');
  const chips = await page.$$('.sugg .chip');
  await chips[0].click();
  await sleep(300);
  console.log('before undo:', await page.$eval('.tot', (e) => e.innerText.replace(/\n/g, ' | ')));
  console.log('undo label:', await page.$eval('button[aria-label=Undo]', (b) => b.title));
  await page.select('select[aria-label="Destination country"]', 'AU');
  await sleep(200);
  console.log('active:', await page.evaluate(() => document.activeElement.tagName));
  await page.keyboard.down('Control');
  await page.keyboard.press('z');
  await page.keyboard.up('Control');
  await sleep(400);
  console.log('after undo:', await page.$eval('.tot', (e) => e.innerText.replace(/\n/g, ' | ')));
  console.log('toasts:', await page.evaluate(() => [...document.querySelectorAll('.toast .msg')].map((e) => e.innerText).join(' | ')));
} finally {
  await browser.close();
  console.log(logs.join('\n'));
}
