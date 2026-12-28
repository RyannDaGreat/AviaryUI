// Node helper: transcribe audio files with the same core used in the browser worker.
// usage: node tools/node-asr.mjs <model:tiny|base> <out.json|-> <audio files...>
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { configureEnv, loadTranscriber, transcribePcm, detectLanguage } from '../src/lib/asr-core.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const [model, outPath, ...files] = process.argv.slice(2);
configureEnv({ modelBase: path.join(here, '..', 'public', 'models') + '/', node: true });

function decode(file) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}

const t = await loadTranscriber({ model, device: 'cpu', sessionOptions: { intraOpNumThreads: 8 } });
const results = {};
for (const f of files) {
  const pcm = decode(f);
  const t0 = Date.now();
  const langs = await detectLanguage(t, pcm);
  console.error(path.basename(f), 'lang', JSON.stringify(langs.slice(0, 3).map((l) => [l.code, +l.p.toFixed(3)])));
  const r = await transcribePcm(t, pcm, { language: langs[0].code, onWindow: (w, i) => console.error(' window', i.index + 1, '/', i.count, w.length, 'words') });
  console.error(' took', Date.now() - t0, 'ms');
  results[path.basename(f)] = { language: langs[0].code, langProbs: langs, duration: pcm.length / 16000, words: r.words };
}
if (outPath !== '-') writeFileSync(outPath, JSON.stringify(results));
else console.log(JSON.stringify(results, null, 1).slice(0, 3000));
