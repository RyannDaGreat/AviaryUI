// Load every demo, advance the sim, screenshot (no UI chrome clutter: start screen dismissed).
import { launch, openPage, advance, shot, sleep } from './util.mjs';

const only = process.argv[2];
const steps = Number(process.argv[3] || 120);
const browser = await launch();
try {
  const { page, errors } = await openPage(browser);
  await page.evaluate(() => { window.__pf.app.ui.start = false; });
  const info = await page.evaluate(() => ({ r: window.__pf.app.renderer, res: window.__pf.app.params.res, w: innerWidth }));
  console.log('renderer', info);
  if (process.env.RES) {
    const [a, b] = process.env.RES.split(',').map(Number);
    await page.evaluate((a, b) => { const p = window.__pf; p.stopLoop(); p.app.params.res.sim = a; p.app.params.res.dye = b; p.sim.resize(true); }, a, b);
  }
  const ids = ['lava', 'ink', 'galaxy', 'campfire', 'logo', 'mix', 'vortex', 'tunnel', 'blank'];
  for (const id of ids) {
    if (only && only !== 'all' && only !== id) continue;
    const t0 = Date.now();
    await page.evaluate((id) => { window.__pf.stopLoop(); window.__pf.loadScene(id, { silent: true }); }, id);
    await advance(page, steps);
    await page.evaluate(() => { window.__pf.app.ui.hidden = true; });
    await sleep(100);
    await shot(page, 'scene-' + id);
    await page.evaluate(() => { window.__pf.app.ui.hidden = false; });
    console.log(id, 'ok', Date.now() - t0, 'ms');
  }
  console.log('errors:', errors.slice(0, 10));
} finally {
  await browser.close();
}
