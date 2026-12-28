// Headless audio QA. Usage: node tests/audio-run.mjs   (serves project on :49551, launches 1 chrome)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { SFX, MUSIC } from '../src/lib/defs.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(49551, '127.0.0.1', r));

let browser, failed = 0;
const ok = (c, msg) => { if (!c) { failed++; console.log('FAIL', msg); } };
try {
  browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  await page.goto('http://127.0.0.1:49551/tests/audio-test.html', { waitUntil: 'load' });

  // --- before init everything is a safe no-op
  await page.evaluate(() => { A.sfx('coin'); A.playMusic('frost'); A.setMusicSpeed(1); A.pauseMusic(); A.unpauseMusic(); });
  console.log('pre-init state', await page.evaluate(() => A.audioState()));
  console.log('init ->', await page.evaluate(() => A.initAudio()));
  await page.evaluate(() => sleep(300));
  console.log('state', await page.evaluate(() => A.audioState()));
  ok(await page.evaluate(() => A.audioState().state === 'running'), 'ctx running');
  await page.evaluate(() => A.stopMusic());

  // --- every SFX
  console.log('\nSFX (peakPre / rms over play window)');
  for (const name of SFX) {
    const r = await page.evaluate(async (n) => {
      const jd = A.jingleDuration(n);
      A.sfx(n);
      const m = await measure(jd ? jd * 1000 + 100 : 450);
      await sleep(120);
      return { ...m, jd };
    }, name);
    console.log(name.padEnd(13), r.peakPre.toFixed(3), r.rms.toFixed(4), r.jd ? `jingle ${r.jd}s` : '');
    ok(r.peakPre > 0.01, `sfx ${name} silent`);
    ok(r.peakPre < 0.98, `sfx ${name} hot ${r.peakPre}`);
  }

  // --- pitch / vol opts
  await page.evaluate(() => { A.sfx('coin', { pitch: 1.12 }); A.sfx('coin', { pitch: 1.26, vol: 0.5 }); });

  // --- music, 1.5 s each at normal speed
  console.log('\nMUSIC (1.5s at 1x)');
  for (const id of ['frost', 'pines', 'crystal', 'ember', 'night', 'boss', 'title', 'victory']) {
    const r = await page.evaluate(async (id) => {
      const n0 = __audio.notesScheduled;
      A.playMusic(id);
      const m = await measure(1500);
      return { ...m, notes: __audio.notesScheduled - n0, st: A.audioState() };
    }, id);
    console.log(id.padEnd(9), 'notes', r.notes, 'peakPre', r.peakPre.toFixed(3), 'peakOut', r.peakOut.toFixed(3), 'rms', r.rms.toFixed(4), r.st.music);
    ok(r.notes > 5, `${id} no notes`); ok(r.peakOut > 0.02, `${id} silent`); ok(r.peakPre < 0.98, `${id} hot`);
    ok(r.st.music === id, `${id} state`);
  }
  console.log('none ->', await page.evaluate(() => { A.playMusic('none'); return A.audioState(); }));

  // --- whole loops at 2x speed (covers section B + fills) while firing SFX on top
  console.log('\nFULL LOOPS at 2x speed with sfx on top');
  const rep = await page.evaluate(() => A.trackReport());
  for (const id of ['frost', 'pines', 'crystal', 'ember', 'night', 'boss', 'title', 'victory']) {
    const secs = rep[id].seconds / 2 + 0.6;
    const r = await page.evaluate(async (id, ms) => {
      A.setMusicSpeed(2); A.playMusic(id);
      const t = setInterval(() => { A.sfx('coin', { pitch: 1 + Math.random() * 0.5 }); A.sfx('stomp'); A.sfx('slam'); }, 700);
      const m = await measure(ms); clearInterval(t); A.setMusicSpeed(1);
      return m;
    }, id, secs * 1000);
    console.log(id.padEnd(9), `${secs.toFixed(1)}s`, 'peakPre', r.peakPre.toFixed(3), 'peakOut', r.peakOut.toFixed(3), 'rms', r.rms.toFixed(4));
    ok(r.peakPre < 0.98, `${id} loop hot`);
  }

  // --- same id must not restart; pause / unpause; mute; jingle ducking
  const same = await page.evaluate(async () => {
    A.playMusic('frost'); await sleep(400);
    const a = __audio.notesScheduled; A.playMusic('frost'); A.playMusic('frost');
    await sleep(10);
    const b = __audio.notesScheduled;
    return { jump: b - a };
  });
  ok(same.jump < 40, 'same-id replay restarted?'); console.log('\nreplay same id extra notes in 10ms:', same.jump);
  const pz = await page.evaluate(async () => {
    A.pauseMusic(); await sleep(250); const a = __audio.notesScheduled; const m = await measure(400); const b = __audio.notesScheduled;
    A.unpauseMusic(); await sleep(400); const c = __audio.notesScheduled;
    return { paused: b - a, quiet: m.peakOut, resumed: c - b };
  });
  console.log('pause', pz); ok(pz.paused === 0 && pz.resumed > 0 && pz.quiet < 0.02, 'pause/unpause');
  const mu = await page.evaluate(async () => {
    A.setVolumes({ muted: true }); await sleep(150); A.sfx('slam'); const m = await measure(400); A.setVolumes({ muted: false });
    return { v: A.getVolumes(), peak: m.peakOut };
  });
  console.log('mute', mu); ok(mu.peak < 0.01, 'mute not silent');
  const du = await page.evaluate(async () => {
    A.playMusic('pines'); await sleep(600); const a = await measure(400);
    A.sfx('lose_jingle'); await sleep(250); // music dipped, jingle on top
    const m = await measure(500);
    return { before: a.rms, during: m.rms };
  });
  console.log('duck', du);
  await page.evaluate(() => sleep(2800));

  // --- polyphony stress
  const st = await page.evaluate(async () => {
    const d0 = __audio.sfxDropped; let maxLive = 0;
    for (let i = 0; i < 400; i++) { A.sfx(['coin', 'jump', 'stomp', 'land', 'break', 'gem'][i % 6], { pitch: 1 + (i % 5) * 0.1 }); maxLive = Math.max(maxLive, __audio.liveSfx); if (i % 20 === 0) await sleep(5); }
    const m = await measure(500);
    return { dropped: __audio.sfxDropped - d0, maxLive, peakPre: m.peakPre, peakOut: m.peakOut };
  });
  console.log('stress', st); ok(st.maxLive <= 24 + 1, 'live voice cap'); ok(st.peakOut <= 1.0, 'clip');
  // unknown names / odd args must not throw
  await page.evaluate(() => { A.sfx('nope'); A.sfx(); A.sfx('coin', null); A.playMusic('zzz'); A.setVolumes({ music: 'x', sfx: 2 }); A.setVolumes(); A.setMusicSpeed('abc'); A.setMusicSpeed(1.25); A.setMusicSpeed(1); });
  console.log('vols', await page.evaluate(() => A.getVolumes()));
  console.log('trackReport warnings', Object.entries(rep).filter(([, v]) => v.warnings.length).map(([k, v]) => k + ':' + v.warnings.join(';')));
  ok(Object.values(rep).every((v) => v.warnings.length === 0 && v.bars >= 8), 'notation warnings');
  console.log('page errors:', await page.evaluate(() => window.errors));
  ok((await page.evaluate(() => window.errors)).length === 0, 'page errors');
  await page.evaluate(() => A.stopMusic());

  // --- environment without AudioContext
  const p2 = await browser.newPage();
  await p2.evaluateOnNewDocument(() => { delete window.AudioContext; delete window.webkitAudioContext; });
  await p2.goto('http://127.0.0.1:49551/tests/audio-test.html', { waitUntil: 'load' });
  const noac = await p2.evaluate(() => { const r = [A.initAudio(), A.resumeAudio(), A.sfx('coin'), A.playMusic('frost'), A.audioState(), A.pauseMusic(), A.unpauseMusic(), A.stopMusic(), A.setMusicSpeed(1.2), A.setVolumes({ muted: true }), A.getVolumes()]; return { r, err: window.errors }; });
  console.log('no AudioContext:', JSON.stringify(noac));
  ok(noac.r[0] === false && noac.err.length === 0, 'no-AC safe');
  console.log('\nconsole warnings/errors:', logs);
} catch (e) {
  failed++; console.log('EXCEPTION', e);
} finally {
  if (browser) await browser.close();
  server.close();
}
console.log(failed ? `\n${failed} FAILURES` : '\nALL OK');
process.exit(failed ? 1 : 0);
