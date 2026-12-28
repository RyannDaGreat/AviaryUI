import { launch, open, sleep, projectFn } from './lib.mjs';
const browser = await launch();
try {
  const { page } = await open(browser);
  await page.evaluate(() => window.__app.loadDemo('bracket')); await sleep(1200);
  console.log(await page.evaluate(`(${projectFn.toString()})(0,0,0)`));
  console.log(await page.evaluate(() => { const c = window.__vp.camera; return [c.type, Array.from(c.matrixWorldInverse.elements).slice(0,4), Array.from(c.projectionMatrix.elements).slice(0,4)]; }));
} finally { await browser.close(); }
