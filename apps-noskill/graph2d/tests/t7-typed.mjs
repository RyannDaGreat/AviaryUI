import { launch, newPage, sleep, shot, check, summary } from './lib.mjs';

const LINES = [
  'y=x^2-2',
  'x^2+y^2<=16',
  'r=2+2cos(theta)',
  '(cos(t)*3,sin(2t)*3)',
  'y=[1,2,3]sin(x)/2',
  'y=tan(x)',
  'x^3+y^3=6xy',
  'y>1/x {x>0}',
  'k=1.5',
  'y=k|x|-4',
  'd/dx sin(x)',
];
const browser = await launch();
try {
  const { page, logs } = await newPage(browser, { width: 1400, height: 860 });
  await sleep(600);
  await page.keyboard.press('Escape');
  await page.click('[data-menu-btn="file"]'); await sleep(150);
  await (await page.$$('.pop .item'))[0].click(); await sleep(300);
  await page.click('.row input.raw');
  for (let i = 0; i < LINES.length; i++) {
    await page.keyboard.type(LINES[i], { delay: 4 });
    if (i < LINES.length - 1) await page.keyboard.press('Enter');
  }
  await sleep(1500);
  await page.keyboard.press('Escape');
  const info = await page.evaluate(() => window.__pg.doc.items.map((i) => [i.text, window.__pg.live.info[i.id].kind, window.__pg.live.info[i.id].error]));
  for (const [t, k, e] of info) console.log(`   ${t.padEnd(26)} ${k.padEnd(9)} ${e || ''}`);
  check('every typed line is understood', info.every(([, k, e]) => !e && k !== 'error'), JSON.stringify(info.filter((x) => x[2])));
  check('kinds are as expected', info.map((x) => x[1]).join() === 'curve,region,polar,param,curve,curve,implicit,region,slider,curve,curve', info.map((x) => x[1]).join());
  const pe = await page.evaluate(() => window.__pg.live.plotErrors);
  check('no plot errors', Object.keys(pe).length === 0, JSON.stringify(pe));
  await shot(page, 't7-01-typed-gallery');
  console.log(logs.errors);
  check('no page errors', logs.errors.length === 0);
} finally { await browser.close(); }
process.exit(summary() ? 1 : 0);
