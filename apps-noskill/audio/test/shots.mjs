import { launch, openPage, shot, sleep, clickText, menu } from './lib.mjs';
const browser = await launch();
try {
  const page = await openPage(browser, undefined, { beforeLoad: () => { delete window.showSaveFilePicker; } });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  await clickText(page, '.card', 'Podcast Intro');
  await page.waitForFunction(() => window.__pa.app.screen === 'editor' && !window.__pa.app.busy);
  await sleep(1000);
  await ev(() => { window.__pa.S.setSel(0, 0); window.__pa.S.zoomFit(); });
  await shot(page, '95-podcast-clean');
  await menu(page, 'File', 'Export audio…');
  await sleep(300);
  await shot(page, '96-export');
  await page.select('#ef', 'ogg');
  await shot(page, '97-export-ogg');
  await page.keyboard.press('Escape');
  await clickText(page, '.menubar .top', 'Demos');
  await sleep(200);
  await shot(page, '98-demos-menu');
  await page.keyboard.press('Escape');
  await clickText(page, '.menubar .top', 'Effect');
  await sleep(200);
  await shot(page, '99-effect-menu');
  console.log(page.logs);
} finally { await browser.close(); }
