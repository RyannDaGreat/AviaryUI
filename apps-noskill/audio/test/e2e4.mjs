// Recording with a fake microphone (localhost = secure), then the plain-http LAN-IP behaviour.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage, shot, sleep, clickText, menu } from './lib.mjs';

let fails = 0;
const ok = (c, msg) => { if (c) console.log('  ok  ', msg); else { fails++; console.log('  FAIL', msg); } };
const DL = '/tmp/pa-downloads2';
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });
async function waitFile(re, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const f = fs.readdirSync(DL).find((x) => re.test(x) && !x.endsWith('.crdownload'));
    if (f) { await sleep(300); return path.join(DL, f); }
    await sleep(150);
  }
  throw new Error('download not found ' + re);
}

const browser = await launch();
try {
  const client = await browser.target().createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
  const page = await openPage(browser, undefined, { beforeLoad: () => { delete window.showSaveFilePicker; } });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  console.log('secure context:', await ev(() => window.isSecureContext));

  await clickText(page, '.btn', 'New project');
  await sleep(300);
  console.log('Recording (fake microphone)');
  await page.click('button[aria-label="Record"]');
  await page.waitForFunction(() => window.__pa.app.recording, { timeout: 15000 });
  await sleep(1200);
  // meter canvas should show activity while recording
  await shot(page, '70-recording');
  const hasLevel = await ev(() => { const c = document.querySelectorAll('.meter canvas')[1]; const x = c.getContext('2d').getImageData(0, 0, c.width, 14 * (window.devicePixelRatio || 1)).data; let lit = 0; for (let i = 0; i < x.length; i += 4) if (x[i + 3] > 0 && x[i + 1] > 150) lit++; return lit; });
  ok(hasLevel > 50, `input meter shows signal (${hasLevel} lit px)`);
  await page.click('button[aria-label="Pause"]');
  const q1 = await ev(() => window.__pa.app.recElapsed);
  await sleep(600);
  const q2 = await ev(() => window.__pa.app.recElapsed);
  ok(Math.abs(q2 - q1) < 0.15, `pause holds the recording (${q1.toFixed(2)} -> ${q2.toFixed(2)} s)`);
  await page.click('button[aria-label="Pause"]');
  await sleep(1500);
  await page.click('button[aria-label="Record"]');
  await page.waitForFunction(() => !window.__pa.app.recording && !window.__pa.app.busy, { timeout: 15000 });
  await sleep(500);
  const rec = await ev(() => {
    const a = window.__pa.app; const P = window.__pa.Proj;
    const t = a.project.tracks[0]; const len = t.clips[0].len;
    const pcm = P.renderRange(t, 0, len, 1)[0]; let pk = 0, sq = 0; for (let i = 0; i < len; i++) { pk = Math.max(pk, Math.abs(pcm[i])); sq += pcm[i] * pcm[i]; }
    return { tracks: a.project.tracks.length, secs: len / a.project.sampleRate, pk, rms: Math.sqrt(sq / len), devices: a.inputDevices.length, undo: a.undoLabel, srcLive: P.SRC.get(t.clips[0].srcId).live };
  });
  ok(rec.tracks === 1 && rec.secs > 2.2 && rec.secs < 4.2, `recorded track of ${rec.secs.toFixed(2)} s`);
  ok(rec.pk > 0.02 && rec.rms > 0.002, `recording contains audio (peak ${rec.pk.toFixed(3)}, rms ${rec.rms.toFixed(4)})`);
  ok(rec.undo === 'Record' && !rec.srcLive, 'recording is one undo step and finalized');
  ok(rec.devices >= 1, `input devices listed (${rec.devices})`);
  await shot(page, '71-recorded');
  // quick save from toast
  const toastBtn = await page.$('.toast .btn');
  ok(!!toastBtn, 'toast offers Save WAV');
  await toastBtn.click();
  const wavF = await waitFile(/\.wav$/);
  const wav = fs.readFileSync(wavF);
  ok(wav.subarray(0, 4).toString() === 'RIFF' && wav.length > 100000, `recording saved to disk as WAV (${(wav.length / 1024).toFixed(0)} KB)`);

  // append recording to selected track via Shift+R
  await ev(() => { const a = window.__pa.app; a.selTracks = [a.project.tracks[0].id]; });
  await page.keyboard.down('Shift'); await page.keyboard.press('R'); await page.keyboard.up('Shift');
  await page.waitForFunction(() => window.__pa.app.recording, { timeout: 15000 });
  await sleep(1200);
  await page.keyboard.press('r');
  await page.waitForFunction(() => !window.__pa.app.recording, { timeout: 15000 });
  await sleep(500);
  const ap = await ev(() => ({ tracks: window.__pa.app.project.tracks.length, clips: window.__pa.app.project.tracks[0].clips.length }));
  ok(ap.tracks === 1 && ap.clips === 2, `Shift+R appended a clip to the selected track (${ap.clips} clips)`);
  // undo removes it
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  ok((await ev(() => window.__pa.app.project.tracks[0].clips.length)) === 1, 'undo removes the appended recording');
  // monitor toggle
  await page.keyboard.press('m');
  await sleep(700);
  ok(await ev(() => window.__pa.app.monitoring), 'M toggles input monitoring');
  await page.keyboard.press('m');
  await sleep(300);
  ok(!(await ev(() => window.__pa.app.monitoring)), 'monitoring off');
  ok(page.logs.length === 0, 'no console errors (localhost) ' + JSON.stringify(page.logs));

  // ---- plain http from LAN address
  console.log('Plain http on the LAN address');
  const lan = process.env.LAN_URL || (() => { throw new Error("set LAN_URL=http://<LAN address of this machine>:49600/ (an address other than localhost: this check needs an insecure context)"); })();
  const p2 = await openPage(browser, lan);
  const sec = await p2.evaluate(() => ({ secure: window.isSecureContext, md: !!navigator.mediaDevices, fs: typeof window.showSaveFilePicker, wc: typeof AudioEncoder }));
  console.log('   ', JSON.stringify(sec));
  ok(sec.secure === false && sec.md === false, 'LAN origin is not a secure context; mediaDevices missing');
  await shot(p2, '72-lan-start');
  ok(!!(await p2.$('.banner.warn')), 'start screen warns about plain http');
  await clickText(p2, '.btn', 'New project');
  await sleep(300);
  await p2.keyboard.press('r');
  await p2.waitForSelector('.modal', { timeout: 5000 });
  const msg = await p2.$eval('.modal', (m) => m.textContent);
  ok(/secure/i.test(msg) && /https|localhost/.test(msg), 'record explains the https/localhost requirement');
  await shot(p2, '73-lan-mic-dialog');
  await p2.keyboard.press('Escape');
  // everything else works: demo, save, export
  await p2.evaluate(() => { window.__pa.app.screen = 'start'; });
  await clickText(p2, '.card', 'Beat Sketch');
  await p2.waitForFunction(() => window.__pa.app.screen === 'editor' && !window.__pa.app.busy);
  await sleep(600);
  await p2.keyboard.down('Control'); await p2.keyboard.press('s'); await p2.keyboard.up('Control');
  const pf = await waitFile(/Beat Sketch\.pgaudio$/);
  ok(fs.statSync(pf).size > 100000, 'project saved by download on plain http');
  await menu(p2, 'File', 'Export audio…');
  await p2.waitForSelector('.modal');
  await p2.select('#ef', 'wav');
  await clickText(p2, '.modal button', 'Export…');
  await p2.waitForFunction(() => !window.__pa.app.busy && !window.__pa.app.dialog, { timeout: 60000 });
  const wf = await waitFile(/Beat Sketch\.wav$/);
  ok(fs.statSync(wf).size > 1000000, 'WAV exported by download on plain http');
  await p2.waitForFunction(() => !window.__pa.app.busy);
  await menu(p2, 'File', 'Export audio…');
  await p2.waitForSelector('.modal');
  await p2.select('#ef', 'ogg');
  const note = await p2.$eval('.modal .note', (n) => n.textContent);
  console.log('    ogg note:', note);
  await clickText(p2, '.modal button', 'Export…');
  await p2.waitForFunction(() => !window.__pa.app.busy && !window.__pa.app.dialog, { timeout: 90000 });
  const of = await waitFile(/Beat Sketch\.(ogg|webm)$/, 60000);
  ok(fs.statSync(of).size > 20000, `OGG/WebM exported on plain http (${path.basename(of)})`);
  console.log('    LAN logs:', p2.logs);
  ok(p2.logs.filter((l) => !/WebSocket|vite|Failed to load resource|mic error/.test(l)).length === 0, 'no console errors on plain http');
} catch (e) {
  fails++;
  console.log('TEST ERROR', e.stack || e.message);
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
