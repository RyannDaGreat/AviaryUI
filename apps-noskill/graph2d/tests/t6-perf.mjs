import { launch, newPage, sleep, check, summary } from './lib.mjs';

const browser = await launch();
try {
  const { page, logs } = await newPage(browser, { width: 1400, height: 900 });
  await sleep(600);
  await page.keyboard.press('Escape');
  const DEMOS = ['Penguin', 'Projectile', 'Fourier', 'Calculus', 'Data', 'Curve', 'Lists'];
  for (const d of DEMOS) {
    await page.click('[data-menu-btn="demos"]'); await sleep(150);
    const items = await page.$$('.pop .item');
    const labels = await Promise.all(items.map((h) => h.evaluate((e) => e.textContent.trim())));
    await items[labels.findIndex((l) => l.startsWith(d))].click();
    await sleep(1500);
    await page.evaluate(() => { window.__pg.handles.drawLog = []; });
    // pan interaction: 40 moves
    await page.mouse.move(900, 500); await page.mouse.down();
    for (let i = 0; i < 40; i++) { await page.mouse.move(900 + i * 5, 500 + i * 2); await sleep(8); }
    await sleep(120); await page.mouse.up();
    await sleep(800);
    // wheel zoom burst
    for (let i = 0; i < 10; i++) { await page.mouse.wheel({ deltaY: -120 }); await sleep(16); }
    await sleep(900);
    // slider animation burst (play all for 1.2 s)
    await page.mouse.click(1100, 850); await sleep(100);
    await page.keyboard.press('Space'); await sleep(1200); await page.keyboard.press('Space');
    const log = await page.evaluate(() => window.__pg.handles.drawLog);
    const q0 = log.filter((l) => l[0] === 0).map((l) => l[1]);
    const q1 = log.filter((l) => l[0] === 1).map((l) => l[1]);
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const max = (a) => (a.length ? Math.max(...a) : 0);
    console.log(`  ${d.padEnd(10)} interactive: n=${q0.length} avg ${avg(q0).toFixed(1)}ms max ${max(q0).toFixed(0)}ms | full: n=${q1.length} avg ${avg(q1).toFixed(1)}ms max ${max(q1).toFixed(0)}ms`);
    check(`${d}: interactive frames under 80ms on average`, avg(q0) < 80, String(avg(q0)));
    check(`${d}: full-quality redraws under 600ms worst case`, max(q1) < 600, String(max(q1)));
  }
  check('no page errors', logs.errors.length === 0, logs.errors.join('\n'));
} finally {
  await browser.close();
}
process.exit(summary() ? 1 : 0);
