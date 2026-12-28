import { launch, openPage, shot, sleep, tid } from './lib.mjs';
const b = await launch({ defaultViewport: { width: 1100, height: 700 } });
try {
  const { page, errors } = await openPage(b);
  await sleep(1500);
  await shot(page, 'small-start');
  await page.click(tid('start-demo-icons')); await sleep(1500);
  await page.keyboard.press('a'); await sleep(100);
  await shot(page, 'small-icons');
  console.log(errors);
} finally { await b.close(); }
