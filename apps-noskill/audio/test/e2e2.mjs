// Effects (dialogs, preview, apply, undo), noise reduction flow, tracks, labels.
import { launch, openPage, shot, sleep, clickText, menu } from './lib.mjs';

let fails = 0;
const ok = (c, msg) => { if (c) console.log('  ok  ', msg); else { fails++; console.log('  FAIL', msg); } };
const browser = await launch();
try {
  const page = await openPage(browser);
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const info = () => ev(() => {
    const a = window.__pa.app; const P = window.__pa.Proj;
    const t = a.project.tracks[0];
    const pcm = P.renderRange(t, 0, P.projectLength({ tracks: [t] }), 1)[0];
    let pk = 0, sq = 0; for (let i = 0; i < pcm.length; i++) { const v = Math.abs(pcm[i]); if (v > pk) pk = v; sq += v * v; }
    return { len: pcm.length, peak: pk, rms: Math.sqrt(sq / pcm.length), undo: a.undoCount, label: a.undoLabel, busy: !!a.busy, dialog: a.dialog && a.dialog.type, sel: { ...a.sel } };
  });
  const rangeRms = (s, e) => ev((s, e) => {
    const a = window.__pa.app; const P = window.__pa.Proj; const t = a.project.tracks[0];
    const pcm = P.renderRange(t, s, e, 1)[0]; let sq = 0; for (let i = 0; i < pcm.length; i++) sq += pcm[i] * pcm[i];
    return 20 * Math.log10(Math.sqrt(sq / pcm.length) + 1e-9);
  }, s, e);
  const waitIdle = async () => { await page.waitForFunction(() => !window.__pa.app.busy && !window.__pa.app.dialog, { timeout: 60000 }); await sleep(150); };

  // a clean mono speech-ish track: use the noisy demo (track 0 = noisy take)
  await clickText(page, '.card', 'Noisy Recording Rescue');
  await page.waitForFunction(() => window.__pa.app.screen === 'editor' && !window.__pa.app.busy);
  await sleep(1000);
  const sr = 44100;
  const base = await info();
  console.log('base', JSON.stringify(base));

  // ---- Noise reduction flow with a noise profile
  console.log('Noise reduction');
  const noiseBefore = await rangeRms(0, 1.7 * sr);
  await menu(page, 'Effect', 'Noise Reduction…');
  await sleep(300);
  await clickText(page, 'button', 'Get noise profile from selection');
  await sleep(800);
  ok(await ev(() => window.__pa.app.hasProfile), 'noise profile captured');
  await page.select('#scope', 'all');
  await shot(page, '40-nr-ready');
  await clickText(page, 'button', '▶ Preview');
  await page.waitForFunction(() => !!window.__pa.AE.engine.preview, { timeout: 20000 });
  ok(true, 'preview is playing');
  await clickText(page, 'button', 'Stop preview');
  await clickText(page, 'button', 'Apply');
  await waitIdle();
  const noiseAfter = await rangeRms(0, 1.7 * sr);
  ok(noiseBefore - noiseAfter > 8, `noise floor reduced by ${(noiseBefore - noiseAfter).toFixed(1)} dB (${noiseBefore.toFixed(1)} -> ${noiseAfter.toFixed(1)})`);
  ok((await info()).label === 'Noise Reduction', 'undo label is Noise Reduction');
  await shot(page, '41-nr-applied');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  ok(Math.abs((await rangeRms(0, 1.7 * sr)) - noiseBefore) < 0.01, 'undo restores the noisy audio');

  // ---- Every effect: dialog -> preview -> apply -> undo
  console.log('All effects');
  await ev(() => { const a = window.__pa.app; window.__pa.S.setSel(2 * 44100, 6 * 44100); a.selTracks = [a.project.tracks[0].id]; });
  const effects = [
    ['Amplify…', null], ['Normalize…', null], ['Fade In…', null], ['Fade Out…', null], ['Graphic EQ…', null], ['Compressor…', null],
    ['Limiter…', null], ['Noise Gate…', null], ['Reverb…', null], ['Echo…', null], ['Pitch Shift…', null], ['Change Tempo…', 'len'],
    ['Change Speed…', 'len'], ['Reverse', 'direct'], ['Invert', 'direct'], ['Remove DC Offset', 'direct'],
  ];
  for (const [name, kind] of effects) {
    const pre = await info();
    await ev((s, e) => window.__pa.S.setSel(s, e), 2 * sr, 6 * sr);
    await menu(page, 'Effect', name);
    if (kind !== 'direct') {
      await page.waitForSelector('.modal');
      if (name === 'Amplify…') await shot(page, '42-amplify-dialog');
      if (name === 'Graphic EQ…') {
        await clickText(page, '.eq .btn', 'Voice clarity');
        await shot(page, '43-eq-dialog');
      }
      // preview then stop
      await clickText(page, 'button', '▶ Preview');
      await page.waitForFunction(() => !!window.__pa.AE.engine.preview || !!window.__pa.app.toasts.find((t) => t.kind === 'error'), { timeout: 20000 });
      const pv = await ev(() => !!window.__pa.AE.engine.preview);
      ok(pv, `${name}: preview playing`);
      await clickText(page, 'button', 'Apply');
    }
    await waitIdle();
    const post = await info();
    const changed = post.undo === pre.undo + 1;
    ok(changed, `${name.replace('…', '')}: applied as one undo step (${post.label})`);
    if (kind === 'len') ok(post.len !== pre.len, `${name}: length changed ${pre.len} -> ${post.len}`);
    else if (kind !== 'direct' || true) ok(post.len === pre.len || /Reverb|Echo/.test(name), `${name}: length ${post.len === pre.len ? 'unchanged' : 'changed (tail)'}`);
    await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
    const back = await info();
    ok(back.len === pre.len && Math.abs(back.rms - pre.rms) < 1e-6, `${name}: undo restores audio`);
  }

  // ---- tracks: mute, solo, rename, view, add, remove, mono
  console.log('Tracks');
  const t0 = await ev(() => window.__pa.app.project.tracks[0].id);
  await page.click('.th .ms[title="Mute"]');
  ok(await ev(() => window.__pa.app.project.tracks[0].mute), 'mute toggled');
  await page.click('.th .ms[title="Mute"]');
  await page.click('.th .ms.solo');
  ok(await ev(() => window.__pa.app.project.tracks[0].solo), 'solo toggled');
  await page.click('.th .ms.solo');
  await page.click('.th .name', { count: 2 });
  await page.keyboard.type('Renamed track');
  await page.keyboard.press('Enter');
  await sleep(100);
  ok((await ev(() => window.__pa.app.project.tracks[0].name)).includes('Renamed track'), 'track renamed');
  await page.select('.th .vsel', 'spec');
  ok((await ev(() => window.__pa.app.project.tracks[0].view)) === 'spec', 'view switched to spectrogram');
  await shot(page, '44-spec-view');
  await page.select('.th .vsel', 'multi');
  await ev(() => { const a = window.__pa.app; });
  const gainEl = await page.$('.th input[aria-label="Track gain"]');
  await gainEl.evaluate((el) => { el.value = '-6'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  ok((await ev(() => window.__pa.app.project.tracks[0].gain)) === -6, 'gain slider');
  const nBefore = await ev(() => window.__pa.app.project.tracks.length);
  await menu(page, 'Tracks', 'Add empty track');
  ok((await ev(() => window.__pa.app.project.tracks.length)) === nBefore + 1, 'empty track added');
  await menu(page, 'Tracks', 'Remove selected track(s)');
  ok((await ev(() => window.__pa.app.project.tracks.length)) === nBefore, 'track removed');
  await menu(page, 'Generate', 'Tone…');
  await page.waitForSelector('.modal');
  await clickText(page, '.modal button', 'Generate');
  await sleep(300);
  ok((await ev(() => window.__pa.app.project.tracks.length)) === nBefore + 1, 'tone generated onto new track');
  await menu(page, 'Generate', 'Noise…');
  await clickText(page, '.modal button', 'Generate');
  await sleep(300);
  ok((await ev(() => window.__pa.app.project.tracks.length)) === nBefore + 2, 'noise generated');
  await menu(page, 'Tracks', 'Mix and render to new track');
  await page.waitForFunction(() => !window.__pa.app.busy, { timeout: 20000 });
  await sleep(300);
  ok((await ev(() => window.__pa.app.project.tracks.length)) === nBefore + 3, 'mix and render creates a track');

  // ---- labels
  console.log('Labels');
  const l0 = await ev(() => window.__pa.app.project.labels.length);
  await ev(() => window.__pa.S.setSel(3 * 44100, 4 * 44100));
  await page.keyboard.down('Control'); await page.keyboard.press('b'); await page.keyboard.up('Control');
  await page.waitForSelector('.label-edit');
  await page.keyboard.type('My marker');
  await page.keyboard.press('Enter');
  await sleep(200);
  ok((await ev(() => window.__pa.app.project.labels.length)) === l0 + 1, 'label added');
  ok(await ev(() => window.__pa.app.project.labels.some((l) => l.text === 'My marker')), 'label text edited');
  await shot(page, '45-labels');
  await menu(page, 'Labels', 'Edit labels…');
  await page.waitForSelector('.lbls');
  await shot(page, '46-label-list');
  await page.keyboard.press('Escape');
  await sleep(150);
  ok(!(await ev(() => window.__pa.app.dialog)), 'Escape closes dialog');

  // ---- misc dialogs
  console.log('Dialogs');
  for (const [m, i, sel] of [['Help', 'Keyboard shortcuts', '.cols'], ['Help', 'Browser & security status', 'table'], ['Help', 'About Penguin Audio', '.about'], ['Edit', 'Undo history…', '.hist']]) {
    await menu(page, m, i);
    await page.waitForSelector(sel, { timeout: 3000 });
    if (i === 'Keyboard shortcuts') await shot(page, '47-shortcuts');
    await page.keyboard.press('Escape'); await sleep(100);
  }
  await page.keyboard.down('Shift'); await page.keyboard.press('?'); await page.keyboard.up('Shift');
  await page.waitForSelector('.cols', { timeout: 3000 }); ok(true, '? opens shortcuts');
  await page.keyboard.press('Escape');
  const link = await page.$eval('a.suite', (a) => ({ text: a.textContent.trim(), href: a.getAttribute('href') }));
  ok(link.href === '../../' && /Penguin Suite/.test(link.text), `Penguin Suite link -> ${link.href}`);
  console.log('page logs:', page.logs);
  ok(page.logs.length === 0, 'no console errors');
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
