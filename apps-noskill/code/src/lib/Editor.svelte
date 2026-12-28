<script>
  import { onMount } from 'svelte';
  import { settings, meta, ui, editorBridge, activeFile, record, setContent, undo, redo, toast } from './state.svelte.js';
  import { highlight, languageOf } from './highlight.js';
  import { findState, computeMatches } from './find.svelte.js';
  import FindBar from './FindBar.svelte';

  const INDENT = '  ';
  const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'doctype']);

  let ta = $state();
  let hl = $state();
  let mk = $state();
  let scrollTop = $state(0);
  let curName = '';
  const saved = {};

  const file = $derived(activeFile());
  const lang = $derived(languageOf(file.name));
  const html = $derived(highlight(lang, file.content) + '\n');
  const lineCount = $derived(file.content.split('\n').length);
  const gutterText = $derived(Array.from({ length: lineCount }, (_, i) => i + 1).join('\n'));
  const lh = $derived(Math.round(settings.fontSize * 1.6));

  const found = $derived(ui.find ? computeMatches(file.content, findState) : { matches: [], error: '' });
  const marksHtml = $derived.by(() => {
    const text = file.content;
    const ms = found.matches;
    if (!ms.length) return '';
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let out = '';
    let pos = 0;
    const cur = Math.min(findState.index, ms.length - 1);
    ms.forEach((m, i) => {
      out += esc(text.slice(pos, m.start)) + `<mark class="${i === cur ? 'cur' : ''}">` + esc(text.slice(m.start, m.end)) + '</mark>';
      pos = m.end;
    });
    return out + esc(text.slice(pos)) + '\n';
  });

  // keep textarea value in sync with state (undo/redo, file switch, load)
  $effect(() => {
    const name = file.name;
    const c = file.content;
    if (!ta) return;
    const changedFile = name !== curName;
    if (changedFile && curName) saved[curName] = { s: ta.selectionStart, e: ta.selectionEnd, top: ta.scrollTop };
    const valueChanged = ta.value !== c;
    if (valueChanged) ta.value = c;
    if (changedFile) {
      curName = name;
      if (valueChanged) {
        const s = saved[name];
        if (s) {
          ta.setSelectionRange(Math.min(s.s, c.length), Math.min(s.e, c.length));
          ta.scrollTop = s.top;
        } else {
          ta.setSelectionRange(0, 0);
          ta.scrollTop = 0;
        }
      }
      syncScroll();
      updateCursor();
    }
  });

  function syncScroll() {
    if (!ta) return;
    scrollTop = ta.scrollTop;
    if (hl) {
      hl.scrollTop = ta.scrollTop;
      hl.scrollLeft = ta.scrollLeft;
    }
    if (mk) {
      mk.scrollTop = ta.scrollTop;
      mk.scrollLeft = ta.scrollLeft;
    }
  }
  // re-sync layers after content changes (heights change)
  $effect(() => {
    html;
    marksHtml;
    if (ta) queueMicrotask(syncScroll);
  });

  function updateCursor() {
    if (!ta) return;
    const v = ta.value;
    const p = ta.selectionStart;
    let line = 1;
    let idx = -1;
    while ((idx = v.indexOf('\n', idx + 1)) !== -1 && idx < p) line++;
    const ls = p === 0 ? 0 : v.lastIndexOf('\n', p - 1) + 1;
    meta.cursor.line = line;
    meta.cursor.col = p - ls + 1;
    meta.cursor.sel = ta.selectionEnd - ta.selectionStart;
  }

  function lineStart(v, i) {
    return i === 0 ? 0 : v.lastIndexOf('\n', i - 1) + 1;
  }
  function lineBlock(v, s, en) {
    const a = lineStart(v, s);
    const eEff = en > s && v[en - 1] === '\n' ? en - 1 : en;
    let b = v.indexOf('\n', eEff);
    if (b === -1) b = v.length;
    return { a, b };
  }

  function edit(newVal, s, e) {
    record(null);
    ta.value = newVal;
    setContent(newVal);
    ta.setSelectionRange(s, e);
    updateCursor();
  }

  function onbeforeinput(e) {
    if (e.inputType === 'historyUndo') {
      e.preventDefault();
      undo();
      return;
    }
    if (e.inputType === 'historyRedo') {
      e.preventDefault();
      redo();
      return;
    }
    record('type:' + file.name);
  }
  function oninput() {
    setContent(ta.value);
    updateCursor();
  }

  function onkeydown(e) {
    if (e.isComposing) return;
    const v = ta.value;
    const s = ta.selectionStart;
    const en = ta.selectionEnd;
    const mod = e.ctrlKey || e.metaKey;

    if (e.key === 'Tab' && !mod && !e.altKey) {
      e.preventDefault();
      const multi = v.slice(s, en).includes('\n');
      if (!e.shiftKey && !multi) {
        edit(v.slice(0, s) + INDENT + v.slice(en), s + INDENT.length, s + INDENT.length);
        return;
      }
      const { a, b } = lineBlock(v, s, en);
      const lines = v.slice(a, b).split('\n');
      const out = lines.map((l) => (e.shiftKey ? l.replace(/^(?: {1,2}|\t)/, '') : l.length ? INDENT + l : l));
      const nb = out.join('\n');
      const firstDelta = out[0].length - lines[0].length;
      edit(v.slice(0, a) + nb + v.slice(b), Math.max(a, s + firstDelta), en + (nb.length - (b - a)));
      return;
    }

    if (e.key === 'Enter' && !mod && !e.altKey) {
      e.preventDefault();
      const ls = lineStart(v, s);
      const before = v.slice(ls, s);
      const indent = /^[ \t]*/.exec(before)[0];
      const prev = v.slice(0, s).trimEnd().slice(-1);
      const next = v[en];
      let extra = '';
      let between = false;
      if ('{[('.includes(prev) && prev && v.slice(0, s).endsWith(prev)) {
        extra = INDENT;
        between = PAIRS[prev] === next;
      } else if (lang === 'html') {
        const tm = /<([A-Za-z][\w-]*)(?:\s[^<>]*)?>$/.exec(v.slice(ls, s));
        if (tm && !VOID.has(tm[1].toLowerCase()) && !/\/>$/.test(tm[0])) {
          extra = INDENT;
          between = v.slice(en).startsWith('</' + tm[1]);
        }
      } else if (lang === 'css' && prev === ':') extra = '';
      let ins = '\n' + indent + extra;
      let caret = s + ins.length;
      if (between) ins += '\n' + indent;
      edit(v.slice(0, s) + ins + v.slice(en), caret, caret);
      return;
    }

    if (e.key === 'Backspace' && !mod && !e.altKey && s === en && s > 0) {
      const p = v[s - 1];
      if (PAIRS[p] && PAIRS[p] === v[s]) {
        e.preventDefault();
        edit(v.slice(0, s - 1) + v.slice(s + 1), s - 1, s - 1);
        return;
      }
    }

    if (!mod && !e.altKey && e.key.length === 1) {
      const k = e.key;
      if (PAIRS[k] && s !== en) {
        // wrap selection
        e.preventDefault();
        edit(v.slice(0, s) + k + v.slice(s, en) + PAIRS[k] + v.slice(en), s + 1, en + 1);
        return;
      }
      const isCloser = k === ')' || k === ']' || k === '}' || k === '"' || k === "'" || k === '`';
      if (isCloser && s === en && v[s] === k) {
        e.preventDefault();
        ta.setSelectionRange(s + 1, s + 1);
        updateCursor();
        return;
      }
      if (PAIRS[k] && s === en) {
        const nx = v[s];
        const pv = v[s - 1];
        const quote = k === '"' || k === "'" || k === '`';
        const ok = (nx === undefined || /[\s)\]}>,;]/.test(nx)) && !(quote && pv && /[\w]/.test(pv));
        if (ok) {
          e.preventDefault();
          edit(v.slice(0, s) + k + PAIRS[k] + v.slice(en), s + 1, s + 1);
          return;
        }
      }
    }

    if (e.altKey && !mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      moveLines(e.key === 'ArrowUp' ? -1 : 1);
    }
  }

  function moveLines(dir) {
    const v = ta.value;
    const s = ta.selectionStart;
    const en = ta.selectionEnd;
    const { a, b } = lineBlock(v, s, en);
    const block = v.slice(a, b);
    if (dir < 0) {
      if (a === 0) return;
      const ps = lineStart(v, a - 1);
      const prev = v.slice(ps, a - 1);
      const d = prev.length + 1;
      edit(v.slice(0, ps) + block + '\n' + prev + v.slice(b), s - d, en - d);
    } else {
      if (b >= v.length) return;
      let ne = v.indexOf('\n', b + 1);
      if (ne === -1) ne = v.length;
      const next = v.slice(b + 1, ne);
      const d = next.length + 1;
      edit(v.slice(0, a) + next + '\n' + block + v.slice(ne), s + d, en + d);
    }
  }

  function duplicateLine() {
    const v = ta.value;
    const s = ta.selectionStart;
    const en = ta.selectionEnd;
    const { a, b } = lineBlock(v, s, en);
    const block = v.slice(a, b);
    edit(v.slice(0, b) + '\n' + block + v.slice(b), s + block.length + 1, en + block.length + 1);
  }

  function toggleComment() {
    if (lang === 'json' || lang === 'text' || lang === 'md') {
      toast('This file type has no comment syntax', 'info', 2000);
      return;
    }
    const v = ta.value;
    const s = ta.selectionStart;
    const en = ta.selectionEnd;
    const { a, b } = lineBlock(v, s, en);
    const lines = v.slice(a, b).split('\n');
    const non = lines.filter((l) => l.trim());
    let out;
    if (lang === 'js') {
      const all = non.length && non.every((l) => /^\s*\/\/ ?/.test(l));
      const minIndent = Math.min(...non.map((l) => /^\s*/.exec(l)[0].length), 1e9);
      out = lines.map((l) => {
        if (!l.trim()) return l;
        return all ? l.replace(/^(\s*)\/\/ ?/, '$1') : l.slice(0, minIndent) + '// ' + l.slice(minIndent);
      });
    } else {
      const [o, c] = lang === 'css' ? ['/*', '*/'] : ['<!--', '-->'];
      const re = new RegExp('^(\\s*)' + o.replace(/[*]/g, '\\*') + ' ?(.*?) ?' + c.replace(/[*]/g, '\\*') + '\\s*$');
      const all = non.length && non.every((l) => re.test(l));
      out = lines.map((l) => {
        if (!l.trim()) return l;
        if (all) return l.replace(re, '$1$2');
        const ind = /^\s*/.exec(l)[0];
        return ind + o + ' ' + l.slice(ind.length) + ' ' + c;
      });
    }
    const nb = out.join('\n');
    edit(v.slice(0, a) + nb + v.slice(b), a, a + nb.length);
  }

  function gotoLine(n) {
    const v = ta.value;
    const lines = v.split('\n');
    const target = Math.max(1, Math.min(lines.length, n));
    let pos = 0;
    for (let i = 0; i < target - 1; i++) pos += lines[i].length + 1;
    ta.focus();
    ta.setSelectionRange(pos, pos + lines[target - 1].length);
    reveal(pos);
    updateCursor();
  }

  function reveal(pos) {
    const v = ta.value;
    let line = 0;
    let idx = -1;
    while ((idx = v.indexOf('\n', idx + 1)) !== -1 && idx < pos) line++;
    const top = line * lh;
    const h = ta.clientHeight;
    if (top < ta.scrollTop + lh || top > ta.scrollTop + h - lh * 3) ta.scrollTop = Math.max(0, top - h / 3);
    // horizontal
    const ls = lineStart(v, pos);
    const colPx = (pos - ls) * settings.fontSize * 0.6;
    if (colPx < ta.scrollLeft || colPx > ta.scrollLeft + ta.clientWidth - 40) ta.scrollLeft = Math.max(0, colPx - ta.clientWidth / 3);
    syncScroll();
  }

  onMount(() => {
    editorBridge.el = ta;
    editorBridge.getSel = () => (ta ? { start: ta.selectionStart, end: ta.selectionEnd } : null);
    editorBridge.setSel = (sel) => {
      if (!ta) return;
      const n = ta.value.length;
      ta.setSelectionRange(Math.min(sel.start, n), Math.min(sel.end, n));
      ta.focus();
      reveal(ta.selectionStart);
      updateCursor();
    };
    editorBridge.focus = () => ta?.focus();
    editorBridge.selectedText = () => (ta ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : '');
    editorBridge.reveal = (s, e) => {
      ta.setSelectionRange(s, e);
      reveal(s);
      updateCursor();
    };
    editorBridge.setValue = (val, s, e) => edit(val, s, e);
    editorBridge.gotoLine = gotoLine;
    editorBridge.toggleComment = toggleComment;
    editorBridge.duplicateLine = duplicateLine;
    ta.focus();
    updateCursor();
    return () => {
      editorBridge.el = null;
    };
  });
