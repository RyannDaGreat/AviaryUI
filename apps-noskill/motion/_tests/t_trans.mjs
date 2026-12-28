import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage, sleep, OUT } from './lib.mjs';

const browser = await launch();
try {
  const page = await openPage(browser);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  await S(() => document.querySelector('.primary.big').click());
  await sleep(500);
  const types = await S(async () => {
    const proj = window.__projectLib;
    const store = window.__store;
    const out = [];
    const S_ = window.__S;
    const p = proj.createProject({ name: 'T', width: 640, height: 360 });
    const v1 = p.tracks.find((t) => t.name === 'V1').id;
    const a = proj.createClip('gen', v1, 0, 5, { gen: { scene: 'sunsetCoast', params: {} }, name: 'A' });
    const b = proj.createClip('gen', v1, 3, 4, { gen: { scene: 'neonCity', params: {} }, name: 'B' });
    p.clips.push(a, b);
    store.setProject(p);
    S_.startScreen = false;
    return proj.TRANSITIONS.filter((t) => t[0] !== 'none').map((t) => t[0]);
  });
  const frames = [];
  for (const ty of types) {
    await S((ty) => { const c = window.__S.project.clips[1]; c.tin = { type: ty, dur: 1 }; window.__S.rev++; window.__player.seek(3.45); }, ty);
    await sleep(500);
    const url = await S(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 180; c.getContext('2d').drawImage(document.querySelector('canvas.cv'), 0, 0, 320, 180); return c.toDataURL('image/jpeg', 0.8); });
    frames.push([ty, url]);
  }
  fs.writeFileSync(path.join(OUT, 'trans.json'), JSON.stringify(frames));
  console.log(types.length, 'transitions rendered', page.logs);
} finally { await browser.close(); }
