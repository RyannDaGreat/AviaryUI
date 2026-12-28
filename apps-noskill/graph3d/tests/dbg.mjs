import { launch, sleep } from './helpers.mjs';
const b = await launch();
const page = await b.newPage();
await page.goto('http://localhost:49610/#nostart');
await sleep(1500);
await page.evaluate(() => [...document.querySelectorAll('.menu-btn')].find((x) => x.textContent.trim() === 'File').click());
await sleep(100);
await page.evaluate(() => [...document.querySelectorAll('.menu-item')].find((x) => x.textContent.trim().startsWith('New graph')).click());
await sleep(500);
const el = (await page.$$('input.expr'))[0];
await el.click();
await page.keyboard.press('End');
for (const t of ['# hello', 'z = k*x']) {
  await page.keyboard.press('Enter');
  await sleep(150);
  await page.keyboard.type(t, { delay: 4 });
  await sleep(500);
}
const dump = () => page.evaluate(() => JSON.stringify([...document.querySelectorAll('[data-row]')].map((r) => [r.dataset.kind, r.querySelector('input.expr').value, r.querySelector('.errmsg')?.textContent])));
console.log(await dump());
await sleep(1500);
console.log(await dump());
await b.close();