</script>

<div class="editor" style="--fs:{settings.fontSize}px; --lh:{lh}px">
  <div class="gutter" aria-hidden="true">
    <pre class="gutter-inner" style="transform: translateY({-scrollTop}px)">{gutterText}</pre>
  </div>
  <div class="code">
    <div class="curline" style="top:{(meta.cursor.line - 1) * lh + 10 - scrollTop}px"></div>
    <pre class="layer marks" bind:this={mk} aria-hidden="true">{@html marksHtml}</pre>
    <pre class="layer hl" bind:this={hl} aria-hidden="true">{@html html}</pre>
    <textarea
      bind:this={ta}
      class="input"
      data-testid="editor"
      aria-label="Code editor"
      spellcheck="false"
      autocapitalize="off"
      autocomplete="off"
      autocorrect="off"
      wrap="off"
      onbeforeinput={onbeforeinput}
      oninput={oninput}
      onkeydown={onkeydown}
      onkeyup={updateCursor}
      onmouseup={updateCursor}
      onfocus={updateCursor}
      onscroll={syncScroll}
    ></textarea>
  </div>
  {#if ui.find}
    <FindBar {found} />
  {/if}
</div>

<style>
  .editor {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
    background: var(--code-bg);
    font-family: var(--mono);
    font-size: var(--fs);
    line-height: var(--lh);
  }
  .gutter {
    flex: none;
    width: 3.6em;
    overflow: hidden;
    background: var(--gutter-bg);
    color: var(--gutter-fg);
    text-align: right;
    border-right: 1px solid var(--border);
    user-select: none;
  }
  .gutter-inner {
    margin: 0;
    padding: 10px 0.8em 40px 0;
    font: inherit;
    line-height: var(--lh);
  }
  .code {
    position: relative;
    flex: 1;
    min-width: 0;
  }
  .layer,
  .input {
    position: absolute;
    inset: 0;
    margin: 0;
    padding: 10px 14px 40px 14px;
    border: 0;
    font: inherit;
    line-height: var(--lh);
    tab-size: 2;
    white-space: pre;
    word-wrap: normal;
    letter-spacing: 0;
    box-sizing: border-box;
  }
  .layer {
    overflow: hidden;
    pointer-events: none;
    color: var(--code-fg);
  }
  .marks {
    color: transparent;
  }
  .marks :global(mark) {
    background: var(--match);
    color: transparent;
    border-radius: 2px;
    outline: 1px solid var(--match-border);
  }
  .marks :global(mark.cur) {
    background: var(--match-cur);
  }
  .input {
    width: 100%;
    height: 100%;
    resize: none;
    overflow: auto;
    background: transparent;
    color: transparent;
    caret-color: var(--caret);
    outline: none;
  }
  .input::selection {
    background: var(--selection);
    color: transparent;
  }
  .curline {
    position: absolute;
    left: 0;
    right: 0;
    height: var(--lh);
    background: var(--curline);
    pointer-events: none;
    margin-top: -10px;
    transform: translateY(10px);
  }
</style>
