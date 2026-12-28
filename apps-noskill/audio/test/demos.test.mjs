// Run: node test/demos.test.mjs
import { DEMOS } from '../src/lib/demos/index.js';
import { mixdown, peak, rms, db, avgSpectrum, bandLevel, centroid, powerCentroid } from './analysis.mjs';

const SR = 44100;
let failures = 0;
let checks = 0;
const ok = (cond, msg) => {
  checks++;
  if (!cond) { failures++; console.error('  FAIL: ' + msg); }
};
const log = (...a) => console.log('  ', ...a);

function validateSpec(spec, sr, id) {
  ok(typeof spec.name === 'string' && spec.name.length > 0, `${id}: name`);
  ok(Array.isArray(spec.notes) && spec.notes.length >= 4 && spec.notes.length <= 8 && spec.notes.every((n) => typeof n === 'string' && n.length > 10), `${id}: 4-8 notes`);
  ok(Array.isArray(spec.tracks) && spec.tracks.length >= 2, `${id}: tracks`);
  let dur = 0;
  spec.tracks.forEach((t, ti) => {
    const tag = `${id}/${t.name}`;
    ok(typeof t.name === 'string' && t.name, `${tag}: track name`);
    ok(Number.isInteger(t.color) && t.color >= 0 && t.color <= 7, `${tag}: colour 0..7`);
    ok(Number.isFinite(t.gainDb) && Math.abs(t.gainDb) <= 24, `${tag}: gainDb`);
    ok(Number.isFinite(t.pan) && t.pan >= -1 && t.pan <= 1, `${tag}: pan`);
    ok(['wave', 'spec', 'multi'].includes(t.view), `${tag}: view`);
    ok(t.height === undefined || (t.height >= 40 && t.height <= 400), `${tag}: height`);
    ok(t.clips.length >= 1, `${tag}: has clips`);
    for (const c of t.clips) {
      const ct = `${tag}/${c.name}`;
      ok(typeof c.name === 'string', `${ct}: clip name`);
      ok(Number.isFinite(c.start) && c.start >= 0, `${ct}: start`);
      ok(c.channels.length === 1 || c.channels.length === 2, `${ct}: 1 or 2 channels`);
      ok(c.channels.every((ch) => ch instanceof Float32Array), `${ct}: Float32Array`);
      ok(c.channels.every((ch) => ch.length === c.channels[0].length) && c.channels[0].length > sr * 0.05, `${ct}: equal, non-trivial lengths`);
      let bad = 0, pk = 0;
      for (const ch of c.channels) for (let i = 0; i < ch.length; i++) { const v = ch[i]; if (!Number.isFinite(v)) bad++; else if (Math.abs(v) > pk) pk = Math.abs(v); }
      ok(bad === 0, `${ct}: no NaN/Infinity (${bad})`);
      ok(pk < 1 && pk > 0.005, `${ct}: clip peak sane (${pk.toFixed(3)})`);
      const len = c.channels[0].length / sr;
      ok(c.gain === undefined || (c.gain > 0 && c.gain <= 2), `${ct}: gain`);
      ok((c.fadeIn || 0) >= 0 && (c.fadeOut || 0) >= 0 && (c.fadeIn || 0) + (c.fadeOut || 0) <= len + 1e-6, `${ct}: fades fit`);
      if (c.env) {
        ok(c.env.every((p, i) => Number.isFinite(p.t) && p.g >= 0 && p.g <= 2 && (i === 0 || p.t > c.env[i - 1].t)), `${ct}: env sorted, 0..2`);
        ok(c.env[0].t >= 0 && c.env[c.env.length - 1].t <= len + 1e-6, `${ct}: env within clip`);
      }
      // no hard clicks at clip boundaries (unless covered by an explicit fade)
      const first = Math.abs(c.channels[0][0]) , last = Math.abs(c.channels[0][c.channels[0].length - 1]);
      ok(first < 0.05 || (c.fadeIn || 0) > 0 || c.start === 0 || id === 'beat', `${ct}: start edge click (${first.toFixed(3)})`);
      ok(last < 0.02 || (c.fadeOut || 0) > 0, `${ct}: end edge click (${last.toFixed(3)})`);
      dur = Math.max(dur, c.start + len);
    }
  });
  ok(Array.isArray(spec.labels) && spec.labels.length >= 3, `${id}: labels`);
  for (const l of spec.labels) {
    ok(typeof l.text === 'string' && l.text.length > 0 && l.start >= 0 && l.end >= l.start && l.end <= dur + 1e-6, `${id}: label in range "${l.text}" ${l.start}-${l.end}`);
  }
  if (spec.selection) ok(spec.selection.start >= 0 && spec.selection.end > spec.selection.start && spec.selection.end <= dur, `${id}: selection`);
  if (spec.selectTrack !== undefined) ok(Number.isInteger(spec.selectTrack) && spec.selectTrack >= 0 && spec.selectTrack < spec.tracks.length, `${id}: selectTrack`);
  return dur;
}

