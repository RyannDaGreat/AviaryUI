import { launch, newPage, sleep, shot, check, summary } from './lib.mjs';

const DEMOS = ['Penguin portrait', 'Projectile motion', 'Fourier square wave', 'Calculus tangent explorer', 'Data regression', 'Curve garden', 'Lists, piecewise & shading'];
const browser = await launch();
try {
  const { page, logs } = await newPage(browser);
  await sleep(800);
  await page.keyboard.press('Escape'); // close start screen
  await sleep(300);
  for (let i = 0; i < DEMOS.length; i++) {
    await page.click('[data-menu-btn="demos"]');
    await sleep(200);
    const items = await page.$$('.pop .item');
    const labels = await Promise.all(items.map((h) => h.evaluate((e) => e.textContent.trim())));
    const idx = labels.findIndex((l) => l.startsWith(DEMOS[i].slice(0, 10)));
    check(`menu has demo "${DEMOS[i]}"`, idx >= 0, labels.join('|'));
    await items[idx].click();
    await sleep(1800);
    const st = await page.evaluate(() => ({
      q: window.__pg.handles.lastQuality, n: window.__pg.doc.items.length,
      errs: Object.entries(window.__pg.live.info).filter(([, v]) => v.error).map(([k, v]) => v.error),
      plotErrors: window.__pg.live.plotErrors,
    }));
    check(`${DEMOS[i]}: settled at full quality`, st.q === 1, JSON.stringify(st));
    check(`${DEMOS[i]}: no item errors`, st.errs.length === 0 && Object.keys(st.plotErrors).length === 0, JSON.stringify(st));
    await shot(page, `d${i + 1}-${DEMOS[i].replace(/\W+/g, '-').toLowerCase()}`);
  }
  check('no page errors', logs.errors.length === 0, logs.errors.join('\n'));
  console.log(logs.warns.slice(0, 5));
} finally {
  await browser.close();
}
process.exit(summary() ? 1 : 0);
