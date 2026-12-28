// Pure transcript helpers: paragraphs, cues, exports, find/replace and word editing.
// A word is { id, t, s, e, b?, spk? }  (b = paragraph starts here, spk = speaker label of that paragraph)

let _id = 1;
export const newId = () => _id++;

export function makeWords(raw) {
  return raw.map((w) => ({ id: newId(), t: w.t, s: w.s, e: w.e, ...(w.b ? { b: true } : {}), ...(w.spk ? { spk: w.spk } : {}) }));
}

export function serializeWords(words) {
  return words.map((w) => {
    const o = { t: w.t, s: w.s, e: w.e };
    if (w.b) o.b = 1;
    if (w.spk) o.spk = w.spk;
    return o;
  });
}

export function deserializeWords(raw) {
  return makeWords(raw.map((w) => ({ ...w, b: !!w.b })));
}

const SENT_END = /[.!?…。！？]["')\]”’»]*$/;
export const isSentenceEnd = (t) => SENT_END.test(t);

/** Insert paragraph breaks into a freshly recognised word list. */
export function paragraphize(words) {
  let count = 0;
  return words.map((w, i) => {
    const prev = words[i - 1];
    let b = i === 0;
    if (prev) {
      const gap = w.s - prev.e;
      if (isSentenceEnd(prev.t) && (gap > 0.9 || count >= 38)) b = true;
      else if (gap > 2.0) b = true;
      else if (count >= 90 && isSentenceEnd(prev.t)) b = true;
    }
    if (b) count = 0;
    count++;
    return { ...w, b: b || undefined, spk: b ? w.spk : undefined };
  });
}

export function groupParas(words) {
  const paras = [];
  let cur = null;
  for (let i = 0; i < words.length; i++) {
    if (i === 0 || words[i].b) {
      cur = { from: i, to: i + 1, spk: words[i].spk || '', s: words[i].s, e: words[i].e };
      paras.push(cur);
    } else {
      cur.to = i + 1;
      cur.e = words[i].e;
    }
  }
  return paras;
}

export function fmtClock(t, ms = false) {
  if (!isFinite(t) || t < 0) t = 0;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const base = h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  if (!ms) return base;
  return base + '.' + String(Math.floor((t % 1) * 1000)).padStart(3, '0');
}

function stamp(t, sep) {
  t = Math.max(0, t);
  const ms = Math.round(t * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  const p = (n, l = 2) => String(n).padStart(l, '0');
  return `${p(h)}:${p(m)}:${p(s)}${sep}${p(r, 3)}`;
}

/** Binary search: index of the word being spoken at time t (or -1). */
export function wordAt(words, t, grace = 0.35) {
  let lo = 0, hi = words.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid].s <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (ans < 0) return -1;
  const nextS = words[ans + 1] ? words[ans + 1].s : Infinity;
  if (t <= Math.max(words[ans].e, Math.min(nextS, words[ans].e + grace))) return ans;
  return -1;
}

/* ---------------- cues (subtitles) ---------------- */

function wrapLines(text, maxLine) {
  if (text.length <= maxLine) return text;
  const mid = text.length / 2;
  let best = -1, bestD = Infinity;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ') {
      const d = Math.abs(i - mid);
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  if (best < 0) return text;
  return text.slice(0, best) + '\n' + text.slice(best + 1);
}

export function buildCues(words, { maxLine = 42, maxLines = 2, maxDur = 6.5 } = {}) {
  const cues = [];
  let cur = null;
  const flush = () => {
    if (!cur) return;
    cur.text = wrapLines(cur.words.map((w) => w.t).join(' '), maxLine);
    cues.push(cur);
    cur = null;
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (cur) {
      const chars = cur.words.reduce((n, x) => n + x.t.length + 1, 0) + w.t.length;
      const prev = cur.words[cur.words.length - 1];
      const brk =
        w.b ||
        chars > maxLine * maxLines ||
        w.e - cur.s > maxDur ||
        w.s - prev.e > 1.2 ||
        (isSentenceEnd(prev.t) && chars > maxLine * 0.6) ||
        (/[,;:]$/.test(prev.t) && chars > maxLine * 1.4);
      if (brk) flush();
    }
    if (!cur) cur = { s: w.s, e: w.e, spk: w.b ? w.spk || '' : '', words: [] };
    cur.words.push(w);
    cur.e = w.e;
  }
  flush();
  // keep cues from overlapping / zero length
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    if (c.e - c.s < 0.4) c.e = c.s + 0.4;
    const n = cues[i + 1];
    if (n && c.e > n.s) c.e = Math.max(c.s + 0.1, n.s - 0.01);
  }
  // carry the speaker over to following cues of the same paragraph
  let lastSpk = '';
  for (const c of cues) {
    if (c.spk) lastSpk = c.spk;
    else c.spk = lastSpk;
  }
  return cues;
}

