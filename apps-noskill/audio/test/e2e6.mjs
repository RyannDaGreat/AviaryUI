// Crash-recovery autosave, clip drag between tracks, label drag, envelope delete, fade-out, paste over, stereo->mono.
import { launch, openPage, shot, sleep, clickText, menu, URL_BASE } from './lib.mjs';

let fails = 0;
const ok = (c, msg) => { if (c) console.log('  ok  ', msg); else { fails++; console.log('  FAIL', msg); } };
const browser = await launch();
try {
  const page = await openPage(browser, undefined, { beforeLoad: () => { delete window.showSaveFilePicker; } });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const ctrl = async (k) => { await page.keyboard.down('Control'); await page.keyboard.press(k); await page.keyboard.up('Control'); };
  const rect = () => ev(() => { const r = document.querySelector('.canvas-wrap').getBoundingClientRect(); return { x: r.left, y: r.top }; });
  const s2x = (s) => ev((s) => (s - window.__pa.app.view.x0) / window.__pa.app.view.spp, s);
  const TOP = 72;
  await clickText(page, '.card', 'Beat Sketch');
  await page.waitForFunction(() => window.__pa.app.screen === 'editor' && !window.__pa.app.busy);
  await sleep(800);
  await ev(() => { window.__pa.S.zoomFit(); });
  const r = await rect();

  console.log('Clip drag between tracks');
  await page.keyboard.press('t');
  const before = await ev(() => window.__pa.app.project.tracks.map((t) => t.clips.length));
  const c = await ev(() => { const c = window.__pa.app.project.tracks[0].clips[1]; return { start: c.start, len: c.len }; });
  const x = await s2x(c.start + c.len / 2);
  // lane 0 at y TOP+60 ; lane 1 (Bass) begins at TOP + 131 -> drag down into it
  await page.mouse.move(r.x + x, r.y + TOP + 60);
  await page.mouse.down();
  await page.mouse.move(r.x + x, r.y + TOP + 140, { steps: 8 });
  await page.mouse.up();
  const after = await ev(() => window.__pa.app.project.tracks.map((t) => t.clips.length));
  ok(after[0] === before[0] - 1 && after[1] === before[1] + 1, `clip moved from track 1 to track 2 (${before} -> ${after})`);
  await ctrl('z');
  ok(JSON.stringify(await ev(() => window.__pa.app.project.tracks.map((t) => t.clips.length))) === JSON.stringify(before), 'undo puts it back');
  await page.keyboard.press('s');

  console.log('Fade out handle + envelope point delete');
  const c2 = await ev(() => { const c = window.__pa.app.project.tracks[0].clips[0]; return { start: c.start, len: c.len }; });
  const ex = await s2x(c2.start + c2.len) - 7;
  await page.mouse.move(r.x + ex, r.y + TOP + 8);
  await page.mouse.down(); await page.mouse.move(r.x + ex - 40, r.y + TOP + 8, { steps: 4 }); await page.mouse.up();
  ok((await ev(() => window.__pa.app.project.tracks[0].clips[0].fadeOut)) > 0, 'fade-out handle drag');
  await page.keyboard.press('e');
  const mx = await s2x(c2.start + c2.len / 3);
  await page.mouse.click(r.x + mx, r.y + TOP + 50);
  let env = await ev(() => JSON.stringify(window.__pa.app.project.tracks[0].clips[0].env));
  ok(JSON.parse(env).length === 3, 'envelope point added');
  await page.mouse.click(r.x + mx, r.y + TOP + 50, { clickCount: 1 });
  await page.keyboard.down('Alt'); await page.mouse.click(r.x + mx, r.y + TOP + 50); await page.keyboard.up('Alt');
  env = await ev(() => JSON.stringify(window.__pa.app.project.tracks[0].clips[0].env));
  ok(env === 'null' || JSON.parse(env).length <= 3, `alt-click removes an envelope point (${env && env.length} chars)`);
  await page.keyboard.press('s');

  console.log('Label drag');
  await ev(() => { window.__pa.S.setSel(44100 * 2, 44100 * 3); window.__pa.S.addLabel('drag me'); });
  await sleep(200);
  const lb = await ev(() => { const l = window.__pa.app.project.labels.find((l) => l.text === 'drag me'); return { s: l.start }; });
  const lx = (await s2x(lb.s)) + 10;
  let lb2 = lb.s;
  for (const ly of [36, 57]) {
    if (lb2 !== lb.s) break;
    await page.mouse.move(r.x + lx, r.y + ly);
    await page.mouse.down(); await page.mouse.move(r.x + lx + 60, r.y + ly, { steps: 5 }); await page.mouse.up();
    lb2 = await ev(() => window.__pa.app.project.labels.find((l) => l.text === 'drag me').start);
  }
  ok(lb2 > lb.s + 20000, `label moved by dragging (${lb.s} -> ${lb2})`);
  await ctrl('z');

  console.log('Paste over / join');
  await ev(() => { const a = window.__pa.app; a.selTracks = [a.project.tracks[0].id]; window.__pa.S.setSel(0, 44100); });
  await ctrl('c');
  const len0 = await ev(() => window.__pa.S.projectEnd());
  await ev(() => window.__pa.S.setSel(44100 * 5, 44100 * 5));
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('V'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  ok((await ev(() => window.__pa.S.projectEnd())) === len0, 'Paste over keeps the project length');
  await ctrl('z');

  console.log('Stereo to mono');
  await menu(page, 'Tracks', 'Stereo track to mono');
  ok((await ev(() => window.__pa.Proj.trackChannels(window.__pa.app.project.tracks[0]))) === 1, 'selected stereo track converted to mono');
  await ctrl('z');

  console.log('Crash recovery autosave');
  await ev(() => { window.__pa.S.setSel(44100, 44100 * 2); });
  await page.keyboard.press('Delete');
  await sleep(6500); // autosave debounce is 4 s
  const p2 = await browser.newPage();
  await p2.goto(URL_BASE, { waitUntil: 'networkidle0' });
  await p2.waitForSelector('.banner.ok', { timeout: 8000 });
  const bt = await p2.$eval('.banner.ok', (b) => b.textContent);
  ok(/autosaved session/.test(bt), 'start screen offers to restore the autosaved session');
  await shot(p2, '90-recovery');
  await clickText(p2, '.banner .btn', 'Restore');
  await p2.waitForFunction(() => window.__pa.app.screen === 'editor' && window.__pa.app.project.tracks.length > 0, { timeout: 15000 });
  const rp = await p2.evaluate(() => ({ n: window.__pa.app.project.tracks.length, end: window.__pa.S.projectEnd() }));
  ok(rp.n === 5 && rp.end > 0, `session restored (${rp.n} tracks)`);
  await p2.close();
  console.log('page logs:', page.logs);
  ok(page.logs.length === 0, 'no console errors');
} catch (e) {
  fails++;
  console.log('TEST ERROR', e.stack || e.message);
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
