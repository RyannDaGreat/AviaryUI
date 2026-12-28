import { launch, sleep, shot, watch } from './lib.mjs';
const URL = 'http://localhost:49553/a/b/penguin/';
const browser = await launch(); const errors = []; let fails = 0;
const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : '')); if (!ok) fails++; };
try {
  const page = await browser.newPage(); watch(page, errors);
  const reqs = []; page.on('request', (r) => reqs.push(r.url()));
  await page.goto(URL, { waitUntil: 'networkidle0' }); await sleep(500);
  check('start screen renders from subfolder', !!(await page.$('[data-testid=start-screen]')));
  const href = await page.$eval('[data-testid=suite-link]', (a) => a.href);
  check('Penguin Suite link resolves to ../../', href === 'http://localhost:49553/a/', href);
  check('no external requests', reqs.every((u) => u.startsWith('http://localhost:49553/') || u.startsWith('data:')), reqs.filter((u) => !u.startsWith('http://localhost:49553/')).join(','));
  await page.click('[data-testid=play-d2]'); await sleep(1500);
  check('game runs in built bundle', await page.evaluate(() => window.__pp && window.__pp.game.tick > 30));
  await shot(page, 'sub-play');
  await page.keyboard.press('Escape'); await sleep(300); await page.click('[data-testid=quit]'); await sleep(400);
  await page.click('[data-testid=edit-d1]'); await sleep(1000);
  check('editor opens in built bundle', !!(await page.$('[data-testid=editor-screen]')));
  const href2 = await page.$eval('[data-testid=suite-link]', (a) => a.href);
  check('editor Suite link', href2 === 'http://localhost:49553/a/', href2);
} catch (e) { errors.push(e.stack); }
await browser.close();
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors'); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