export function toSRT(cues, { speakers = true } = {}) {
  return (
    cues
      .map((c, i) => `${i + 1}\n${stamp(c.s, ',')} --> ${stamp(c.e, ',')}\n${speakers && c.spk ? c.spk + ': ' : ''}${c.text}\n`)
      .join('\n')
  );
}

export function toVTT(cues, { speakers = true, title = '' } = {}) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    'WEBVTT' + (title ? ' - ' + title.replace(/[\r\n]/g, ' ') : '') + '\n\n' +
    cues
      .map((c, i) => `${i + 1}\n${stamp(c.s, '.')} --> ${stamp(c.e, '.')}\n${speakers && c.spk ? `<v ${c.spk.replace(/[<>&]/g, '')}>` : ''}${esc(c.text)}\n`)
      .join('\n')
  );
}

export function toTXT(words, { timestamps = false, speakers = true } = {}) {
  return (
    groupParas(words)
      .map((p) => {
        const text = words.slice(p.from, p.to).map((w) => w.t).join(' ');
        const head = (timestamps ? `[${fmtClock(p.s)}] ` : '') + (speakers && p.spk ? `${p.spk}: ` : '');
        return head + text;
      })
      .join('\n\n') + '\n'
  );
}

export function toJSONExport(doc, words) {
  const paras = groupParas(words);
  return JSON.stringify(
    {
      format: 'penguin-transcribe/transcript',
      version: 1,
      title: doc.title,
      language: doc.language || null,
      duration: doc.duration || null,
      model: doc.model || null,
      text: words.map((w) => w.t).join(' '),
      segments: paras.map((p, i) => ({
        id: i,
        start: p.s,
        end: p.e,
        speaker: p.spk || null,
        text: words.slice(p.from, p.to).map((w) => w.t).join(' '),
        words: words.slice(p.from, p.to).map((w) => ({ word: w.t, start: w.s, end: w.e })),
      })),
    },
    null,
    2
  );
}

/* ---------------- word edits (all return new arrays) ---------------- */

function tokenize(text) {
  return text.trim().split(/\s+/).filter(Boolean);
}