const built = {};
for (const demo of DEMOS) {
  console.log(`\n== ${demo.id} (${demo.title})`);
  ok(demo.id && demo.title && demo.tagline && demo.description, `${demo.id}: metadata`);
  ok(['mic', 'wave', 'broom'].includes(demo.icon), `${demo.id}: icon`);
  let prog = 0, calls = 0;
  const t0 = performance.now();
  const spec = await demo.build(SR, { progress: (p) => { ok(p >= prog - 1e-9 && p <= 1 + 1e-9, 'progress monotonic 0..1'); prog = p; calls++; } });
  const ms = performance.now() - t0;
  log(`build ${ms.toFixed(0)} ms, progress calls ${calls}`);
  ok(ms < 3000, `${demo.id}: build under 3 s (${ms.toFixed(0)} ms)`);
  built[demo.id] = spec;
  const dur = validateSpec(spec, SR, demo.id);
  const [L, R] = mixdown(spec, SR);
  const pk = Math.max(peak(L), peak(R));
  log(`duration ${dur.toFixed(2)} s, mix peak ${db(pk).toFixed(2)} dBFS, rms ${db(Math.max(rms(L), rms(R))).toFixed(1)} dBFS`);
  ok(pk < 0.95, `${demo.id}: peak below 0 dBFS with margin`);
  ok(pk > 0.35, `${demo.id}: not too quiet`);
  ok(db(rms(L)) > -34, `${demo.id}: loudness sensible`);
  // peak must stay safe if the host applies a different pan law (mono at 0 dB per side)
  let pk2 = 0;
  for (const t of spec.tracks) if (!t.mute) for (const c of t.clips) if (c.channels.length === 1) pk2 = Math.max(pk2, peak(c.channels[0]));
  ok(pk2 < 1, `${demo.id}: mono clips below full scale`);
  const clipped = (() => { let n = 0; for (let i = 0; i < L.length; i++) if (Math.abs(L[i]) >= 0.999 || Math.abs(R[i]) >= 0.999) n++; return n; })();
  ok(clipped === 0, `${demo.id}: no clipped mix samples`);
}

// ---------------------------------------------------------------- determinism
{
  const demo = DEMOS.find((d) => d.id === 'noisy');
  const a = (await demo.build(SR)).tracks[0].clips[0].channels[0];
  const b = (await demo.build(SR)).tracks[0].clips[0].channels[0];
  let same = a.length === b.length;
  for (let i = 0; same && i < a.length; i += 97) if (a[i] !== b[i]) same = false;
  ok(same, 'noisy: deterministic output');
}

