import { launch, openPage, shot, sleep } from './lib.mjs';

const browser = await launch();
try {
  const page = await openPage(browser);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  const demo = async (n) => { await S(() => { [...document.querySelectorAll('.mbtn')].find((b) => b.textContent.trim() === 'Demos').click(); }); await sleep(150); await S((n) => document.querySelectorAll('.dd .mi')[n].click(), n); await sleep(2500); };
  await S(() => document.querySelectorAll('.dcard')[3].click());
  await sleep(2500);
  await S(() => { window.__S.showScopes = true; window.__player.seek(6); });
  await sleep(1200);
  await shot(page, 'ui2-scopes');
  await S(() => { const c = window.__S.project.clips.find((c) => c.type === 'gen' && c.p.cropL > 30 && c.p.cropL < 40); window.__S.selection = [c.id]; window.__S.rightTab = 'fx'; });
  await sleep(800);
  await shot(page, 'ui2-wheels');
  await demo(1);
  await S(() => { const c = window.__S.project.clips.find((c) => c.type === 'title' && c.title.text.includes('GOLDEN')); window.__S.selection = [c.id]; window.__S.rightTab = 'title'; window.__player.seek(1.6); });
  await sleep(800);
  await shot(page, 'ui2-title');
  await S(() => { const c = window.__S.project.clips.find((c) => c.type === 'gen'); window.__S.selection = [c.id]; window.__S.rightTab = 'clip'; });
  await sleep(500);
  await shot(page, 'ui2-gen');
  console.log(page.logs);
} finally { await browser.close(); }
