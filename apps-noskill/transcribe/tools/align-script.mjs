// Replace the recognised text of a demo with the known script text, keeping Whisper's word timings
// (aligned by edit distance). Used for the French demo where the base model garbles proper nouns.
// usage: node tools/align-script.mjs <demo-id>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const id = process.argv[2];
const jf = path.join(here, '..', 'public', 'demos', id + '.json');
const demo = JSON.parse(readFileSync(jf, 'utf8'));
const script = readFileSync(path.join(here, '..', 'demo-src', id + '.txt'), 'utf8')
  .split('\n').filter(Boolean).map((l) => l.replace(/^[A-Z]:\s/, '')).join(' ');
const S = script.replace(/\s+([!?;:])/g, '$1').split(/\s+/).filter(Boolean);
const A = demo.words;
const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
const sim = (a, b) => {
  a = norm(a); b = norm(b);
  if (a === b) return 0;
  // cheap char-level distance for substitutions
  const n = a.length, m = b.length;
  if (!n || !m) return 1;
  const d = Array.from({ length: n + 1 }, (_, i) => [i, ...Array(m).fill(0)]);
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[n][m] / Math.max(n, m);
};
// DP alignment (script rows x asr cols)
const n = S.length, m = A.length;
const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
const B = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
for (let i = 1; i <= n; i++) { D[i][0] = i; B[i][0] = 1; }
for (let j = 1; j <= m; j++) { D[0][j] = j; B[0][j] = 2; }
for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
  const sub = D[i - 1][j - 1] + sim(S[i - 1], A[j - 1].t) * 1.2;
  const del = D[i - 1][j] + 1; // script word has no counterpart
  const ins = D[i][j - 1] + 0.9; // extra asr word
  const best = Math.min(sub, del, ins);
  D[i][j] = best;
  B[i][j] = best === sub ? 0 : best === del ? 1 : 2;
}
const map = Array(n).fill(null);
for (let i = n, j = m; i > 0 || j > 0;) {
  const b = B[i][j];
  if (i > 0 && j > 0 && b === 0) { map[i - 1] = A[j - 1]; i--; j--; }
  else if (i > 0 && (b === 1 || j === 0)) { i--; }
  else j--;
}
// interpolate timings for script words without a partner
const words = S.map((t, i) => ({ t, s: map[i]?.s, e: map[i]?.e }));
for (let i = 0; i < n; i++) {
  if (words[i].s != null) continue;
  let a = i - 1; while (a >= 0 && words[a].s == null) a--;
  let b = i; while (b < n && words[b].s == null) b++;
  const t0 = a >= 0 ? words[a].e : A[0].s;
  const t1 = b < n ? words[b].s : A[m - 1].e;
  const k = b - a - 1;
  for (let q = 0; q < k; q++) {
    words[a + 1 + q].s = +(t0 + ((t1 - t0) * q) / k).toFixed(2);
    words[a + 1 + q].e = +(t0 + ((t1 - t0) * (q + 1)) / k).toFixed(2);
  }
}
for (let i = 0; i < n; i++) { if (words[i].e < words[i].s) words[i].e = words[i].s + 0.1; if (i && words[i].s < words[i - 1].s) words[i].s = words[i - 1].s; }
// paragraphs: one per sentence group of ~2
let count = 0;
words.forEach((w, i) => {
  const prev = words[i - 1];
  let b = i === 0;
  if (prev && /[.!?]$/.test(prev.t) && count >= 18) b = true;
  if (b) { w.b = 1; count = 0; }
  count++;
});
demo.words = words;
demo.aligned = 'script';
writeFileSync(jf, JSON.stringify(demo));
console.log(id, words.length, 'words aligned to the script;', words.filter((w, i) => map[i]).length, 'matched');
