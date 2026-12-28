// Demos, selection, edit operations, undo/redo, tools.
import { launch, openPage, shot, sleep, clickText, menu } from './lib.mjs';

let fails = 0;
const ok = (c, msg) => { if (c) console.log('  ok  ', msg); else { fails++; console.log('  FAIL', msg); } };

const browser = await launch();
try {
  const page = await openPage(browser);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  const state = () => page.evaluate(() => {
    const a = window.__pa.app;
    return { tracks: a.project.tracks.map((t) => ({ n: t.name, clips: t.clips.length, ends: t.clips.map((c) => c.start + c.len) })), sel: { ...a.sel }, undo: a.undoCount, redo: a.redoCount, playing: a.playing, dirty: a.dirty, labels: a.project.labels.length, spp: a.view.spp, x0: a.view.x0, tool: a.tool, selTracks: [...a.selTracks] };
  });
  const rect = () => page.evaluate(() => { const r = document.querySelector('.canvas-wrap').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const s2x = async (s) => page.evaluate((s) => { const a = window.__pa.app; return (s - a.view.x0) / a.view.spp; }, s);
  const TOP = 72;

  // ---- A. every demo opens, has content, plays
  for (const [title, id] of [['Podcast Intro', 'podcast'], ['Sound Design Lab', 'sounddesign'], ['Noisy Recording Rescue', 'noisy'], ['Beat Sketch', 'beat']]) {
    console.log('Demo', id);
    if (id !== 'podcast') await page.evaluate(() => { window.__pa.app.dirty = false; window.__pa.app.screen = 'start'; });
    else await page.evaluate(() => { window.__pa.app.screen = 'start'; });
    await sleep(200);
    await clickText(page, '.card', title);
    await page.waitForFunction((t) => window.__pa.app.screen === 'editor' && window.__pa.app.project.tracks.length > 0 && !window.__pa.app.busy, { timeout: 30000 }, title);
    await sleep(1200);
    const st = await state();
    ok(st.tracks.length >= 2, `${id}: ${st.tracks.length} tracks, ${st.labels} labels`);
    ok(st.labels >= 3, `${id}: has labels`);
    await shot(page, `20-demo-${id}`);
    await page.evaluate(() => window.__pa.S.setSel(0, 0));
    await page.keyboard.press('Space');
    await sleep(900);
    const p1 = await S(() => ({ playing: window.__pa.app.playing, pos: window.__pa.app.playPos }));
    ok(p1.playing, `${id}: playing`);
    await sleep(500);
    const p2 = await S(() => window.__pa.app.playPos);
    ok(p2 > p1.pos, `${id}: playhead advances (${p1.pos} -> ${p2})`);
    if (id === 'sounddesign') await shot(page, '21-playing');
    await page.keyboard.press('Space');
    await sleep(200);
    ok(!(await state()).playing, `${id}: stopped`);
  }

  // ---- B/C. selection + edit ops on beat demo (clips)
  console.log('Selection & edits (beat demo)');
  const r = await rect();
  const before = await state();
  // drag select in track 0 from 2s to 6s
  const sr = 44100;
  await page.evaluate(() => { const a = window.__pa.app; a.view.x0 = 0; window.__pa.S.zoomFit(); });
  await sleep(300);
  const xa = await s2x(2 * sr), xb = await s2x(6 * sr);
  const yLane = r.y + TOP + 60;
  await page.mouse.move(r.x + xa, yLane);
  await page.mouse.down();
  await page.mouse.move(r.x + (xa + xb) / 2, yLane + 4, { steps: 5 });
  await page.mouse.move(r.x + xb, yLane + 4, { steps: 5 });
  await page.mouse.up();
  let st = await state();
  ok(Math.abs(st.sel.s - 2 * sr) < 1500 && Math.abs(st.sel.e - 6 * sr) < 1500, `drag selection ${st.sel.s}..${st.sel.e}`);
  ok(st.selTracks.length === 1, 'track selected by click');
  await shot(page, '22-selection');

  const total0 = Math.max(...st.tracks.flatMap((t) => t.ends));
  // copy + paste at 10s
  await page.keyboard.down('Control'); await page.keyboard.press('c'); await page.keyboard.up('Control');
  await page.evaluate((sr) => window.__pa.S.setSel(10 * sr, 10 * sr), sr);
  await page.keyboard.down('Control'); await page.keyboard.press('v'); await page.keyboard.up('Control');
  st = await state();
  const total1 = Math.max(...st.tracks.flatMap((t) => t.ends));
  ok(st.undo === 2 - 1 + 0 || st.undo >= 1, `undo stack ${st.undo}`);
  ok(total1 > total0 + 3.5 * sr, `paste inserted ~4 s (length ${total0} -> ${total1})`);
  // undo / redo
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  st = await state();
  ok(Math.max(...st.tracks.flatMap((t) => t.ends)) === total0, 'undo restores length');
  await page.keyboard.down('Control'); await page.keyboard.press('y'); await page.keyboard.up('Control');
  st = await state();
  ok(Math.max(...st.tracks.flatMap((t) => t.ends)) === total1, 'redo re-applies');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');

  // cut selection (ripple) => shorter
  await page.evaluate((sr) => window.__pa.S.setSel(2 * sr, 6 * sr), sr);
  await page.evaluate(() => window.__pa.app.selTracks = window.__pa.app.project.tracks.map((t) => t.id));
  await page.keyboard.down('Control'); await page.keyboard.press('x'); await page.keyboard.up('Control');
  st = await state();
  const total2 = Math.max(...st.tracks.flatMap((t) => t.ends));
  ok(Math.abs(total2 - (total0 - 4 * sr)) < 2, `cut ripples (length ${total0} -> ${total2})`);
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');

  // silence
  await page.evaluate((sr) => window.__pa.S.setSel(2 * sr, 3 * sr), sr);
  await page.keyboard.down('Control'); await page.keyboard.press('l'); await page.keyboard.up('Control');
  st = await state();
  ok(Math.max(...st.tracks.flatMap((t) => t.ends)) === total0, 'silence keeps length');
  const clipsAfterSilence = st.tracks[0].clips;
  ok(clipsAfterSilence >= 2, `silence splits clips (${clipsAfterSilence})`);
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');

  // trim
  await page.evaluate((sr) => window.__pa.S.setSel(4 * sr, 8 * sr), sr);
  await page.keyboard.down('Alt'); await page.keyboard.press('t'); await page.keyboard.up('Alt');
  st = await state();
  ok(Math.max(...st.tracks.flatMap((t) => t.ends)) <= 8 * sr + 2, 'trim removes the tail');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');

  // split
  await page.evaluate((sr) => { window.__pa.S.setSel(5 * sr + 1000, 5 * sr + 1000); }, sr);
  const c0 = (await state()).tracks[0].clips;
  await page.keyboard.down('Control'); await page.keyboard.press('i'); await page.keyboard.up('Control');
  const c1 = (await state()).tracks[0].clips;
  ok(c1 === c0 + 1 || c1 === c0 + 2, `split increases clip count (${c0} -> ${c1})`);
  // join back
  await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control');
  await page.keyboard.down('Control'); await page.keyboard.press('j'); await page.keyboard.up('Control');
  const c2 = (await state()).tracks[0].clips;
  ok(c2 === 1, `join merges clips (${c2})`);
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');

  // duplicate
  await page.evaluate((sr) => { const a = window.__pa.app; a.selTracks = [a.project.tracks[0].id]; window.__pa.S.setSel(0, 2 * sr); }, sr);
  const nt0 = (await state()).tracks.length;
  await page.keyboard.down('Control'); await page.keyboard.press('d'); await page.keyboard.up('Control');
  ok((await state()).tracks.length === nt0 + 1, 'duplicate creates a track');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');

  // time shift tool via drag of clip header
  console.log('Tools');
  await page.keyboard.press('t');
  ok((await state()).tool === 'shift', 'T selects the time-shift tool');
  await page.evaluate(() => window.__pa.S.zoomFit());
  await sleep(200);
  const clipInfo = await page.evaluate(() => { const c = window.__pa.app.project.tracks[0].clips[0]; return { start: c.start, len: c.len }; });
  const x1 = await s2x(clipInfo.start + clipInfo.len / 2);
  await page.mouse.move(r.x + x1, r.y + TOP + 70);
  await page.mouse.down();
  await page.mouse.move(r.x + x1 + 40, r.y + TOP + 72, { steps: 6 });
  await page.mouse.up();
  const moved = await page.evaluate(() => window.__pa.app.project.tracks[0].clips[0].start);
  ok(moved > clipInfo.start + 20000, `time-shift moved the clip (${clipInfo.start} -> ${moved})`);
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');

  // envelope tool
  await page.keyboard.press('e');
  const lane1 = r.y + TOP + 60;
  await page.mouse.click(r.x + x1, lane1);
  await page.mouse.click(r.x + x1 + 60, lane1 + 20);
  const env = JSON.parse(await page.evaluate(() => JSON.stringify(window.__pa.app.project.tracks[0].clips[0].env)));
  ok(env && env.length >= 4, `envelope points added (${env && env.length})`);
  await shot(page, '23-envelope');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');

  // fade handle drag
  await page.keyboard.press('s');
  const cl = await page.evaluate(() => { const c = window.__pa.app.project.tracks[0].clips[0]; return { start: c.start, len: c.len }; });
  const hx = (await s2x(cl.start)) + 7;
  await page.mouse.move(r.x + hx, r.y + TOP + 8);
  await page.mouse.down();
  await page.mouse.move(r.x + hx + 80, r.y + TOP + 8, { steps: 5 });
  await page.mouse.up();
  const fi = await page.evaluate(() => window.__pa.app.project.tracks[0].clips[0].fadeIn);
  ok(fi > 0, `fade-in handle dragged (${fi} samples)`);
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');

  // zoom: wheel with ctrl, zoom to sample
  const spp0 = (await state()).spp;
  await page.mouse.move(r.x + 400, r.y + 300);
  await page.keyboard.down('Control');
  await page.mouse.wheel({ deltaY: -300 });
  await page.keyboard.up('Control');
  await sleep(100);
  ok((await state()).spp < spp0, 'ctrl+wheel zooms in');
  await page.evaluate((sr) => window.__pa.S.setSel(3 * sr, 3 * sr), sr);
  await page.keyboard.press('1');
  await sleep(300);
  const spp1 = (await state()).spp;
  ok(spp1 <= 0.2, `zoom to sample level (spp ${spp1})`);
  await shot(page, '24-sample-zoom');
  // draw tool
  await page.keyboard.press('d');
  const dr = await page.evaluate(() => { const a = window.__pa.app; const c = a.project.tracks[0].clips[0]; return { srcId: c.srcId }; });
  await page.mouse.move(r.x + 300, r.y + TOP + 60);
  await page.mouse.down();
  await page.mouse.move(r.x + 340, r.y + TOP + 30, { steps: 5 });
  await page.mouse.up();
  const dr2 = await page.evaluate(() => window.__pa.app.project.tracks[0].clips[0].srcId);
  ok(dr2 !== dr.srcId, 'draw tool edited a private copy of the samples');
  await shot(page, '25-draw');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await page.keyboard.press('s');

  console.log('page logs:', page.logs);
  ok(page.logs.filter((l) => !/favicon/.test(l)).length === 0, 'no console errors');
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
