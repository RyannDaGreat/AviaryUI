// Visual passes: light theme, narrow/mobile layout, menus, waveform zoom, speaker view.
import { launch, newPage, shot, sleep, check, failCount, waitFor } from './lib.mjs';

const browser = await launch();
try {
  const page = await newPage(browser);
  await page.click('[data-testid="demo-card"][data-demo="two-voices"]');
  await waitFor(page, () => document.querySelectorAll('.w').length > 50, 20000);
  await page.click('.w[data-i="30"]');
  await page.keyboard.press('Space');
  await sleep(1500);
  await page.keyboard.press('Space');
  // zoom the waveform
  await page.hover('canvas[data-testid="waveform"]');
  await page.keyboard.down('Control');
  for (let i = 0; i < 4; i++) await page.mouse.wheel({ deltaY: -120 });
  await page.keyboard.up('Control');
  await sleep(400);
  await shot(page, 't7-zoomed-waveform');
  // theme toggle
  await page.click('button[aria-label="Toggle theme"]');
  await sleep(300);
  check('light theme applied', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light');
  await shot(page, 't7-light-workspace');
  await page.click('button[aria-label="Toggle theme"]');
  await page.setViewport({ width: 420, height: 860, deviceScaleFactor: 2 });
  await sleep(400);
  await shot(page, 't7-mobile-workspace');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('no horizontal overflow on mobile', overflow <= 1, `overflow ${overflow}px`);
  await page.click('[data-testid="demos-btn"]');
  await sleep(200);
  await shot(page, 't7-mobile-menu');
  await page.keyboard.press('Escape');
  await page.setViewport({ width: 1360, height: 900 });
  // start screen light
  await page.click('button.brand');
  await sleep(500);
  await page.click('button[aria-label="Toggle theme"]');
  await sleep(300);
  await shot(page, 't7-light-start');
  await page.setViewport({ width: 420, height: 860, deviceScaleFactor: 2 });
  await sleep(300);
  await shot(page, 't7-mobile-start');
} catch (e) {
  console.log('TEST CRASH', e.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
}
console.log(failCount() ? `${failCount()} FAILED` : 'DONE');
