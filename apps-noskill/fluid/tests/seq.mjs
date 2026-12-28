// node tests/seq.mjs <scene> <step-increments comma list>   (RES=sim,dye)
import { launch, openPage, advance, shot, sleep } from './util.mjs';
const id = process.argv[2];
const incs = (process.argv[3] || '60,120,240').split(',').map(Number);
const browser = await launch();
try {
  const { page, errors } = await openPage(browser);
  await page.evaluate(() => { window.__pf.app.ui.start = false; window.__pf.stopLoop(); });
  if (process.env.RES) {
    const [a, b] = process.env.RES.split(',').map(Number);
    await page.evaluate((a, b) => { const p = window.__pf; p.app.params.res.sim = a; p.app.params.res.dye = b; p.sim.resize(true); }, a, b);
  }
  await page.evaluate((id) => { window.__pf.loadScene(id, { silent: true }); }, id);
  let total = 0;
  for (const [i, n] of incs.entries()) {
    await advance(page, n);
    total += n;
    await page.evaluate(() => { window.__pf.app.ui.hidden = true; });
    await sleep(80);
    await shot(page, `seq-${id}-${i}`);
    console.log('shot', i, 'steps', total);
  }
  console.log('errors', errors.slice(0, 5));
} finally { await browser.close(); }
