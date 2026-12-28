import { launch, openPage, shot, sleep } from './lib.mjs';

const browser = await launch();
try {
  const page = await openPage(browser);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  const demo = async (n) => { await S((n) => { [...document.querySelectorAll('.mbtn')].find((b) => b.textContent.trim() === 'Demos').click(); }); await sleep(150); await S((n) => document.querySelectorAll('.dd .mi')[n].click(), n); await sleep(2500); };
  // montage
  await demo(1);
  await S(() => { document.querySelector('[data-clip]'); const c = window.__S.project.clips.find((c) => c.type === 'audio'); window.__S.selection = [c.id]; window.__S.rightTab = 'clip'; window.__player.seek(10); });
  await sleep(1500);
  await shot(page, 'ui-montage-audio');
  await S(() => { const c = window.__S.project.clips.find((c) => c.type === 'gen' && c.name.startsWith('Neon')); window.__S.selection = [c.id]; window.__S.rightTab = 'fx'; window.__player.seek(13); });
  await sleep(1200);
  await shot(page, 'ui-montage-fx');
  await S(() => { const c = window.__S.project.clips.find((c) => c.type === 'adjust'); window.__S.selection = [c.id]; window.__S.rightTab = 'fx'; });
  await sleep(800);
  await shot(page, 'ui-montage-adjust');
  await S(() => { const c = window.__S.project.clips.find((c) => c.type === 'title'); window.__S.selection = [c.id]; window.__S.rightTab = 'title'; window.__player.seek(1.5); });
  await sleep(800);
  await shot(page, 'ui-montage-title');
  // green demo chroma key
  await demo(2);
  await S(() => { const c = window.__S.project.clips.find((c) => c.name.startsWith('Penguin A')); window.__S.selection = [c.id]; window.__S.rightTab = 'fx'; window.__player.seek(6); });
  await sleep(1200);
  await shot(page, 'ui-green-fx');
  // easing lab with keyframes
  await demo(4);
  await S(() => { const c = window.__S.project.clips.find((c) => c.name.startsWith('Racer: Back')); window.__S.selection = [c.id]; window.__S.rightTab = 'curves'; window.__S.graphSel = 0; window.__player.seek(1); });
  await sleep(1200);
  await shot(page, 'ui-easing-keys');
  await S(() => { window.__S.leftTab = 'trans'; });
  await sleep(300);
  await shot(page, 'ui-trans');
  console.log(page.logs);
} finally { await browser.close(); }
