// Render an AST as typeset HTML (fractions, exponents, radicals, big operators...).
// All text is escaped; the output is safe for {@html}.

import { GREEK, CONSTS } from './names.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function nameHTML(name) {
  let base = name, sub = null;
  const k = name.indexOf('_');
  if (k > 0) { base = name.slice(0, k); sub = name.slice(k + 1); }
  let h;
  if (base === 'inf') h = '<span class="mc">∞</span>';
  else if (base === 'pi' || base === 'tau') h = `<span class="mc">${GREEK[base]}</span>`;
  else if (base === 'e' && !sub) h = '<span class="mc">e</span>';
  else if (GREEK[base]) h = `<span class="mv">${GREEK[base]}</span>`;
  else h = `<span class="mv">${esc(base)}</span>`;
  if (sub) h += `<sub class="ms">${esc(sub)}</sub>`;
  return h;
}

const REL_SYM = { '=': '=', '<': '&lt;', '>': '&gt;', '<=': '≤', '>=': '≥' };
const FN_DISPLAY = { asin: 'sin⁻¹', acos: 'cos⁻¹', atan: 'tan⁻¹', factorial: 'fact', length: 'length' };

function stripParen(n) { while (n && n.t === 'paren' && !n.brace) n = n.a; return n; }
const isTall = (h) => /class="m(f|sq|big|pw|d)"/.test(h);

function R(n) {
  switch (n.t) {
    case 'num': return `<span class="mn">${esc(n.s ?? String(n.v))}</span>`;
    case 'var': return nameHTML(n.name);
    case 'neg': return `<span class="mo">−</span>${R(n.a)}`;
    case 'paren': {
      if (n.brace) return R(n.a);
      const inner = R(n.a);
      const big = isTall(inner) ? ' big' : '';
      return `<span class="mp${big}">(</span>${inner}<span class="mp${big}">)</span>`;
    }
    case 'bin': return bin(n);
    case 'fact': return `${R(n.a)}<span class="mo">!</span>`;
    case 'deg': return `${R(n.a)}<span class="mc">°</span>`;
    case 'dot': return `${R(n.a)}<span class="mo">.</span>${nameHTML(n.k)}`;
    case 'tuple': return `<span class="mp">(</span>${n.items.map(R).join('<span class="mo">, </span>')}<span class="mp">)</span>`;
    case 'list': return `<span class="mp">[</span>${n.items.map(R).join('<span class="mo">, </span>')}<span class="mp">]</span>`;
    case 'range': return `<span class="mp">[</span>${R(n.start)}${n.next ? '<span class="mo">, </span>' + R(n.next) : ''}<span class="mo"> … </span>${R(n.end)}<span class="mp">]</span>`;
    case 'index': return `${R(n.a)}<span class="mp">[</span>${R(n.i)}<span class="mp">]</span>`;
    case 'rel': {
      let out = R(n.args[0]);
      n.ops.forEach((op, i) => { out += `<span class="mr">${REL_SYM[op]}</span>${R(n.args[i + 1])}`; });
      return out;
    }
    case 'tilde': return `${R(n.a)}<span class="mr">∼</span>${R(n.b)}`;
    case 'pw': {
      const rows = n.branches.map((b) => `<span class="mrow">${R(b.c)}<span class="mo">:</span>${R(b.v)}</span>`);
      if (n.other) rows.push(`<span class="mrow">${R(n.other)}</span>`);
      return `<span class="mpw"><span class="mbr">{</span><span class="mrows">${rows.join('')}</span></span>`;
    }
    case 'deriv': return `<span class="mf md"><span class="mfn1">d</span><span class="mfd1">d${nameHTML(n.v)}</span></span>${R(n.body)}`;
    case 'call': return call(n);
    default: return '';
  }
}

