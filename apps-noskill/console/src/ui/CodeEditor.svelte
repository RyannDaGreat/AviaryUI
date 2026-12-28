<script>
  import { onMount, tick } from 'svelte';
  import { app } from '../lib/app.svelte.js';
  import { highlight } from '../lib/highlight.js';
  import { API, GROUPS, SIGS, CONSTANTS } from '../lib/apidocs.js';
  import { CODE_LIMIT } from '../lib/spec.js';
  import { checkSyntax } from '../lib/machine.js';

  const LH = 20, PAD = 8;
  let ta, hl, gut, measure;
  let cw = $state(7.8);
  let caret = $state({ line: 0, col: 0 });
  let scroll = $state({ x: 0, y: 0 });
  let ac = $state({ open: false, items: [], sel: 0, x: 0, y: 0, word: '' });
  let find = $state({ open: false, q: '', r: '', idx: -1, count: 0, mark: null, matchCase: false });
  let apiQuery = $state('');
  let findInput = $state();

  const html = $derived.by(() => { app.rev.code; app.rev.cart; return highlight(app.cart.code) + '\n'; });
  const lineCount = $derived.by(() => { app.rev.code; app.rev.cart; return app.cart.code.split('\n').length; });
  let syntax = $state(null);
  let lintT = 0;
  $effect(() => {
    app.rev.code; app.rev.cart;
    const code = app.cart.code;
    clearTimeout(lintT);
    lintT = setTimeout(() => { try { syntax = checkSyntax(code); } catch (e) { syntax = null; } }, 350);
  });
  const errLine = $derived(app.error && app.error.line ? app.error.line : syntax ? syntax.line : 0);

  // ---------- undo history (own stack so programmatic edits are undoable) ----------
  let hist = [];
  let hi = 0;
  let lastT = 0;
  function snap() { return { v: ta.value, s: ta.selectionStart, e: ta.selectionEnd }; }
  function resetHist() { if (!ta) return; hist = [snap()]; hi = 0; lastT = 0; }
  function pushHist(force) {
    const now = performance.now();
    const st = snap();
    if (hist[hi] && hist[hi].v === st.v) { hist[hi] = st; return; }
    if (!force && now - lastT < 700 && hi === hist.length - 1 && hi > 0) hist[hi] = st;
    else { hist.length = hi + 1; hist.push(st); hi++; if (hist.length > 400) { hist.shift(); hi--; } }
    lastT = now;
  }
  function applySnap(st) {
    ta.value = st.v; ta.setSelectionRange(st.s, st.e);
    commit(false);
  }
  const api = {
    undo() { if (hi <= 0) return false; hi--; applySnap(hist[hi]); lastT = 0; return true; },
    redo() { if (hi >= hist.length - 1) return false; hi++; applySnap(hist[hi]); lastT = 0; return true; },
    reset() { resetHist(); },
    get canUndo() { return hi > 0; },
    get canRedo() { return hi < hist.length - 1; },
  };

  function commit(record = true, force = false) {
    app.cart.code = ta.value;
    if (app.error && !app.running) app.error = null;
    app.touch('code');
    if (record) pushHist(force);
    updateCaret();
  }
  function updateCaret() {
    if (!ta) return;
    const p = ta.selectionStart;
    const before = ta.value.slice(0, p);
    const line = before.split('\n').length - 1;
    const col = p - (before.lastIndexOf('\n') + 1);
    caret = { line, col };
  }
  function replaceRange(a, b, text, selA = a + text.length, selB = selA, force = true) {
    const st = ta.scrollTop, sl = ta.scrollLeft;
    ta.value = ta.value.slice(0, a) + text + ta.value.slice(b);
    ta.setSelectionRange(selA, selB);
    ta.scrollTop = st; ta.scrollLeft = sl;
    commit(true, force);
  }

  // ---------- sync from the cart (load / external changes) ----------
  $effect(() => {
    app.rev.cart; app.rev.code; const code = app.cart.code;
    if (ta && ta.value !== code) { ta.value = code; updateCaret(); }
  });
  $effect(() => { app.rev.cart; if (ta) resetHist(); });

  function onscroll() {
    scroll = { x: ta.scrollLeft, y: ta.scrollTop };
    if (hl) hl.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
    if (gut) gut.style.transform = `translateY(${-ta.scrollTop}px)`;
    if (ac.open) closeAc();
  }

  // ---------- helpers ----------
  const lineStart = (v, p) => v.lastIndexOf('\n', p - 1) + 1;
  const lineEnd = (v, p) => { const e = v.indexOf('\n', p); return e < 0 ? v.length : e; };
  const indentOf = (s) => /^[ \t]*/.exec(s)[0];

  function indentSelection(outdent) {
    const v = ta.value; let a = ta.selectionStart, b = ta.selectionEnd;
    const s = lineStart(v, a); const e = lineEnd(v, b > a && v[b - 1] === '\n' ? b - 1 : b);
    const block = v.slice(s, e).split('\n');
    const out = block.map((l) => (outdent ? l.replace(/^( {1,2}|\t)/, '') : '  ' + l));
    const text = out.join('\n');
    const delta0 = outdent ? out[0].length - block[0].length : 2;
    replaceRange(s, e, text, Math.max(s, a + delta0), b + (text.length - (e - s)));
  }
  function toggleComment() {
    const v = ta.value; const a = ta.selectionStart, b = ta.selectionEnd;
    const s = lineStart(v, a); const e = lineEnd(v, b > a && v[b - 1] === '\n' ? b - 1 : b);
    const block = v.slice(s, e).split('\n');
    const all = block.every((l) => /^\s*--/.test(l) || l.trim() === '');
    const out = block.map((l) => (l.trim() === '' ? l : all ? l.replace(/^(\s*)-- ?/, '$1') : l.replace(/^(\s*)/, '$1-- ')));
    const text = out.join('\n');
    replaceRange(s, e, text, s, s + text.length);
  }
  function duplicateLine() {
    const v = ta.value; const a = ta.selectionStart, b = ta.selectionEnd;
    const s = lineStart(v, a), e = lineEnd(v, b);
    const seg = v.slice(s, e);
    replaceRange(e, e, '\n' + seg, b + seg.length + 1, b + seg.length + 1 + (b - a) - (b - a));
  }
  function moveLines(dir) {
    const v = ta.value; const a = ta.selectionStart, b = ta.selectionEnd;
    const s = lineStart(v, a), e = lineEnd(v, b);
    if (dir < 0 && s === 0) return;
    if (dir > 0 && e >= v.length) return;
    const seg = v.slice(s, e);
    if (dir < 0) {
      const ps = lineStart(v, s - 1); const prev = v.slice(ps, s - 1);
      replaceRange(ps, e, seg + '\n' + prev, a - prev.length - 1, b - prev.length - 1);
    } else {
      const ne = lineEnd(v, e + 1); const next = v.slice(e + 1, ne);
      replaceRange(s, ne, next + '\n' + seg, a + next.length + 1, b + next.length + 1);
    }
  }
  const OPEN = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };

  function onkeydown(e) {
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key;
    if (ac.open) {
      if (k === 'ArrowDown') { e.preventDefault(); ac.sel = (ac.sel + 1) % ac.items.length; return; }
      if (k === 'ArrowUp') { e.preventDefault(); ac.sel = (ac.sel - 1 + ac.items.length) % ac.items.length; return; }
      if (k === 'Tab' || k === 'Enter') { e.preventDefault(); acceptAc(); return; }
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); closeAc(); return; }
    }
    if (ctrl && !e.shiftKey && k.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); if (!api.undo()) app.status = 'Nothing to undo.'; return; }
    if (ctrl && (k.toLowerCase() === 'y' || (e.shiftKey && k.toLowerCase() === 'z'))) { e.preventDefault(); e.stopPropagation(); if (!api.redo()) app.status = 'Nothing to redo.'; return; }
    if (ctrl && k === '/') { e.preventDefault(); toggleComment(); return; }
    if (ctrl && k.toLowerCase() === 'd') { e.preventDefault(); duplicateLine(); return; }
    if (ctrl && k.toLowerCase() === 'f') { e.preventDefault(); openFind(); return; }
    if (ctrl && k === ' ') { e.preventDefault(); showAc(true); return; }
    if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) { e.preventDefault(); moveLines(k === 'ArrowUp' ? -1 : 1); return; }
    if (k === 'Tab') {
      e.preventDefault();
      const a = ta.selectionStart, b = ta.selectionEnd;
      if (a !== b || e.shiftKey) indentSelection(e.shiftKey);
      else replaceRange(a, b, '  ');
      return;
    }
    if (k === 'Enter' && !ctrl) {
      e.preventDefault();
      const v = ta.value; const a = ta.selectionStart, b = ta.selectionEnd;
      const ls = lineStart(v, a);
      const lineBefore = v.slice(ls, a);
      let ind = indentOf(lineBefore);
      const stripped = lineBefore.replace(/--.*$/, '').trim();
      if (/(\bthen|\bdo|\belse|\brepeat|\bfunction\b.*\)|\{)$/.test(stripped) || /^function\b/.test(stripped) && /\)$/.test(stripped)) ind += '  ';
      const after = v.slice(b, lineEnd(v, b));
      // pressing Enter right before 'end' or '}' keeps it dedented on the next line
      if (/^\s*(end|until|else|elseif|\})/.test(after) && ind.length >= 2 && /(then|do|else|repeat|\)|\{)$/.test(stripped)) {
        const cur = a + 1 + ind.length;
        replaceRange(a, b, '\n' + ind + '\n' + ind.slice(0, -2), cur, cur);
      } else replaceRange(a, b, '\n' + ind);
      return;
    }
    if (OPEN[k] && !ctrl && !e.altKey && ta.selectionStart === ta.selectionEnd) {
      const v = ta.value; const p = ta.selectionStart; const nx = v[p] || '';
      const prev = v[p - 1] || '';
      if ((k === '"' || k === "'") && (/[A-Za-z0-9_]/.test(prev) || nx === k)) {
        if (nx === k) { e.preventDefault(); ta.setSelectionRange(p + 1, p + 1); updateCaret(); }
        return;
      }
      if (nx === '' || /[\s)\]}.,;]/.test(nx)) { e.preventDefault(); replaceRange(p, p, k + OPEN[k], p + 1, p + 1, false); return; }
    }
    if ((k === ')' || k === ']' || k === '}') && ta.value[ta.selectionStart] === k && ta.selectionStart === ta.selectionEnd) {
      e.preventDefault(); ta.setSelectionRange(ta.selectionStart + 1, ta.selectionStart + 1); updateCaret(); return;
    }
    if (k === 'Backspace' && ta.selectionStart === ta.selectionEnd) {
      const v = ta.value, p = ta.selectionStart;
      if (OPEN[v[p - 1]] === v[p] && v[p - 1] !== undefined && v[p] !== undefined) { e.preventDefault(); replaceRange(p - 1, p + 1, '', p - 1, p - 1, false); return; }
    }
  }
  function oninput() {
    commit(true, false);
    showAc(false);
  }
  function onkeyup(e) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) { updateCaret(); if (ac.open && !['ArrowUp', 'ArrowDown'].includes(e.key)) closeAc(); }
  }

  // ---------- autocomplete ----------
  const KEYWORDS = ['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while'];
  function closeAc() { ac.open = false; }
  function showAc(force) {
    const v = ta.value, p = ta.selectionStart;
    const m = /[A-Za-z_][A-Za-z0-9_]*$/.exec(v.slice(Math.max(0, p - 40), p));
    if (!m || (!force && m[0].length < 2) || /[.:]$/.test(v.slice(0, p - m[0].length))) { closeAc(); return; }
    const w = m[0], lw = w.toLowerCase();
    const seen = new Set();
    const items = [];
    const add = (name, sig, kind) => { if (seen.has(name) || name === w) return; if (name.toLowerCase().startsWith(lw)) { seen.add(name); items.push({ name, sig, kind }); } };
    for (const a of API) add(a[1], a[2], 'api');
    for (const c of CONSTANTS) add(c, 'constant', 'const');
    for (const kw of KEYWORDS) add(kw, 'keyword', 'kw');
    for (const id of new Set(v.match(/[A-Za-z_][A-Za-z0-9_]*/g) || [])) add(id, 'in this cart', 'var');
    if (!items.length) { closeAc(); return; }
    const before = v.slice(0, p - w.length);
    const line = before.split('\n').length - 1, col = before.length - (before.lastIndexOf('\n') + 1);
    ac = { open: true, items: items.slice(0, 8), sel: 0, x: PAD + 46 + col * cw - ta.scrollLeft, y: PAD + (line + 1) * LH - ta.scrollTop, word: w };
  }
  function acceptAc() {
    const it = ac.items[ac.sel]; if (!it) return;
    const p = ta.selectionStart; const w = ac.word;
    closeAc();
    replaceRange(p - w.length, p, it.name, p - w.length + it.name.length, p - w.length + it.name.length, true);
  }

  // ---------- find / replace ----------
  function openFind() {
    const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    if (sel && !sel.includes('\n')) find.q = sel;
    find.open = true;
    tick().then(() => { findInput?.focus(); findInput?.select(); });
    runFind(0);
  }
  function matches() {
    if (!find.q) return [];
    const v = find.matchCase ? ta.value : ta.value.toLowerCase();
    const q = find.matchCase ? find.q : find.q.toLowerCase();
    const out = []; let i = 0;
    while ((i = v.indexOf(q, i)) >= 0) { out.push(i); i += Math.max(1, q.length); if (out.length > 5000) break; }
    return out;
  }
  function runFind(dir = 1, fromCaret = true) {
    const ms = matches();
    find.count = ms.length;
    if (!ms.length) { find.mark = null; find.idx = -1; return; }
    const base = fromCaret ? (dir >= 0 ? ta.selectionEnd - (find.mark ? 0 : 0) : ta.selectionStart) : 0;
    let idx;
    if (dir === 0) idx = Math.max(0, ms.findIndex((m) => m >= ta.selectionStart));
    else if (dir > 0) { idx = ms.findIndex((m) => m >= (find.mark ? find.mark.pos + 1 : base)); if (idx < 0) idx = 0; }
    else { idx = -1; for (let i = ms.length - 1; i >= 0; i--) if (ms[i] < (find.mark ? find.mark.pos : base)) { idx = i; break; } if (idx < 0) idx = ms.length - 1; }
    if (idx < 0) idx = 0;
    selectMatch(ms[idx], idx);
  }
  function selectMatch(pos, idx) {
    const v = ta.value; const before = v.slice(0, pos);
    const line = before.split('\n').length - 1, col = pos - (before.lastIndexOf('\n') + 1);
    find.mark = { pos, line, col, len: find.q.length }; find.idx = idx;
    ta.setSelectionRange(pos, pos + find.q.length);
    const y = line * LH;
    if (y < ta.scrollTop + LH || y > ta.scrollTop + ta.clientHeight - LH * 3) ta.scrollTop = Math.max(0, y - ta.clientHeight / 3);
    const x = col * cw; if (x < ta.scrollLeft || x > ta.scrollLeft + ta.clientWidth - 80) ta.scrollLeft = Math.max(0, x - 100);
  }
  function replaceOne() {
    if (!find.mark) { runFind(1); return; }
    const m = find.mark;
    const cur = ta.value.slice(m.pos, m.pos + m.len);
    if ((find.matchCase ? cur : cur.toLowerCase()) === (find.matchCase ? find.q : find.q.toLowerCase())) { replaceRange(m.pos, m.pos + m.len, find.r, m.pos, m.pos + find.r.length); find.mark = { ...m, pos: m.pos + find.r.length - 1 }; }
    runFind(1);
  }
  function replaceAll() {
    const ms = matches(); if (!ms.length) return;
    let v = ta.value; let out = ''; let last = 0;
    for (const p of ms) { out += v.slice(last, p) + find.r; last = p + find.q.length; }
    out += v.slice(last);
    replaceRange(0, v.length, out, 0, 0);
    find.mark = null; find.count = 0;
    app.status = `Replaced ${ms.length} occurrence(s).`;
  }
  function findKey(e) {
    if (e.key === 'Enter') { e.preventDefault(); runFind(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); find.open = false; find.mark = null; ta.focus(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); findInput.select(); }
  }

  // ---------- jump to line (from console / errors) ----------
  $effect(() => {
    const g = app.goto;
    if (!g || !ta) return;
    const v = ta.value; let p = 0;
    for (let i = 1; i < g.line; i++) { const n = v.indexOf('\n', p); if (n < 0) break; p = n + 1; }
    const e = lineEnd(v, p);
    ta.focus(); ta.setSelectionRange(p, e);
    ta.scrollTop = Math.max(0, (g.line - 1) * LH - ta.clientHeight / 3);
    updateCaret();
  });

  // ---------- API panel ----------
  const apiFiltered = $derived.by(() => {
    const q = apiQuery.trim().toLowerCase();
    return GROUPS.map((g) => ({ g, items: API.filter((a) => a[0] === g && (!q || a[1].toLowerCase().includes(q) || a[3].toLowerCase().includes(q))) })).filter((x) => x.items.length);
  });
  function insertApi(a) {
    const [g, name, sig] = a;
    let text;
    if (g === 'Callbacks') text = `function ${name}()\n  \nend\n`;
    else text = sig.replace(/\s*\[[^\]]*\]/g, '').replace(/ \/ .*$/, '');
    const p = ta.selectionStart, q = ta.selectionEnd;
    ta.focus();
    replaceRange(p, q, text, p + text.length, p + text.length);
    app.status = sig;
  }
  const hint = $derived.by(() => {
    caret; app.rev.code;
    if (!ta) return '';
    const v = ta.value; const p = ta.selectionStart;
    const ls = lineStart(v, p); const left = v.slice(ls, p);
    const w = /([A-Za-z_][A-Za-z0-9_]*)$/.exec(left); const wr = /^[A-Za-z0-9_]*/.exec(v.slice(p))[0];
    const word = w ? w[1] + wr : '';
    if (word && SIGS[word]) return SIGS[word];
    const calls = [...left.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)];
    for (let i = calls.length - 1; i >= 0; i--) {
      const rest = left.slice(calls[i].index + calls[i][0].length);
      let depth = 0; for (const ch of rest) { if (ch === '(') depth++; else if (ch === ')') depth--; }
      if (depth >= 0 && SIGS[calls[i][1]]) return SIGS[calls[i][1]];
    }
    return '';
  });

  onMount(() => {
    const rf = () => { if (app.tab === 'code') ta?.focus(); };
    window.addEventListener('pc-refocus', rf);
    app.register('code', api);
    const r = measure.getBoundingClientRect();
    if (r.width) cw = r.width / 20;
    ta.value = app.cart.code;
    resetHist();
    updateCaret();
  });
