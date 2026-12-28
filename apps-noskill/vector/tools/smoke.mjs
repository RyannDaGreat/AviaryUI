import { launch, openPage, shot, sleep, tid } from './lib.mjs';
const b = await launch();
try {
  const { page, errors } = await openPage(b);
  await sleep(1500);
  await shot(page, 'start');
  await page.click(tid('start-demo-scene'));
  await sleep(1500);
  await shot(page, 'scene');
  console.log('errors', errors);
} finally { await b.close(); }
