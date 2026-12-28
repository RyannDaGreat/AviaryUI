// Lua tokenizer -> highlighted HTML (one <span> per token class).
import { API_NAMES, CONST_NAMES } from './apidocs.js';

const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'for', 'function', 'goto', 'if', 'in', 'local', 'not', 'or', 'repeat', 'return', 'then', 'until', 'while']);
const LITERALS = new Set(['true', 'false', 'nil']);
const LIBS = new Set(['math', 'string', 'table', 'os', 'self']);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function highlight(src) {
  let out = '';
  const n = src.length;
  let i = 0;
  const emit = (cls, s) => { out += cls ? `<span class="t-${cls}">${esc(s)}</span>` : esc(s); };
  let prevSig = ''; // previous significant token text (to detect function names)
  while (i < n) {
    const c = src[i];
    // comments
    if (c === '-' && src[i + 1] === '-') {
      let j = i + 2;
      const m = /^\[(=*)\[/.exec(src.slice(j, j + 12));
      if (m) {
        const close = ']' + m[1] + ']';
        const e = src.indexOf(close, j + m[0].length);
        j = e < 0 ? n : e + close.length;
      } else {
        while (j < n && src[j] !== '\n') j++;
      }
      emit('com', src.slice(i, j)); i = j; continue;
    }
    // strings
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      if (src[j] === c) j++;
      emit('str', src.slice(i, j)); i = j; prevSig = 'str'; continue;
    }
    if (c === '[') {
      const m = /^\[(=*)\[/.exec(src.slice(i, i + 12));
      if (m) {
        const close = ']' + m[1] + ']';
        const e = src.indexOf(close, i + m[0].length);
        const j = e < 0 ? n : e + close.length;
        emit('str', src.slice(i, j)); i = j; continue;
      }
    }
    // numbers
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      const m = /^(0[xX][0-9a-fA-F]+|\d*\.?\d+(?:[eE][+-]?\d+)?)/.exec(src.slice(i, i + 40));
      const s = m ? m[0] : c;
      emit('num', s); i += s.length; prevSig = 'num'; continue;
    }
    // identifiers
    if (/[A-Za-z_]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
      const w = src.slice(i, j);
      let cls = '';
      if (KEYWORDS.has(w)) cls = 'kw';
      else if (LITERALS.has(w)) cls = 'lit';
      else if (prevSig === 'function') cls = 'fn';
      else if (prevSig === '.' || prevSig === ':') cls = '';
      else if (API_NAMES.has(w)) cls = 'api';
      else if (CONST_NAMES.has(w)) cls = 'const';
      else if (LIBS.has(w)) cls = 'lib';
      else {
        let k = j; while (k < n && (src[k] === ' ')) k++;
        if (src[k] === '(') cls = 'call';
      }
      emit(cls, w); i = j; prevSig = w; continue;
    }
    if (c === '\n' || c === ' ' || c === '\t') { out += c; i++; continue; }
    // operators / punctuation
    emit(/[{}()\[\]]/.test(c) ? 'br' : 'op', c); prevSig = c; i++;
  }
  return out;
}
