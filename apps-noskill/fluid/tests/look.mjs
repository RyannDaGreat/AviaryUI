import { launch, openPage, advance, shot, sleep, OUT } from './util.mjs';
const mobile = process.argv[2] === 'mobile';
const scene = process.argv[3] || 'galaxy';
const browser = await launch();
try {
  const w = mobile ? 390 : 1280, h = mobile ? 800 : 720;
  const { page, errors } = await openPage(browser, undefined, { w, h });
  if (mobile) { await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await sleep(1500); await page.waitForFunction(() => window.__pf && window.__pf.sim); }
  await page.evaluate((scene) => { const p = window.__pf; p.app.ui.start = false; p.stopLoop(); p.app.params.res.sim = 160; p.app.params.res.dye = 768; p.sim.resize(true); p.loadScene(scene, { silent: true }); }, scene);
  await advance(page, 200);
  await sleep(200);
  await shot(page, `look-${mobile ? 'mobile' : 'desktop'}-${scene}`);
  console.log('errors', errors);
} finally { await browser.close(); }
