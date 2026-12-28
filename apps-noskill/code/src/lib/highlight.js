// Tiny dependency-free syntax highlighters. Each returns an HTML string whose
// text content equals the input exactly (so it can sit under a textarea).

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (cls, s) => (s ? `<span class="t-${cls}">${esc(s)}</span>` : '');

const JS_KEYWORDS = new Set(
  ('break case catch class const continue debugger default delete do else export extends finally for ' +
    'function if import in instanceof let new of return super switch this throw try typeof var void while ' +
    'with yield async await static get set').split(' ')
);
const JS_LITERALS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);

export function languageOf(name) {
  const m = /\.([a-z0-9]+)$/i.exec(name || '');
  const ext = m ? m[1].toLowerCase() : '';
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'css') return 'css';
  if (ext === 'js' || ext === 'mjs') return 'js';
  if (ext === 'json') return 'json';
  if (ext === 'md') return 'md';
  return 'text';
}

const JS_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\[\s\S])*`?)|(\b0[xX][0-9a-fA-F]+\b|\b\d[\d_]*\.?\d*(?:[eE][+-]?\d+)?\b)|([A-Za-z_$][\w$]*)|([\s\S])/g;

export function highlightJS(src) {
  let out = '';
  let prevSig = ''; // last significant token text, for regex detection
  JS_RE.lastIndex = 0;
  let m;
  while ((m = JS_RE.exec(src))) {
    if (m[1] !== undefined) out += span('comment', m[1]);
    else if (m[2] !== undefined) {
      out += span('string', m[2]);
      prevSig = '"';
    } else if (m[3] !== undefined) {
      out += span('number', m[3]);
      prevSig = '0';
    } else if (m[4] !== undefined) {
      const w = m[4];
      const next = src.charAt(JS_RE.lastIndex);
      if (JS_KEYWORDS.has(w)) out += span('keyword', w);
      else if (JS_LITERALS.has(w)) out += span('literal', w);
      else if (next === '(') out += span('func', w);
      else if (/^[A-Z]/.test(w)) out += span('type', w);
      else out += esc(w);
      prevSig = w;
    } else {
      const ch = m[5];
      // simple regex literal detection
      if (ch === '/' && /^(|[({,=:[!&|?;+\-*%<>~^]|return|typeof)$/.test(prevSig)) {
        const rest = src.slice(JS_RE.lastIndex);
        const rm = /^(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/.exec(rest);
        if (rm) {
          out += span('regex', '/' + rm[0]);
          JS_RE.lastIndex += rm[0].length;
          prevSig = '0';
          continue;
        }
      }
      if (/[{}()[\];,.<>+\-*/%=!&|?:^~]/.test(ch)) out += span('punct', ch);
      else out += esc(ch);
      if (!/\s/.test(ch)) prevSig = ch;
    }
  }
  return out;
}

export function highlightCSS(src) {
  let out = '';
  let depth = 0;
  let inValue = false;
  const re =
    /(\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(@[\w-]+)|(#[0-9a-fA-F]{3,8}\b)|(-?\d*\.?\d+(?:px|em|rem|%|vh|vw|vmin|vmax|s|ms|deg|fr|ch|turn)?\b)|([A-Za-z_-][\w-]*)|([\s\S])/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[1] !== undefined) out += span('comment', m[1]);
    else if (m[2] !== undefined) out += span('string', m[2]);
    else if (m[3] !== undefined) out += span('keyword', m[3]);
    else if (m[4] !== undefined) out += depth > 0 ? span('number', m[4]) : span('type', m[4]);
    else if (m[5] !== undefined) out += depth > 0 && inValue ? span('number', m[5]) : esc(m[5]);
    else if (m[6] !== undefined) {
      const w = m[6];
      const next = src.slice(re.lastIndex).match(/^\s*(.)/);
      if (depth > 0 && !inValue && next && next[1] === ':') out += span('prop', w);
      else if (depth > 0 && inValue) out += next && next[1] === '(' ? span('func', w) : span('literal', w);
      else if (depth === 0) out += span('type', w);
      else out += span('type', w);
    } else {
      const ch = m[7];
      if (ch === '{') {
        depth++;
        inValue = false;
      } else if (ch === '}') {
        depth = Math.max(0, depth - 1);
        inValue = false;
      } else if (ch === ':' && depth > 0 && !inValue) inValue = true;
      else if (ch === ';') inValue = false;
      out += /[{}();:,]/.test(ch) ? span('punct', ch) : esc(ch);
    }
  }
  return out;
}

function highlightTag(tag) {
  // tag like <div class="x" id=y> (already complete text)
  const m = /^(<\/?)([A-Za-z][\w:-]*)([\s\S]*?)(\/?>?)$/.exec(tag);
  if (!m) return esc(tag);
  let out = span('punct', m[1]) + span('tag', m[2]);
  const attrRe = /(\s+)|([^\s=/>"']+)|(=)|("[^"]*"?|'[^']*'?)|([\s\S])/g;
  let a;
  let afterEq = false;
  while ((a = attrRe.exec(m[3]))) {
    if (a[1] !== undefined) out += esc(a[1]);
    else if (a[2] !== undefined) {
      out += afterEq ? span('string', a[2]) : span('attr', a[2]);
      afterEq = false;
    } else if (a[3] !== undefined) {
      out += span('punct', '=');
      afterEq = true;
    } else if (a[4] !== undefined) {
      out += span('string', a[4]);
      afterEq = false;
    } else out += esc(a[5]);
  }
  return out + span('punct', m[4]);
}

export function highlightHTML(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt === -1) {
      out += esc(src.slice(i));
      break;
    }
    out += esc(src.slice(i, lt));
    if (src.startsWith('<!--', lt)) {
      let end = src.indexOf('-->', lt + 4);
      end = end === -1 ? n : end + 3;
      out += span('comment', src.slice(lt, end));
      i = end;
      continue;
    }
    // find tag end honoring quotes
    let j = lt + 1;
    let q = '';
    while (j < n) {
      const c = src[j];
      if (q) {
        if (c === q) q = '';
      } else if (c === '"' || c === "'") q = c;
      else if (c === '>') break;
      j++;
    }
    const tagEnd = Math.min(n, j + 1);
    const tag = src.slice(lt, tagEnd);
    if (!/^<[!/]?[A-Za-z]/.test(tag)) {
      out += esc('<');
      i = lt + 1;
      continue;
    }
    if (tag.startsWith('<!')) out += span('comment', tag);
    else out += highlightTag(tag);
    i = tagEnd;
    const raw = /^<(script|style)\b/i.exec(tag);
    if (raw && !tag.endsWith('/>')) {
      const closeRe = new RegExp('</' + raw[1] + '\\s*>', 'i');
      const rest = src.slice(i);
      const cm = closeRe.exec(rest);
      const bodyEnd = cm ? i + cm.index : n;
      const body = src.slice(i, bodyEnd);
      out += raw[1].toLowerCase() === 'script' ? highlightJS(body) : highlightCSS(body);
      i = bodyEnd;
    }
  }
  return out;
}

export function highlightJSON(src) {
  return src.replace(
    /("(?:[^"\\\n]|\\.)*"?)(\s*:)?|(-?\d+\.?\d*(?:[eE][+-]?\d+)?)|(\btrue\b|\bfalse\b|\bnull\b)|([\s\S])/g,
    (_, str, colon, num, lit, other) => {
      if (str !== undefined) return (colon ? span('prop', str) : span('string', str)) + esc(colon || '');
      if (num !== undefined) return span('number', num);
      if (lit !== undefined) return span('literal', lit);
      return esc(other);
    }
  );
}

export function highlight(lang, src) {
  switch (lang) {
    case 'js':
      return highlightJS(src);
    case 'css':
      return highlightCSS(src);
    case 'html':
      return highlightHTML(src);
    case 'json':
      return highlightJSON(src);
    default:
      return esc(src);
  }
}