// ---------------------------------------------------------------- podcast specifics
{
  console.log('\n== podcast specifics');
  const spec = built.podcast;
  const dur = 28.8;
  const names = spec.tracks.map((t) => t.name);
  ok(['Host voice', 'Music bed', 'Jingle stinger', 'Sound FX'].every((n) => names.includes(n)), 'podcast: required tracks');
  const host = spec.tracks.find((t) => t.name === 'Host voice');
  const music = spec.tracks.find((t) => t.name === 'Music bed');
  const sting = spec.tracks.find((t) => t.name === 'Jingle stinger');
  const fx = spec.tracks.find((t) => t.name === 'Sound FX');
  const mc = music.clips[0];
  ok(host.clips[0].channels.length === 1, 'podcast: host is mono');
  ok(music.clips[0].channels.length === 2, 'podcast: music is stereo');
  ok(sting.clips.length >= 2 && sting.clips[0].start < 0.5 && sting.clips[1].start > dur - 9, 'podcast: stinger at start and near the end');
  ok(fx.clips.length >= 1 && fx.clips[0].channels.length === 2, 'podcast: sound FX riser');
  ok(mc.fadeOut >= 2, 'podcast: music fade out');
  ok(dur > 26 && dur < 31 && Math.abs(host.clips[0].channels[0].length / SR - dur) < 1, 'podcast: ~28 s');
  // host: silent during the 4-bar intro, active afterwards, speech-band energy and pitch in male range
  const h = host.clips[0].channels[0];
  ok(db(rms(h, 0, 9 * SR)) < -60, 'podcast: voice silent in intro');
  const labelHost = spec.labels.filter((l) => /^Host/.test(l.text));
  ok(labelHost.length === 3, 'podcast: 3 host phrases labelled');
  let vsum = 0;
  for (const l of labelHost) {
    const r = db(rms(h, l.start * SR, l.end * SR));
    vsum += r;
    ok(r > -24 && r < -8, `podcast: phrase level "${l.text}" ${r.toFixed(1)} dB`);
    const c = centroid(h, SR, l.start * SR, l.end * SR);
    ok(c > 700 && c < 3500, `podcast: speech spectral centroid ${c.toFixed(0)} Hz`);
    const sp = avgSpectrum(h, SR, l.start * SR, l.end * SR, 4096);
    const lo = bandLevel(sp, 100, 1000), hi = bandLevel(sp, 8000, 16000);
    ok(lo > 8 * hi, `podcast: voice energy concentrated below 1 kHz`);
  }
  // f0 of the voiced parts by autocorrelation
  {
    const l = labelHost[0];
    const w = 2048, f0s = [];
    for (let p = Math.round(l.start * SR); p + w < l.end * SR; p += 4410) {
      let e = 0; for (let i = 0; i < w; i++) e += h[p + i] ** 2;
      let best = 0, bl = 0;
      for (let lag = Math.floor(SR / 300); lag < SR / 70; lag++) { let s = 0; for (let i = 0; i + lag < w; i++) s += h[p + i] * h[p + i + lag]; if (s > best) { best = s; bl = lag; } }
      if (best / (e + 1e-12) > 0.55) f0s.push(SR / bl);
    }
    const mn = Math.min(...f0s), mx = Math.max(...f0s);
    log(`host f0 range ${mn.toFixed(0)}-${mx.toFixed(0)} Hz (${f0s.length} voiced frames)`);
    ok(f0s.length > 8 && mn > 70 && mx < 220 && mx / mn > 1.25, 'podcast: pitch contour in male range with prosody movement');
  }
  // ducking envelope: ~-15 dB during speech, up before/after
  const env = mc.env;
  ok(env && env.length >= 8, 'podcast: music has volume envelope');
  const gAt = (t) => { for (let i = 1; i < env.length; i++) if (t <= env[i].t) { const a = env[i - 1], b = env[i]; return a.g + ((b.g - a.g) * (t - a.t)) / (b.t - a.t); } return env[env.length - 1].g; };
  for (const l of labelHost) {
    const g = db(gAt((l.start + l.end) / 2));
    ok(g < -13 && g > -17, `podcast: ducked ${g.toFixed(1)} dB under "${l.text}"`);
  }
  ok(gAt(3) === 1 && gAt(25) === 1, 'podcast: music at full level in intro and outro');
  // smooth ramps (>= 0.3 s between different gain levels)
  let minRamp = 9;
  for (let i = 1; i < env.length; i++) if (Math.abs(env[i].g - env[i - 1].g) > 0.05) minRamp = Math.min(minRamp, env[i].t - env[i - 1].t);
  ok(minRamp >= 0.3, `podcast: ramps are smooth (min ${minRamp.toFixed(2)} s)`);
  // music is steady: bar-level RMS of the music bed at full level should not wobble wildly
  const m = mc.channels[0];
  const bar = 2.4;
  const bars = [];
  for (let b = 4; b < 12; b++) bars.push(db(rms(m, b * bar * SR, (b + 1) * bar * SR)));
  log('music bar rms dB: ' + bars.map((x) => x.toFixed(1)).join(' '));
  ok(Math.max(...bars) - Math.min(...bars) < 4, 'podcast: music loudness steady bar to bar');
  // tempo: kick-band envelope autocorrelation peaks at the beat period (0.6 s = 100 BPM)
  {
    const lowp = new Float32Array(m.length);
    let y = 0; const a = 1 - Math.exp(-2 * Math.PI * 120 / SR);
    for (let i = 0; i < m.length; i++) { y += a * (m[i] - y); lowp[i] = y * y; }
    const hop = 441, fr = [];
    for (let p = Math.round(9.6 * SR); p + hop < 21 * SR; p += hop) { let s = 0; for (let i = 0; i < hop; i++) s += lowp[p + i]; fr.push(s); }
    const mean = fr.reduce((a, b) => a + b, 0) / fr.length;
    const x = fr.map((v) => v - mean);
    const ac = (lag) => { let s = 0; for (let i = 0; i + lag < x.length; i++) s += x[i] * x[i + lag]; return s; };
    const beat = Math.round(0.6 / 0.01), barLag = beat * 4;
    ok(ac(barLag) > ac(Math.round(barLag * 0.5 + 3)) && ac(barLag) > 0, 'podcast: strong bar periodicity at 100 BPM (2.4 s)');
  }
  // fraction of music (low-mid) vs voice during speech
  const [L] = mixdown(spec, SR);
  const mixVoiceSection = db(rms(L, 10 * SR, 12 * SR));
  log(`mix level during phrase 1: ${mixVoiceSection.toFixed(1)} dB; voice avg ${(vsum / 3).toFixed(1)} dB`);
}

