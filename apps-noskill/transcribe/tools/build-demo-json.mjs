// Turn node-asr.mjs output into public/demos/<id>.json (paragraphs, speakers).
// usage: node tools/build-demo-json.mjs <asr-results.json> <model>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeWords, paragraphize, serializeWords } from '../src/lib/transcript.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const [resFile, model = 'base'] = process.argv.slice(2);
const res = JSON.parse(readFileSync(resFile, 'utf8'));
const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

for (const [file, r] of Object.entries(res)) {
  const id = file.replace(/\.[^.]+$/, '');
  let words = paragraphize(makeWords(r.words));
  const script = path.join(here, '..', 'demo-src', id + '.txt');
  const speakers = {};
  if (existsSync(script)) {
    const lines = readFileSync(script, 'utf8').split('\n').filter((l) => /^[A-Z]:\s/.test(l));
    const labels = [...new Set(lines.map((l) => l[0]))];
    if (labels.length > 1) {
      const names = JSON.parse(readFileSync(path.join(here, '..', 'demo-src', id + '.speakers.json'), 'utf8'));
      const toks = words.map((w) => norm(w.t));
      let cursor = 0;
      words = words.map((w) => ({ ...w, b: undefined, spk: undefined }));
      lines.forEach((l, li) => {
        const want = l.slice(3).split(/\s+/).map(norm).filter(Boolean).slice(0, 3);
        let at = -1;
        for (const need of [want.length, Math.min(2, want.length)]) {
          for (let i = cursor; i < toks.length - 1 && at < 0; i++) {
            let hit = 0;
            for (let k = 0; k < want.length; k++) if (toks[i + k] === want[k]) hit++;
            if (hit >= need) at = i;
          }
          if (at >= 0) break;
        }
        if (at < 0) { console.error('turn not found', li, l.slice(0, 40)); return; }
        words[at].b = true;
        words[at].spk = names[l[0]];
        cursor = at + 1;
      });
      if (!words[0].b) { words[0].b = true; words[0].spk = names[lines[0][0]]; }
      // inside a turn, still break long runs at sentence ends
      let count = 0;
      words = words.map((w, i) => {
        if (w.b) count = 0;
        count++;
        return w;
      });
    }
  }
  const out = {
    title: id,
    language: r.language,
    langs: r.langProbs.map((l) => ({ code: l.code, p: +l.p.toFixed(4) })),
    model,
    duration: +r.duration.toFixed(2),
    words: serializeWords(words),
  };
  writeFileSync(path.join(here, '..', 'public', 'demos', id + '.json'), JSON.stringify(out));
  console.log(id, out.words.length, 'words', out.language, out.duration + 's');
}