/** Spread `tokens` over [s,e] proportionally to their length. */
function spread(tokens, s, e) {
  const weights = tokens.map((t) => t.length + 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let at = s;
  return tokens.map((t, i) => {
    const d = ((e - s) * weights[i]) / total;
    const o = { t, s: +at.toFixed(3), e: +(at + d).toFixed(3) };
    at += d;
    return o;
  });
}

/** Replace words[i0..i1] (inclusive) with new text, preserving timing as well as possible. */
export function replaceSpan(words, i0, i1, text) {
  const tokens = tokenize(text);
  const old = words.slice(i0, i1 + 1);
  const first = old[0];
  let repl;
  if (!tokens.length) repl = [];
  else if (tokens.length === old.length) repl = tokens.map((t, k) => ({ id: old[k].id, t, s: old[k].s, e: old[k].e, b: old[k].b, spk: old[k].spk }));
  else {
    const sp = spread(tokens, first.s, old[old.length - 1].e);
    repl = sp.map((w, k) => ({ id: k === 0 ? first.id : newId(), ...w }));
  }
  if (repl.length) {
    repl[0] = { ...repl[0], b: first.b, spk: first.spk };
    for (let k = 1; k < repl.length; k++) if (tokens.length !== old.length) { delete repl[k].b; delete repl[k].spk; }
  } else if (first.b && words[i1 + 1]) {
    // removing a paragraph-first word: pass the break on
    const nx = words[i1 + 1];
    return [...words.slice(0, i0), { ...nx, b: true, spk: first.spk }, ...words.slice(i1 + 2)];
  }
  return [...words.slice(0, i0), ...repl, ...words.slice(i1 + 1)];
}

export function editWord(words, i, text) {
  return replaceSpan(words, i, i, text);
}

export function deleteWord(words, i) {
  return replaceSpan(words, i, i, '');
}

/** Split word i at caret; returns { words, rightIndex }. */
export function splitWordAt(words, i, caret) {
  const w = words[i];
  const left = w.t.slice(0, caret).trim();
  const right = w.t.slice(caret).trim();
  if (!left && !right) return { words, rightIndex: i };
  const dur = w.e - w.s;
  const frac = left && right ? left.length / (left.length + right.length) : left ? 1 : 0;
  const mid = +(w.s + dur * frac).toFixed(3);
  const a = { ...w, t: left || w.t, e: left ? mid : w.e };
  const bW = { id: newId(), t: right, s: right ? mid : w.e, e: w.e };
  if (!left) return { words: words.map((x, k) => (k === i ? { ...w, t: right } : x)), rightIndex: i };
  if (!right) {
    // brand-new empty word after (typing continuation)
    const nw = { id: newId(), t: '', s: w.e, e: w.e };
    return { words: [...words.slice(0, i), a, nw, ...words.slice(i + 1)], rightIndex: i + 1 };
  }
  return { words: [...words.slice(0, i), a, bW, ...words.slice(i + 1)], rightIndex: i + 1 };
}

/** Merge word i into word i-1. Returns { words, index, caret } */
export function mergeWithPrev(words, i) {
  if (i <= 0) return null;
  const p = words[i - 1], w = words[i];
  const merged = { ...p, t: p.t + w.t, e: Math.max(p.e, w.e) };
  return { words: [...words.slice(0, i - 1), merged, ...words.slice(i + 1)], index: i - 1, caret: p.t.length };
}

export function insertWordAfter(words, i, text = '') {
  const w = words[i];
  const nx = words[i + 1];
  const s0 = w ? w.e : 0;
  const e0 = nx ? Math.max(s0, Math.min(nx.s, s0 + 0.3)) : s0 + 0.3;
  const nw = { id: newId(), t: text, s: s0, e: e0 };
  return { words: [...words.slice(0, i + 1), nw, ...words.slice(i + 1)], index: i + 1 };
}

export function toggleBreak(words, i) {
  if (i <= 0) return words;
  const w = words[i];
  const nb = !w.b;
  return words.map((x, k) => {
    if (k !== i) return x;
    const o = { ...x };
    if (nb) { o.b = true; } else { delete o.b; delete o.spk; }
    return o;
  });
}

export function setSpeaker(words, paraStart, name) {
  return words.map((w, k) => {
    if (k !== paraStart) return w;
    const o = { ...w };
    if (name) o.spk = name; else delete o.spk;
    return o;
  });
}

export function renameSpeaker(words, from, to) {
  return words.map((w) => (w.b && w.spk === from ? { ...w, spk: to || undefined } : w));
}

/* ---------------- find / replace ---------------- */

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildRegex(query, { matchCase = false, wholeWord = false, regex = false } = {}) {
  if (!query) return null;
  let src = regex ? query : escapeRe(query);
  if (wholeWord) src = `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`;
  try {
    return new RegExp(src, 'gu' + (matchCase ? '' : 'i'));
  } catch {
    return null;
  }
}

/** Returns matches as { i0, i1, from, to } (word index range, char offsets in the paragraph text). */
export function findMatches(words, query, opts = {}) {
  const re = buildRegex(query, opts);
  if (!re) return { matches: [], error: query && opts.regex ? 'Invalid pattern' : '' };
  const matches = [];
  const paras = groupParas(words);
  for (const p of paras) {
    let text = '';
    const starts = [];
    for (let i = p.from; i < p.to; i++) {
      if (i > p.from) text += ' ';
      starts.push(text.length);
      text += words[i].t;
    }
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      const from = m.index, to = m.index + m[0].length;
      let a = 0;
      while (a + 1 < starts.length && starts[a + 1] <= from) a++;
      let b = a;
      while (b + 1 < starts.length && starts[b + 1] < to) b++;
      matches.push({ i0: p.from + a, i1: p.from + b, from: from - starts[a], to: to - starts[b], pre: text.slice(starts[a], from), post: text.slice(to, starts[b] + words[p.from + b].t.length), m: m[0] });
    }
  }
  return { matches, error: '' };
}

/** Replace the given matches (sorted) in one pass. */
export function replaceMatches(words, matches, replacement, opts = {}) {
  const re = opts.regex ? buildRegex(opts.query, opts) : null;
  let out = words;
  for (let k = matches.length - 1; k >= 0; k--) {
    const m = matches[k];
    const rep = re ? m.m.replace(new RegExp(re.source, re.flags.replace('g', '')), replacement) : replacement;
    out = replaceSpan(out, m.i0, m.i1, m.pre + rep + m.post);
  }
  return out;
}