// ---------------------------------------------------------------- noisy specifics
{
  console.log('\n== noisy specifics');
  const spec = built.noisy;
  const take = spec.tracks[0].clips[0].channels[0];
  const ref = spec.tracks[1];
  ok(spec.tracks[0].clips[0].channels.length === 1, 'noisy: mono');
  ok(ref.name === 'Reference (clean)' && ref.mute === true, 'noisy: muted clean reference track');
  ok(Math.abs(take.length / SR - 16) < 1, 'noisy: ~16 s');
  const refc = ref.clips[0].channels[0];
  ok(refc.length === take.length, 'noisy: reference aligned');
  ok(spec.selectTrack === 0 && spec.selection.start <= 0.1 && Math.abs(spec.selection.end - 1.8) < 0.05, 'noisy: selection is the noise-only region');
  ok(spec.labels.some((l) => /Noise only/.test(l.text) && l.start === 0 && Math.abs(l.end - 1.8) < 0.05), 'noisy: noise-only label');
  for (const t of ['Phrase 1', 'Hum', 'Click']) ok(spec.labels.some((l) => l.text.startsWith(t)), `noisy: label ${t}`);
  const noiseRms = rms(take, 0.1 * SR, 1.7 * SR);
  const phrase = spec.labels.find((l) => l.text === 'Phrase 1');
  const speechRms = rms(take, phrase.start * SR, phrase.end * SR);
  const snr = db(speechRms) - db(noiseRms);
  log(`noise-only ${db(noiseRms).toFixed(1)} dB, phrase 1 ${db(speechRms).toFixed(1)} dB, ratio ${snr.toFixed(1)} dB`);
  ok(snr > 12 && snr < 26, 'noisy: speech clearly above the noise floor (~20 dB)');
  // clean reference is quiet in the noise-only region and similar in speech
  ok(db(rms(refc, 0, 1.7 * SR)) < -70, 'noisy: reference has silence in the noise-only region');
  const sp = avgSpectrum(take, SR, 0.1 * SR, 1.7 * SR, 16384);
  const local = (f) => {
    const k = Math.round(f / sp.binHz);
    let med = []; for (let j = k - 40; j <= k + 40; j++) if (Math.abs(j - k) > 6) med.push(sp.mag[j]);
    med.sort((a, b) => a - b);
    let pk = 0; for (let j = k - 2; j <= k + 2; j++) pk = Math.max(pk, sp.mag[j]);
    return pk / med[Math.floor(med.length / 2)];
  };
  for (const f of [60, 120, 180, 240]) {
    const r = local(f);
    log(`hum ${f} Hz: ${db(r).toFixed(1)} dB above local floor`);
    ok(r > 3, `noisy: hum at ${f} Hz present in noise-only region (ratio ${r.toFixed(1)})`);
  }
  ok(local(60) > local(50) * 3 && local(60) > local(70) * 3, 'noisy: hum is mains-frequency specific (60 Hz, not 50/70)');
  // hiss: broadband content above 6 kHz in the noise-only region
  const hiss = bandLevel(sp, 6000, 16000);
  ok(hiss > 1e-5, 'noisy: broadband hiss present');
  // rumble: low-frequency energy below 40 Hz
  ok(bandLevel(sp, 10, 40) > bandLevel(sp, 3000, 4000) * 0.5, 'noisy: rumble below 40 Hz');
  // soft clipping: many samples near the plateau at the labelled clip region
  const cl = spec.labels.find((l) => l.text === 'Clipping');
  let mx = 0; for (let i = Math.round(cl.start * SR); i < cl.end * SR; i++) mx = Math.max(mx, Math.abs(take[i]));
  let near = 0; for (let i = Math.round(cl.start * SR); i < cl.end * SR; i++) if (Math.abs(take[i]) > mx * 0.93) near++;
  let refMx = 0; for (let i = Math.round(cl.start * SR); i < cl.end * SR; i++) refMx = Math.max(refMx, Math.abs(refc[i]));
  log(`clip region: peak ${mx.toFixed(3)}, ${near} samples within 7% of the peak (clean reference peak ${refMx.toFixed(3)})`);
  ok(near > 120, 'noisy: flat-topped (clipped) peaks present');
  // clicks and pops are visible as short outliers: sample-to-sample jump
  for (const l of spec.labels.filter((x) => /^Click/.test(x.text))) {
    let jump = 0; for (let i = Math.round(l.start * SR) - 2; i < l.start * SR + 40; i++) jump = Math.max(jump, Math.abs(take[i + 1] - take[i]));
    ok(jump > 0.1, `noisy: click at ${l.start.toFixed(2)} s is audible (jump ${jump.toFixed(2)})`);
  }
  for (const l of spec.labels.filter((x) => /^Pop/.test(x.text))) {
    const a = rms(take, l.start * SR, (l.start + 0.05) * SR), b = rms(refc, l.start * SR, (l.start + 0.05) * SR);
    ok(a > 1.2 * b, `noisy: pop at ${l.start.toFixed(2)} s adds energy`);
  }
  const c = centroid(refc, SR, 2.2 * SR, 4.5 * SR);
  ok(c > 600 && c < 4200, `noisy: reference speech centroid ${c.toFixed(0)} Hz`);
  // pitch of the second voice is higher than the host
  {
    const w = 2048, f0s = [];
    for (let p = Math.round(phrase.start * SR); p + w < phrase.end * SR; p += 4410) {
      let e = 0; for (let i = 0; i < w; i++) e += refc[p + i] ** 2;
      let best = 0, bl = 0;
      for (let lag = Math.floor(SR / 400); lag < SR / 100; lag++) { let s = 0; for (let i = 0; i + lag < w; i++) s += refc[p + i] * refc[p + i + lag]; if (s > best) { best = s; bl = lag; } }
      if (best / (e + 1e-12) > 0.55) f0s.push(SR / bl);
    }
    const mean = f0s.reduce((a, b) => a + b, 0) / f0s.length;
    log(`second voice mean f0 ${mean.toFixed(0)} Hz`);
    ok(f0s.length > 5 && mean > 150 && mean < 280, 'noisy: second voice has a higher pitch');
  }
}

