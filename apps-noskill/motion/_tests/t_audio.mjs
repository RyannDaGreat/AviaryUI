import { launch, openPage, shot, sleep } from './lib.mjs';

const browser = await launch();
try {
  const page = await openPage(browser);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  await S(() => document.querySelectorAll('.dcard')[0].click());
  await sleep(2500);
  // start slightly before the drop
  await S(() => window.__player.seek(3.0));
  await page.keyboard.press('Space');
  const samples = [];
  for (let i = 0; i < 8; i++) {
    await sleep(350);
    samples.push(await S(() => ({ t: +window.__S.time.toFixed(2), meter: +window.__S.meter.toFixed(3), state: window.__player.audio.ctx && window.__player.audio.ctx.state, nodes: window.__player.audio.nodes.length, fps: window.__player.fpsMeasure.fps })));
  }
  console.log(samples);
  await page.keyboard.press('Space');
  // audition in bin
  await S(() => { window.__S.leftTab = 'audio'; });
  await sleep(300);
  await S(() => document.querySelectorAll('.item button.icon')[0].click());
  await sleep(1200);
  const aud = await S(() => !!window.__player.audio.auditionNode);
  console.log('audition node active:', aud);
  console.log(page.logs);
} finally { await browser.close(); }