</script>

<div class="ce">
  <div class="main">
    <div class="tools">
      <button class="btn small" onclick={() => api.undo()} title="Undo (Ctrl+Z)">↶ Undo</button>
      <button class="btn small" onclick={() => api.redo()} title="Redo (Ctrl+Y)">↷ Redo</button>
      <button class="btn small" onclick={openFind} title="Find / replace (Ctrl+F)">Find</button>
      <button class="btn small" onclick={toggleComment} title="Toggle comment (Ctrl+/)">-- Comment</button>
      <button class="btn small" onclick={() => app.exportLua()} title="Download the code as a .lua file">Export .lua</button>
      <span class="sp"></span>
      <span class="count" class:warn={app.cart.code.length > CODE_LIMIT * 0.9}>{app.cart.code.length.toLocaleString()} / {CODE_LIMIT.toLocaleString()}</span>
      <button class="btn small" class:on={app.apiOpen} onclick={() => (app.apiOpen = !app.apiOpen)} title="Show the API reference">API help</button>
    </div>
    {#if find.open}
      <div class="findbar">
        <input class="field" bind:this={findInput} bind:value={find.q} placeholder="Find" oninput={() => { find.mark = null; runFind(0); }} onkeydown={findKey} aria-label="Find" />
        <input class="field" bind:value={find.r} placeholder="Replace with" onkeydown={findKey} aria-label="Replace with" />
        <button class="btn small" onclick={() => runFind(-1)}>Prev</button>
        <button class="btn small" onclick={() => runFind(1)}>Next</button>
        <button class="btn small" onclick={replaceOne}>Replace</button>
        <button class="btn small" onclick={replaceAll}>All</button>
        <label class="mc"><input type="checkbox" bind:checked={find.matchCase} onchange={() => runFind(0)} /> Aa</label>
        <span class="fc">{find.q ? (find.count ? `${find.idx + 1}/${find.count}` : 'no matches') : ''}</span>
        <button class="btn small icon" onclick={() => { find.open = false; find.mark = null; }} aria-label="Close find">✕</button>
      </div>
    {/if}
    <div class="editor" style="--lh:{LH}px; --pad:{PAD}px">
      <div class="gutter"><div class="gin" bind:this={gut}>{#each { length: lineCount } as _, i}<div class="ln" class:cur={i === caret.line} class:err={i + 1 === errLine}>{i + 1}</div>{/each}</div></div>
      <div class="codewrap">
        {#if errLine}<div class="errbar" style="top:{PAD + (errLine - 1) * LH - scroll.y}px"></div>{/if}
        <div class="curbar" style="top:{PAD + caret.line * LH - scroll.y}px"></div>
        {#if find.open && find.mark}<div class="fmark" style="top:{PAD + find.mark.line * LH - scroll.y}px; left:{PAD + find.mark.col * cw - scroll.x}px; width:{find.mark.len * cw}px"></div>{/if}
        <pre class="hl" bind:this={hl} aria-hidden="true">{@html html}</pre>
        <textarea
          bind:this={ta}
          spellcheck="false"
          autocomplete="off"
          autocapitalize="off"
          wrap="off"
          aria-label="Lua code editor"
          oninput={oninput}
          onkeydown={onkeydown}
          onkeyup={onkeyup}
          onclick={() => { updateCaret(); closeAc(); }}
          onscroll={onscroll}
          onblur={() => setTimeout(closeAc, 120)}
        ></textarea>
        <span class="measure" bind:this={measure} aria-hidden="true">MMMMMMMMMMMMMMMMMMMM</span>
        {#if ac.open}
          <div class="ac" style="left:{Math.max(0, ac.x - 46)}px; top:{ac.y}px" role="listbox">
            {#each ac.items as it, i}
              <button class="aci" class:sel={i === ac.sel} role="option" aria-selected={i === ac.sel} onmousedown={(e) => { e.preventDefault(); ac.sel = i; acceptAc(); }}>
                <b class={'k-' + it.kind}>{it.name}</b><span>{it.sig}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
    <div class="infobar" class:err={(app.error && !app.running) || syntax}>
      {#if app.error && !app.running}
        <button class="errtxt" onclick={() => app.gotoLine(app.error.line)}>✖ line {app.error.line || '?'}: {app.error.message}</button>
      {:else if syntax}
        <button class="errtxt" onclick={() => app.gotoLine(syntax.line)}>⚠ syntax error, line {syntax.line}: {syntax.message}</button>
      {:else if hint}
        <span class="sig">{hint}</span>
      {:else}
        <span class="dim">Ln {caret.line + 1}, Col {caret.col + 1} · Ctrl+Space autocomplete · Ctrl+/ comment · Ctrl+F find · F5 run</span>
      {/if}
    </div>
  </div>
  {#if app.apiOpen}
    <aside class="api">
      <div class="ah"><span class="label">Lua API</span><span class="sp"></span><button class="btn small icon" onclick={() => (app.apiOpen = false)} aria-label="Close API panel">✕</button></div>
      <input class="field" placeholder="Search API…" bind:value={apiQuery} aria-label="Search API" />
      <div class="alist">
        {#each apiFiltered as grp}
          <h4 class="pix">{grp.g}</h4>
          {#each grp.items as a}
            <button class="ai" onclick={() => insertApi(a)} title="Click to insert at the cursor">
              <code>{a[2]}</code>
              <span>{a[3]}</span>
            </button>
          {/each}
        {/each}
        <p class="foot">Constants: LEFT RIGHT UP DOWN BTN_A BTN_B START · colours INK DUSK PLUM TEAL KELP LIME OCEAN SKY ICE SNOW BEAK EMBER CORAL BLUSH WOOD SLATE. Full Lua 5.3 standard library available (math, string, table).</p>
      </div>
    </aside>
  {/if}
</div>

<style>
  .ce { display: flex; flex: 1; min-width: 0; min-height: 0; }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .tools { display: flex; gap: 6px; align-items: center; padding: 5px 8px; background: var(--bg1); border-bottom: 2px solid var(--line); }
  .sp { flex: 1; }
  .count { color: var(--dim); font-size: 10px; } .count.warn { color: var(--ember); }
  .findbar { display: flex; gap: 6px; align-items: center; padding: 5px 8px; background: var(--bg2); border-bottom: 2px solid var(--line); }
  .findbar .field { width: 170px; min-height: 24px; padding: 1px 6px; }
  .mc { font-size: 11px; color: var(--muted); display: flex; gap: 3px; align-items: center; }
  .fc { color: var(--beak); min-width: 70px; font-size: 11px; }
  .editor { flex: 1; position: relative; display: flex; min-height: 0; background: #070b18; font-family: var(--mono); font-size: 13px; line-height: var(--lh); }
  .gutter { width: 46px; flex: none; overflow: hidden; background: #0a1022; border-right: 2px solid var(--line); padding-top: var(--pad); }
  .gin { text-align: right; color: var(--dim); padding-right: 8px; }
  .ln { height: var(--lh); }
  .ln.cur { color: var(--ice); background: #1a2750; }
  .ln.err { color: #fff; background: var(--coral); }
  .codewrap { position: relative; flex: 1; overflow: hidden; }
  .hl, textarea { position: absolute; top: 0; left: 0; margin: 0; padding: var(--pad); font: inherit; line-height: var(--lh); tab-size: 2; white-space: pre; letter-spacing: 0; border: 0; }
  .hl { pointer-events: none; color: #d7e2ff; min-width: 100%; }
  textarea { width: 100%; height: 100%; background: transparent; color: transparent; caret-color: var(--beak); resize: none; outline: none; overflow: auto; z-index: 2; }
  textarea::selection { background: #3d9ae888; color: transparent; }
  .curbar { position: absolute; left: 0; right: 0; height: var(--lh); background: #ffffff0a; pointer-events: none; }
  .errbar { position: absolute; left: 0; right: 0; height: var(--lh); background: #d6403f44; border-top: 1px solid #d6403f; border-bottom: 1px solid #d6403f; pointer-events: none; z-index: 1; }
  .fmark { position: absolute; height: var(--lh); background: #f4c34d55; outline: 1px solid var(--beak); pointer-events: none; z-index: 1; }
  .measure { position: absolute; visibility: hidden; font: inherit; white-space: pre; left: 0; top: 0; }
  .ac { position: absolute; z-index: 5; background: var(--bg2); border: 2px solid var(--ice); box-shadow: 4px 4px 0 #000a; min-width: 240px; font-size: 12px; }
  .aci { display: flex; gap: 10px; width: 100%; background: none; border: 0; padding: 2px 8px; cursor: pointer; text-align: left; justify-content: space-between; }
  .aci span { color: var(--dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 220px; }
  .aci.sel { background: var(--bg4); }
  .aci b { font-weight: 600; } .k-api { color: #7fd6ff; } .k-const { color: var(--beak); } .k-kw { color: #ff8fc0; } .k-var { color: var(--snow); }
  .infobar { padding: 3px 10px; background: #0a1030; border-top: 2px solid var(--line); min-height: 24px; font-size: 11px; display: flex; }
  .infobar.err { background: #4a0f1c; border-color: var(--coral); }
  .sig { color: var(--beak); } .dim { color: var(--dim); }
  .errtxt { background: none; border: 0; color: #ffb0b0; cursor: pointer; text-align: left; padding: 0; }
  .api { width: 310px; flex: none; border-left: 2px solid var(--line); background: var(--bg1); display: flex; flex-direction: column; padding: 8px; gap: 6px; min-height: 0; }
  .ah { display: flex; align-items: center; }
  .alist { overflow: auto; flex: 1; }
  .alist h4 { margin: 10px 0 3px; font-size: 10px; color: var(--ember); border-bottom: 1px solid var(--line); }
  .ai { display: block; width: 100%; text-align: left; background: none; border: 0; padding: 3px 4px; cursor: pointer; border-left: 3px solid transparent; }
  .ai:hover { background: var(--bg3); border-left-color: var(--ice); }
  .ai code { color: #7fd6ff; font-size: 11px; display: block; word-break: break-word; }
  .ai span { color: var(--muted); font-size: 11px; display: block; line-height: 1.35; }
  .foot { color: var(--dim); font-size: 10px; margin-top: 12px; }
  :global(.t-kw) { color: #ff8fc0; } :global(.t-lit) { color: #ffb86b; } :global(.t-str) { color: #b9e87a; } :global(.t-num) { color: #ffd479; }
  :global(.t-com) { color: #5f7bb0; font-style: italic; } :global(.t-api) { color: #7fd6ff; } :global(.t-const) { color: #ffd479; }
  :global(.t-fn) { color: #ffe27a; } :global(.t-lib) { color: #c4a6ff; } :global(.t-call) { color: #cfe3ff; } :global(.t-op) { color: #8fb3ff; } :global(.t-br) { color: #a6b8e6; }
</style>