// ---------------------------------------------------------------- sound design specifics
{
  console.log('\n== sounddesign specifics');
  const spec = built.sounddesign;
  const names = spec.tracks.map((t) => t.name);
  ok(['Laser sweep', 'Impact boom', 'Engine drone', 'Glitch bells', 'Riser'].every((n) => names.includes(n)), 'sd: required tracks');
  ok(spec.tracks.filter((t) => t.view !== 'wave').length >= 3, 'sd: spectrogram views used');
  ok(spec.tracks.every((t) => t.clips.every((c) => c.channels.length === 2)), 'sd: all stereo');
  for (const w of ['Laser', 'Boom', 'Riser', 'Drop']) ok(spec.labels.some((l) => l.text.startsWith(w)), `sd: label ${w}`);
  const boom = spec.tracks.find((t) => t.name === 'Impact boom').clips[0];
  const b = boom.channels[0];
  const sp0 = avgSpectrum(b, SR, 0.05 * SR, 0.45 * SR, 8192);
  let lowE = 0, highE = 0;
  for (let k = 0; k < sp0.mag.length; k++) { const f = k * sp0.binHz; if (f < 200) lowE += sp0.mag[k] ** 2; else if (f > 2000) highE += sp0.mag[k] ** 2; }
  ok(lowE > highE, 'sd: boom dominated by low frequencies');
  const tail = db(rms(b, 2.5 * SR, 3.5 * SR)), body = db(rms(b, 0, 0.5 * SR));
  log(`boom body ${body.toFixed(1)} dB, tail @2.5-3.5 s ${tail.toFixed(1)} dB`);
  ok(tail < body - 12 && tail > body - 60, 'sd: boom has a long decaying tail');
  // laser: instantaneous brightness falls over time (downward chirp)
  const laser = spec.tracks.find((t) => t.name === 'Laser sweep').clips[1].channels[0];
  const c1 = centroid(laser, SR, 0.02 * SR, 0.25 * SR, 2048), c2 = centroid(laser, SR, 0.7 * SR, 1.1 * SR, 2048);
  log(`laser centroid ${c1.toFixed(0)} -> ${c2.toFixed(0)} Hz`);
  ok(c1 > c2 * 1.5, 'sd: laser sweep falls in frequency');
  // laser panning moves: left/right balance changes along the sweep
  const lc = spec.tracks.find((t) => t.name === 'Laser sweep').clips[1].channels;
  const bal = (a, b2) => db(rms(lc[0], a * SR, b2 * SR)) - db(rms(lc[1], a * SR, b2 * SR));
  log(`laser L-R balance early ${bal(0.02, 0.2).toFixed(1)} dB, late ${bal(0.8, 1.2).toFixed(1)} dB`);
  ok(bal(0.02, 0.2) < -3 && bal(0.8, 1.2) > 3, 'sd: laser pans right to left');
  // riser gets brighter and louder
  const riser = spec.tracks.find((t) => t.name === 'Riser').clips[0].channels[0];
  log(`riser centroid ${powerCentroid(riser, SR, 0.2 * SR, 0.9 * SR).toFixed(0)} -> ${powerCentroid(riser, SR, 3.2 * SR, 3.9 * SR).toFixed(0)}`);
  ok(powerCentroid(riser, SR, 3.2 * SR, 3.9 * SR) > powerCentroid(riser, SR, 0.2 * SR, 0.9 * SR) * 1.5, 'sd: riser rises in brightness');
  ok(rms(riser, 3.2 * SR, 3.9 * SR) > rms(riser, 0.2 * SR, 0.9 * SR) * 4, 'sd: riser rises in level');
  // time-shift candidates: riser peak is later than the Drop label
  const dropL = spec.labels.find((l) => l.text === 'Drop');
  const rc = spec.tracks.find((t) => t.name === 'Riser').clips[0];
  ok(rc.start + rc.channels[0].length / SR - 0 > dropL.start && Math.abs(rc.start + 4 - dropL.start) > 0.05, 'sd: riser deliberately offset from Drop');
  const eng = spec.tracks.find((t) => t.name === 'Engine drone').clips[0];
  ok(eng.fadeIn > 1 && eng.fadeOut > 1, 'sd: engine fades');
  const ec = centroid(eng.channels[0], SR, 2 * SR, 6 * SR, 4096);
  log(`engine centroid ${ec.toFixed(0)} Hz`);
  ok(ec < 1200, 'sd: engine is low and dark');
  // stereo width of bells: decorrelated channels
  const bells = spec.tracks.find((t) => t.name === 'Glitch bells').clips[0].channels;
  let sLR = 0, sLL = 0, sRR = 0;
  for (let i = 0; i < bells[0].length; i++) { sLR += bells[0][i] * bells[1][i]; sLL += bells[0][i] ** 2; sRR += bells[1][i] ** 2; }
  const corr = sLR / Math.sqrt(sLL * sRR);
  log(`bells L/R correlation ${corr.toFixed(2)}`);
  ok(corr < 0.8, 'sd: bells wide stereo');
}

