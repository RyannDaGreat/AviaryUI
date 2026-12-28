import path from 'node:path';
import { launch, openPage, shot, sleep } from './lib.mjs';

let pass = 0, failN = 0;
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); } else { failN++; console.log('  FAIL', name, extra); } };
const media = path.resolve('_tests/media');
const browser = await launch();
try {
  const page = await openPage(browser);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  await S(() => document.querySelector('.primary.big').click());
  await sleep(400);
  const [chooser] = await Promise.all([page.waitForFileChooser(), S(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Import media')).click(); })]);
  await chooser.accept([`${media}/clip.mp4`]);
  await sleep(2500);
  await S(() => document.querySelector('.item button[aria-label="Add to timeline"]').click());
  await sleep(400);
  const hash = () => S(() => {
    const c = document.querySelector('canvas.cv');
    const g = document.createElement('canvas'); g.width = 32; g.height = 18;
    const x = g.getContext('2d'); x.drawImage(c, 0, 0, 32, 18);
    const d = x.getImageData(0, 0, 32, 18).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return h;
  });
  await S(() => window.__player.seek(0.5)); await sleep(700);
  const h1 = await hash();
  await S(() => window.__player.seek(1.5)); await sleep(700);
  const h2 = await hash();
  await S(() => window.__player.seek(0.5)); await sleep(700);
  const h3 = await hash();
  check('seeking shows different frames', h1 !== h2);
  check('seeking back reproduces frame', h1 === h3, `${h1} vs ${h3}`);
  // play and see the frame change
  await S(() => window.__player.seek(0));
  await sleep(400);
  const p1 = await hash();
  await page.keyboard.press('Space');
  await sleep(1500);
  const tt = await S(() => window.__S.time);
  await page.keyboard.press('Space');
  await sleep(400);
  const p2 = await hash();
  check('video plays (time advanced)', tt > 0.7, String(tt));
  check('video frames changed during playback', p1 !== p2);
  // detach audio
  await S(() => { window.__S.selection = [window.__S.project.clips[0].id]; });
  await S(() => { [...document.querySelectorAll('.mbtn')].find((b) => b.textContent.trim() === 'Edit').click(); });
  await S(() => { [...document.querySelectorAll('.dd .mi')].find((b) => b.textContent.includes('Detach audio')).click(); });
  await sleep(300);
  const info = await S(() => JSON.parse(JSON.stringify(window.__S.project.clips.map((c) => [c.type, c.mute, c.track]))));
  check('detach audio creates audio clip and mutes video', info.length === 2 && info.some((c) => c[0] === 'audio') && info.some((c) => c[0] === 'video' && c[1] === true), JSON.stringify(info));
  // speed 2x then verify the source time mapping
  await S(() => { window.__S.selection = [window.__S.project.clips[0].id]; });
  await shot(page, 'video-1');
  console.log(page.logs);
  check('no console problems', page.logs.length === 0);
} finally { await browser.close(); }
console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
