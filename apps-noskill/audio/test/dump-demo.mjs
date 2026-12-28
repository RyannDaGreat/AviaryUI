// Usage: node test/dump-demo.mjs <id> [--sr=44100] [--out=/tmp/demo-<id>.wav] [--unmute]
// Renders the mix of a demo to a 16-bit stereo WAV and prints a text summary (levels, spectrogram, labels).
import fs from 'node:fs';
import { DEMOS } from '../src/lib/demos/index.js';
import { mixdown, writeWav, db, peak, rms, envelopeDb, asciiSpectrogram, centroid } from './analysis.mjs';

const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] ?? d;
if (!id || !DEMOS.find((d) => d.id === id)) {
  console.error('usage: node test/dump-demo.mjs <' + DEMOS.map((d) => d.id).join('|') + '> [--sr=44100] [--out=file.wav] [--unmute]');
  process.exit(1);
}
const sr = Number(opt('sr', 44100));
const out = opt('out', `/tmp/demo-${id}.wav`);
const demo = DEMOS.find((d) => d.id === id);
const t0 = performance.now();
const spec = await demo.build(sr, { progress: () => {} });
console.log(`${demo.title}: built in ${(performance.now() - t0).toFixed(0)} ms`);

if (args.includes('--unmute')) for (const t of spec.tracks) t.mute = false;
const [L, R] = mixdown(spec, sr);
writeWav(out, [L, R], sr, fs);
console.log(`wrote ${out}  (${(L.length / sr).toFixed(2)} s, peak ${db(Math.max(peak(L), peak(R))).toFixed(1)} dBFS, rms ${db(rms(L)).toFixed(1)} dBFS)`);

console.log('\nTracks / clips');
for (const t of spec.tracks) {
  console.log(`- ${t.name} [view=${t.view} gain=${t.gainDb}dB pan=${t.pan}${t.mute ? ' MUTED' : ''}${t.solo ? ' SOLO' : ''}]`);
  for (const c of t.clips) {
    const ch = c.channels[0];
    console.log(`    ${c.name.padEnd(28)} ${c.start.toFixed(2).padStart(6)} s  len ${(ch.length / sr).toFixed(2).padStart(5)} s  ${c.channels.length}ch  peak ${db(peak(ch)).toFixed(1).padStart(6)}  rms ${db(rms(ch)).toFixed(1).padStart(6)}  centroid ${centroid(ch, sr, 0, ch.length).toFixed(0)} Hz${c.env ? '  env×' + c.env.length : ''}${c.fadeOut ? '  fadeOut ' + c.fadeOut : ''}`);
  }
}
console.log('\nLabels');
for (const l of spec.labels) console.log(`  ${l.start.toFixed(2).padStart(6)} - ${l.end.toFixed(2).padStart(6)}  ${l.text}`);
if (spec.selection) console.log(`selection ${spec.selection.start.toFixed(2)} - ${spec.selection.end.toFixed(2)} on track ${spec.selectTrack}`);
console.log('\nNotes');
for (const n of spec.notes) console.log('  * ' + n);
console.log('\nMix level per 0.5 s (dB RMS)');
console.log(envelopeDb(L, sr, 0.5).map((x) => x.toFixed(0)).join(' '));
console.log('\nSpectrogram of the mix (rows: log frequency Hz, columns: time)');
console.log(asciiSpectrogram(L, sr, { cols: 110, rows: 14, fmax: 14000 }));