// ---------------------------------------------------------------- beat specifics
{
  console.log('\n== beat specifics');
  const spec = built.beat;
  const BAR = 2.0;
  ok(spec.tracks.length >= 4, 'beat: several tracks');
  ok(spec.tracks.reduce((n, t) => n + t.clips.length, 0) >= 10, 'beat: many short clips');
  for (const t of spec.tracks) for (const c of t.clips) ok(Math.abs(c.start / BAR - Math.round(c.start / BAR)) < 1e-9, `beat: ${c.name} on the bar grid`);
  // tempo: kick onsets in drum track at multiples of an eighth/sixteenth (0.125 s)
  const d = spec.tracks[0].clips[1].channels[0]; // Groove 2
  const lowp = new Float32Array(d.length);
  { let y = 0; const a = 1 - Math.exp(-2 * Math.PI * 150 / SR); for (let i = 0; i < d.length; i++) { y += a * (d[i] - y); lowp[i] = Math.abs(y); } }
  const onsets = [];
  const env = new Float32Array(lowp.length);
  { let e = 0; for (let i = 0; i < lowp.length; i++) { e = Math.max(lowp[i], e * 0.9995); env[i] = e; } }
  const back = Math.round(0.04 * SR);
  for (let i = 1; i < env.length; i++) {
    if (env[i] > 0.05 && (i < back || env[i - back] < 0.45 * env[i]) && (!onsets.length || i / SR - onsets[onsets.length - 1] > 0.1)) onsets.push(i / SR);
  }
  const dev = onsets.map((t) => Math.abs(t / 0.125 - Math.round(t / 0.125)) * 0.125);
  log(`kick onsets: ${onsets.slice(0, 8).map((x) => x.toFixed(3)).join(' ')} (max grid deviation ${(Math.max(...dev) * 1000).toFixed(1)} ms)`);
  ok(onsets.length >= 6 && Math.max(...dev) < 0.004, 'beat: kicks sit on the 16th-note grid');
}

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) { console.error(`${failures} FAILED`); process.exit(1); }
