import { launch, open, sleep, shot } from './lib.mjs';
const browser = await launch();
try {
  const { page, logs } = await open(browser);
  const A = (fn, ...a) => page.evaluate(fn, ...a);
  for (const [demo, sk] of [['bracket', 'sk_slot'], ['enclosure', 'sk_base'], ['bishop', 'sk_prof'], ['gear', 'sk_gear'], ['flange', 'sk_prof']]) {
    await A((d) => window.__app.loadDemo(d), demo); await sleep(900);
    await A((id) => window.__app.enterSketch(id), sk); await sleep(1200);
    await shot(page, `sk-${demo}`);
    console.log(demo, await A(() => JSON.stringify(window.__app.solveInfo && { s: window.__app.solveInfo.status, dof: window.__app.solveInfo.dof })));
    await page.click('[data-testid="finish-sketch"]'); await sleep(500);
  }
  console.log(logs.join('\n'));
} finally { await browser.close(); }
