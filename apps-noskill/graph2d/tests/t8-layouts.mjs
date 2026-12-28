import { launch, newPage, sleep, shot, check, summary } from './lib.mjs';

const browser = await launch();
try {
  // HiDPI + tablet width
  const { page, logs } = await newPage(browser, { width: 820, height: 1000 });
  await page.setViewport({ width: 820, height: 1000, deviceScaleFactor: 2 });
  await sleep(700);
  await page.keyboard.press('Escape');
  await page.click('[data-menu-btn="demos"]'); await sleep(150);
  await (await page.$$('.pop .item'))[3].click(); await sleep(1600);
  const dims = await page.evaluate(() => {
    const c = document.querySelector('canvas.layer');
    return { cw: c.width, cssw: c.getBoundingClientRect().width, dpr: window.devicePixelRatio };
  });
  check('canvas backing store follows devicePixelRatio', Math.abs(dims.cw - dims.cssw * dims.dpr) <= 2, JSON.stringify(dims));
  await shot(page, 't8-01-tablet-dpr2');
  const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check('no horizontal overflow at 820px', ov.sw <= ov.cw + 1, JSON.stringify(ov));
  check('no page errors', logs.errors.length === 0, logs.errors.join('\n'));
  await page.close();

  // very small phone, dark
  const p2 = await newPage(browser, { width: 360, height: 640, dark: true });
  await sleep(800);
  await shot(p2.page, 't8-02-phone-start');
  await p2.page.keyboard.press('Escape'); await sleep(200);
  await p2.page.click('[data-menu-btn="demos"]'); await sleep(150);
  await (await p2.page.$$('.pop .item'))[1].click(); await sleep(1500);
  await shot(p2.page, 't8-03-phone-projectile');
  const ov2 = await p2.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check('no horizontal overflow at 360px', ov2.sw <= ov2.cw + 1, JSON.stringify(ov2));
  check('no page errors (phone)', p2.logs.errors.length === 0, p2.logs.errors.join('\n'));
} finally {
  await browser.close();
}
process.exit(summary() ? 1 : 0);
