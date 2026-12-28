import path from 'node:path';
import { launch, openPage, shot, sleep } from './lib.mjs';

const media = path.resolve('_tests/media');
const browser = await launch();
try {
  const page = await openPage(browser);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  await S(() => document.querySelector('.primary.big').click());
  await sleep(400);
  const [chooser] = await Promise.all([page.waitForFileChooser(), S(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Import media')).click(); })]);
  await chooser.accept([`${media}/redblue.png`, `${media}/redblue.mp4`]);
  await sleep(2500);
  const px = (xf, yf) => S((xf, yf) => {
    const c = document.querySelector('canvas.cv');
    const g = document.createElement('canvas'); g.width = c.width; g.height = c.height;
    const x = g.getContext('2d'); x.drawImage(c, 0, 0);
    const d = x.getImageData(Math.floor(c.width * xf), Math.floor(c.height * yf), 1, 1).data;
    return [d[0], d[1], d[2]];
  }, xf, yf);
  // image: red on top half of file, blue bottom half; fit contain in 16:9 -> image is 400x200 (2:1) -> letterboxed vertically
  await S(() => document.querySelectorAll('.item button[aria-label="Add to timeline"]')[0].click());
  await sleep(500);
  await S(() => window.__player.seek(0.5));
  await sleep(800);
  console.log('image top (expect red):', await px(0.5, 0.3), 'bottom (expect blue):', await px(0.5, 0.7));
  await S(() => { window.__S.selection = []; });
  await S(() => document.querySelectorAll('.item button[aria-label="Add to timeline"]')[1].click());
  await sleep(500);
  const v = await S(() => { const c = window.__S.project.clips.find((c) => c.type === 'video'); window.__player.seek(c.start + 0.5); return c.start; });
  await sleep(1200);
  console.log('video top (expect red):', await px(0.5, 0.3), 'bottom (expect blue):', await px(0.5, 0.7));
  await shot(page, 'orient');
} finally { await browser.close(); }