function bin(n) {
  const { op } = n;
  if (op === '/') {
    return `<span class="mf"><span class="mfn1">${R(stripParen(n.a))}</span><span class="mfd1">${R(stripParen(n.b))}</span></span>`;
  }
  if (op === '^') {
    return `${R(n.a)}<sup class="mx">${R(stripParen(n.b))}</sup>`;
  }
  if (op === '*') {
    if (n.imp) return `${R(n.a)}${R(n.b)}`;
    return `${R(n.a)}<span class="mo">·</span>${R(n.b)}`;
  }
  if (op === '-') return `${R(n.a)}<span class="mo bo">−</span>${R(n.b)}`;
  return `${R(n.a)}<span class="mo bo">${op}</span>${R(n.b)}`;
}

function fnName(n) {
  const disp = FN_DISPLAY[n.name] || n.name;
  const cls = n.user ? 'mv' : 'mfn';
  let h = `<span class="${cls}">${n.user ? nameHTMLPlain(n.name) : esc(disp)}</span>`;
  if (n.primes) h += `<span class="mpr">${'′'.repeat(n.primes)}</span>`;
  if (n.pow) h += `<sup class="mx">${R(stripParen(n.pow))}</sup>`;
  return h;
}
function nameHTMLPlain(name) {
  const k = name.indexOf('_');
  if (k > 0) return `${esc(name.slice(0, k))}<sub class="ms">${esc(name.slice(k + 1))}</sub>`;
  return esc(name);
}

function call(n) {
  const a = n.args;
  const nm = n.name;
  if (n.bars) return `<span class="mp">|</span>${R(a[0])}<span class="mp">|</span>`;
  if (nm === 'sqrt' && a.length === 1 && !n.pow) {
    return `<span class="msq"><span class="msqs">√</span><span class="msqb">${R(stripParen(a[0]))}</span></span>`;
  }
  if (nm === 'nthroot' && a.length === 2) {
    return `<span class="msq"><sup class="msqn">${R(stripParen(a[1]))}</sup><span class="msqs">√</span><span class="msqb">${R(stripParen(a[0]))}</span></span>`;
  }
  if (nm === 'cbrt' && a.length === 1) {
    return `<span class="msq"><sup class="msqn">3</sup><span class="msqs">√</span><span class="msqb">${R(stripParen(a[0]))}</span></span>`;
  }
  if ((nm === 'sum' || nm === 'prod') && a.length === 4 && a[0].t === 'var') {
    const sym = nm === 'sum' ? '∑' : '∏';
    return `<span class="mbig"><span class="mlim">${R(a[2])}</span><span class="msym">${sym}</span><span class="mlim">${R(a[0])}<span class="mr">=</span>${R(a[1])}</span></span>${R(a[3])}`;
  }
  if (nm === 'int' && a.length >= 3) {
    const v = a[3] && a[3].t === 'var' ? a[3].name : 'x';
    return `<span class="mbig mint"><span class="mlim">${R(a[1])}</span><span class="msym">∫</span><span class="mlim">${R(a[0])}</span></span>${R(a[2])}<span class="mv"> d</span>${nameHTML(v)}`;
  }
  if (nm === 'deriv' && a.length >= 2) {
    return `<span class="mf md"><span class="mfn1">d</span><span class="mfd1">d${R(a[1])}</span></span>${R(a[0])}`;
  }
  if (n.logBase && a.length === 2) {
    return `<span class="mfn">log</span><sub class="ms">${R(a[1])}</sub><span class="mp">(</span>${R(a[0])}<span class="mp">)</span>`;
  }
  const args = a.map((x) => R(x)).join('<span class="mo">, </span>');
  const inner = args;
  const big = isTall(inner) ? ' big' : '';
  return `${fnName(n)}<span class="mp${big}">(</span>${inner}<span class="mp${big}">)</span>`;
}

export function toHTML(stmt) {
  if (!stmt) return '';
  let h = R(stmt.body);
  for (const r of stmt.restrict || []) {
    h += `<span class="mrs"><span class="mbr2">{</span>${R(r)}<span class="mbr2">}</span></span>`;
  }
  return h;
}

export function nameToHTML(name) { return nameHTML(name); }
export { esc };
export const isConst = (n) => n in CONSTS;
