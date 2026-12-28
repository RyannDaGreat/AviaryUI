import { launch, openPage, shot, sleep } from './lib.mjs';

const TIMES = {
  intro: [0.5, 2.5, 4.4, 6, 9, 11.5],
  montage: [1.5, 6, 11, 15, 19, 26],
  green: [1.5, 3.4, 5, 8, 11, 13.5],
  grade: [2, 6, 10, 14],
  easing: [1, 2.5, 5, 7.5, 10],
};
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TIMES);
const browser = await launch();
let fail = 0;
try {
  const page = await openPage(browser);
  for (const id of ids) {
    // open via the Demos menu like a user
    await page.evaluate(() => { const b = [...document.querySelectorAll('.mbtn')].find((x) => x.textContent.trim() === 'Demos'); if (b) b.click(); });
    await sleep(200);
    const names = { intro: 'Channel Intro', montage: 'Travel Montage', green: 'Green-Screen Party', grade: 'Colour Grade Lab', easing: 'Keyframes & Easing Lab' };
    const ok = await page.evaluate((nm) => { const it = [...document.querySelectorAll('.dd .mi')].find((x) => x.textContent.includes(nm)); if (it) { it.click(); return true; } return false; }, names[id]);
    if (!ok) { console.log('FAIL menu item', id); fail++; continue; }
    await sleep(1800);
    const info = await page.evaluate(() => ({ name: window.__S.project.name, clips: window.__S.project.clips.length, tracks: window.__S.project.tracks.length, start: window.__S.startScreen }));
    console.log(id, info);
    for (const t of TIMES[id]) {
      await page.evaluate((t) => window.__player.seek(t), t);
      await sleep(900);
      const stat = await page.evaluate(() => {
        const c = document.querySelector('canvas.cv');
        const g = document.createElement('canvas'); g.width = 64; g.height = 36;
        const x = g.getContext('2d'); x.drawImage(c, 0, 0, 64, 36);
        const d = x.getImageData(0, 0, 64, 36).data;
        let s = 0, mn = 255, mx = 0;
        for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; mn = Math.min(mn, l); mx = Math.max(mx, l); }
        return { mean: Math.round(s / (d.length / 4)), range: Math.round(mx - mn) };
      });
      const el = await page.$('.frame');
      const p = (await import('node:path')).default.join((await import('./lib.mjs')).OUT, `demo-${id}-${String(t).replace('.', '_')}.png`);
      await el.screenshot({ path: p });
      console.log('  t=', t, stat);
    }
    await shot(page, `demo-${id}-full`);
  }
  console.log('console problems:', page.logs);
  if (page.logs.length) fail++;
} finally {
  await browser.close();
}
process.exit(fail ? 1 : 0);
