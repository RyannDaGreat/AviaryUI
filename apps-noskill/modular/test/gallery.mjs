// Put every module type on the rack and take screenshots (visual QA of each panel).
import { launch, newPage, sleep, URL, SHOTS } from './helpers.mjs';
const browser = await launch();
try {
  const page = await newPage(browser);
  await page.setViewport({ width: 1600, height: 1000 });
  await page.goto(process.env.APP_URL || URL, { waitUntil: 'networkidle0' });
  await page.click('button.sbtn2.ghost');
  await page.evaluate(async () => {
    const { store, S } = window.__penguin;
    const types = ['vco', 'wt', 'noise', 'drum', 'pluck', 'lfo', 'adsr', 'rand', 'vcf', 'vca', 'dist', 'mixer', 'attn', 'sh', 'quant', 'clock', 'clkdiv', 'seq', 'euclid', 'delay', 'reverb', 'chorus', 'scope', 'spectrum', 'keys', 'out', 'note'];
    S.modules = [];
    types.forEach((t, i) => store.addModule(t, 0, 0));
    const layout = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3]];
    S.modules.forEach((m, i) => { m.col = layout[i][0]; m.row = layout[i][1]; });
  });
  await sleep(400);
  await page.evaluate(() => { const { store } = window.__penguin; store.arrange(); });
  await sleep(300);
  const info = await page.evaluate(() => { const { store, S } = window.__penguin; store.fitView(20, 1.5); return { z: S.view.z, n: S.modules.length }; });
  console.log(info);
  await sleep(500);
  await page.screenshot({ path: SHOTS + '/gallery-all.png' });
  // close-ups of 4 quadrants at zoom 1
  const rects = await page.evaluate(() => [...document.querySelectorAll('.module')].map((e) => ({ id: e.id, type: e.dataset.type, w: e.offsetWidth, h: e.offsetHeight })));
  console.log(rects.map((r) => `${r.type}:${r.w}x${r.h}`).join(' '));
  for (const t of ['wt', 'keys', 'quant', 'lfo']) {
    await page.evaluate((t) => { const { S } = window.__penguin; const m = S.modules.find((x) => x.type === t); S.view.z = 1.5; S.view.x = 40 - m.x * 1.5; S.view.y = 70 - m.y * 1.5; }, t);
    await sleep(300);
    await page.screenshot({ path: SHOTS + `/gallery-${t}.png`, clip: { x: 0, y: 46, width: 700, height: 520 } });
  }
  console.log('errors', page.errors);
} finally { await browser.close(); }
