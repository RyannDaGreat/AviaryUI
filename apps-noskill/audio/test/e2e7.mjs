// Spectrum analysis dialog, filter effect, split at labels, noise-gate / hum demo flow
import { launch, openPage, shot, sleep, clickText, menu } from './lib.mjs';
let fails = 0;
const ok = (c, msg) => { if (c) console.log('  ok  ', msg); else { fails++; console.log('  FAIL', msg); } };
const browser = await launch();
try {
  const page = await openPage(browser);
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const waitIdle = () => page.waitForFunction(() => !window.__pa.app.busy && !window.__pa.app.dialog, { timeout: 60000 });
  await clickText(page, '.card', 'Noisy Recording Rescue');
  await page.waitForFunction(() => window.__pa.app.screen === 'editor' && !window.__pa.app.busy);
  await sleep(800);
  // hum before: spectrum of the noise-only region (selected by the demo)
  await menu(page, 'Analyze', 'Plot spectrum…');
  await page.waitForSelector('canvas[aria-label="Average spectrum plot"]');
  await sleep(300);
  const peak1 = await page.$eval('.read', (e) => e.textContent);
  console.log('   ', peak1.trim());
  ok(/(5\d|6\d) Hz|1[12]\d Hz/.test(peak1), 'spectrum dialog finds the mains hum in the room tone');
  await shot(page, '120-spectrum');
  await page.keyboard.press('Escape');
  // apply hum filter to entire track
  await menu(page, 'Effect', 'Filter');
  await page.select('#p-mode', 'hum');
  await page.select('#scope', 'all');
  await clickText(page, '.modal button', 'Apply');
  await waitIdle();
  await ev(() => window.__pa.S.setSel(0, 1.7 * 44100));
  await menu(page, 'Analyze', 'Plot spectrum…');
  await page.waitForSelector('canvas[aria-label="Average spectrum plot"]');
  await sleep(300);
  const peak2 = await page.$eval('.read', (e) => e.textContent);
  console.log('   ', peak2.trim());
  ok(!/\b(5\d|6\d) Hz/.test(peak2) && !/\b1[12]\d Hz/.test(peak2), 'after the hum filter the strongest peak is no longer 60/120 Hz');
  await page.keyboard.press('Escape');
  // split at labels
  await ev(() => { window.__pa.app.selTracks = [window.__pa.app.project.tracks[1].id]; });
  const c0 = await ev(() => window.__pa.app.project.tracks[1].clips.length);
  await menu(page, 'Labels', 'Split clips at labels');
  const c1 = await ev(() => window.__pa.app.project.tracks[1].clips.length);
  ok(c1 > c0 + 3, `split at labels (${c0} -> ${c1} clips)`);
  ok(page.logs.length === 0, 'no console errors ' + JSON.stringify(page.logs));
} catch (e) { fails++; console.log('TEST ERROR', e.stack || e.message); } finally { await browser.close(); }
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
