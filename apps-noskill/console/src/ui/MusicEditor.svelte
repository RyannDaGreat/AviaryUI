<script>
  import { onMount } from 'svelte';
  import { app } from '../lib/app.svelte.js';
  import { History } from '../lib/history.js';
  import { PAT_ROWS, PATTERNS, ORDER_MAX, WAVE_NAMES, pitchName, PALETTE_HEX } from '../lib/spec.js';
  import { newPattern } from '../lib/cart.js';
  import { Synth } from '../lib/synth.js';
  import { saveFile } from '../lib/fileio.js';

  let pat = $state(0);
  let cur = $state({ row: 0, ch: 0, field: 0 });
  let octave = $state(4);
  let step = $state(1);
  let inst = $state(0); // current instrument (used for entering notes & editing)
  let ordSel = $state(0);
  let playPos = $state({ pos: -1, row: -1, pat: -1 });
  let follow = $state(true);
  let muted = $state([false, false, false, false]);
  let envCv;
  let raf = 0;
  let clipPat = null;

  const song = $derived.by(() => { app.rev.cart; app.rev.song; return app.cart.song; });
  const P = $derived.by(() => { app.rev.song; app.rev.cart; return app.cart.song.patterns[pat]; });
  const I = $derived.by(() => { app.rev.song; app.rev.cart; return app.cart.song.instruments[inst]; });
  const bpm = $derived(Math.round(1800 / Math.max(1, P.speed)));

  const hist = new History(
    () => ({
      pats: app.cart.song.patterns.map((p) => ({ len: p.len, speed: p.speed, cells: p.cells.slice() })),
      order: app.cart.song.order.slice(), loop: app.cart.song.loop,
      insts: app.cart.song.instruments.map((i) => ({ ...i })),
    }),
    (s) => {
      const sg = app.cart.song;
      s.pats.forEach((v, i) => { const p = sg.patterns[i]; p.len = v.len; p.speed = v.speed; p.cells.set(v.cells); });
      sg.order = s.order.slice(); sg.loop = s.loop;
      s.insts.forEach((v, i) => Object.assign(sg.instruments[i], v));
      app.touch('song');
    },
  );
  const commit = () => { hist.record(); app.touch('song'); };
  $effect(() => { app.rev.cart; hist.reset(); });

  // ---------- note entry ----------
  const PIANO = { KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
    KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23, KeyI: 24 };
  const cellOff = (row, ch) => (row * 4 + ch) * 3;
  function setNote(row, ch, pitch) {
    const c = P.cells, o = cellOff(row, ch);
    c[o] = pitch + 1; c[o + 1] = inst; if (c[o + 2] === 0) c[o + 2] = 15;
  }
  function audition(pitch, ch = cur.ch) {
    app.audio.ensure(); app.audio.setCart(app.cart);
    app.audio.synth.triggerNote(ch === undefined ? 3 : ch, pitch, inst, 15);
    app.audio.synth.musv[ch].autoOff = 30;
  }
  function move(dr, dc, df) {
    let { row, ch, field } = cur;
    row += dr;
    if (df) { field += df; if (field > 2) { field = 0; ch++; } if (field < 0) { field = 2; ch--; } }
    if (dc) { ch += dc; }
    if (ch > 3) { ch = 0; } if (ch < 0) { ch = 3; }
    row = Math.max(0, Math.min(P.len - 1, row));
    cur = { row, ch, field };
  }
  function onKey(e) {
    if (app.tab !== 'music' || app.modal || app.confirm) return;
    const t = e.target && e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl || e.altKey) return;
    const code = e.code, k = e.key;
    if (code === 'Space') { e.preventDefault(); document.activeElement?.blur?.(); if (e.shiftKey) playPattern(); else togglePlay(); return; }
    if (k === 'ArrowUp') { e.preventDefault(); move(-1, 0, 0); return; }
    if (k === 'ArrowDown') { e.preventDefault(); move(1, 0, 0); return; }
    if (k === 'ArrowLeft') { e.preventDefault(); move(0, 0, -1); return; }
    if (k === 'ArrowRight') { e.preventDefault(); move(0, 0, 1); return; }
    if (k === 'Tab') { e.preventDefault(); move(0, e.shiftKey ? -1 : 1, 0); return; }
    if (k === 'PageUp') { e.preventDefault(); move(-8, 0, 0); return; }
    if (k === 'PageDown') { e.preventDefault(); move(8, 0, 0); return; }
    if (k === 'Home') { e.preventDefault(); cur = { ...cur, row: 0 }; return; }
    if (k === 'End') { e.preventDefault(); cur = { ...cur, row: P.len - 1 }; return; }
    if (k === '[') { octave = Math.max(1, octave - 1); return; }
    if (k === ']') { octave = Math.min(6, octave + 1); return; }
    const c = P.cells, o = cellOff(cur.row, cur.ch);
    if (k === 'Delete' || k === 'Backspace') {
      e.preventDefault();
      if (cur.field === 0) { c[o] = 0; } else if (cur.field === 1) { c[o + 1] = 0; } else c[o + 2] = 15;
      commit(); if (k === 'Backspace') move(-1, 0, 0); else move(step, 0, 0); return;
    }
    if (cur.field === 0) {
      if (k === '`' || k === '1' || code === 'Backquote') { e.preventDefault(); c[o] = 127; commit(); move(step, 0, 0); return; }
      if (code in PIANO) {
        e.preventDefault();
        const pitch = Math.min(83, (octave - 2) * 12 + PIANO[code]);
        if (pitch < 0) return;
        setNote(cur.row, cur.ch, pitch); commit(); audition(pitch, cur.ch); move(step, 0, 0); return;
      }
    } else if (/^[0-9a-fA-F]$/.test(k)) {
      e.preventDefault();
      const v = parseInt(k, 16);
      if (cur.field === 1) { c[o + 1] = v; inst = v; } else c[o + 2] = v;
      commit(); move(step, 0, 0); return;
    }
  }

  // ---------- pattern & order ops ----------
  function setLen(v) { P.len = Math.max(1, Math.min(PAT_ROWS, +v || 32)); if (cur.row >= P.len) cur = { ...cur, row: P.len - 1 }; commit(); }
  function setSpeed(v) { P.speed = Math.max(1, Math.min(48, +v || 15)); commit(); }
  function clearPat() { const n = newPattern(); P.cells.set(n.cells); commit(); }
  function copyPat() { clipPat = { len: P.len, speed: P.speed, cells: P.cells.slice() }; app.status = `Copied pattern ${pat}.`; }
  function pastePat() { if (!clipPat) { app.status = 'Copy a pattern first.'; return; } P.len = clipPat.len; P.speed = clipPat.speed; P.cells.set(clipPat.cells); commit(); }
  function transposePat(d) {
    const c = P.cells;
    for (let i = 0; i < PAT_ROWS * 4; i++) { const n = c[i * 3]; if (n > 0 && n < 127) c[i * 3] = Math.max(1, Math.min(84, n + d)); }
    commit();
  }
  function orderAdd() { const o = app.cart.song.order; if (o.length >= ORDER_MAX) return; o.splice(ordSel + 1, 0, pat); ordSel = Math.min(o.length - 1, ordSel + 1); commit(); }
  function orderDel() {
    const sg = app.cart.song; if (sg.order.length <= 1) { app.status = 'The song needs at least one order entry.'; return; }
    sg.order.splice(ordSel, 1); if (sg.loop >= sg.order.length) sg.loop = sg.order.length - 1; ordSel = Math.min(ordSel, sg.order.length - 1); pat = sg.order[ordSel]; commit();
  }
  function orderMove(d) {
    const o = app.cart.song.order; const j = ordSel + d; if (j < 0 || j >= o.length) return;
    [o[ordSel], o[j]] = [o[j], o[ordSel]]; ordSel = j; commit();
  }
  function orderSet() { app.cart.song.order[ordSel] = pat; commit(); }
  function selectOrder(i) { ordSel = i; pat = app.cart.song.order[i]; cur = { ...cur, row: 0 }; }
  function toggleLoop() { const sg = app.cart.song; sg.loop = sg.loop === ordSel ? -1 : ordSel; commit(); }
  function nextFree() { for (let i = 0; i < PATTERNS; i++) { const p = app.cart.song.patterns[i]; if (!p.cells.some((v, j) => j % 3 === 0 && v)) return i; } return -1; }
  function dupPat() { const f = nextFree(); if (f < 0) { app.toast('No empty pattern slots left.', 'warn'); return; } const d = app.cart.song.patterns[f]; d.len = P.len; d.speed = P.speed; d.cells.set(P.cells); pat = f; commit(); app.status = `Duplicated into pattern ${f}.`; }

  // ---------- instruments ----------
  function setI(k, v) { I[k] = typeof v === 'string' && k !== 'name' ? +v : v; app.touch('song'); drawEnv(); }
  function endI() { hist.record(); }
  function drawEnv() {
    if (!envCv) return;
    const ctx = envCv.getContext('2d'); const W = 240, H = 64;
    ctx.fillStyle = '#080d1e'; ctx.fillRect(0, 0, W, H);
    const tm = (v) => 0.003 * Math.pow(1.6, v);
    const a = tm(I.a), d = tm(I.d), r = tm(I.r), s = I.s / 15;
    const hold = 0.35;
    const total = a + d + hold + r;
    const X = (t) => (t / total) * (W - 8) + 4;
    const Y = (v) => H - 6 - v * (H - 12) * (I.vol / 15);
    ctx.strokeStyle = PALETTE_HEX[10]; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(a), Y(1)); ctx.lineTo(X(a + d), Y(s)); ctx.lineTo(X(a + d + hold), Y(s)); ctx.lineTo(X(total), Y(0)); ctx.stroke();
    ctx.fillStyle = '#5d6c9c'; ctx.font = '9px monospace'; ctx.fillText('A D S R', 6, 10);
  }
  $effect(() => { app.rev.song; app.rev.cart; inst; if (envCv) drawEnv(); });

  // ---------- WAV export ----------
  async function exportWav() {
    try {
      const SR = 22050, chunk = 2205;
      const sy = new Synth(SR); sy.setCart(app.cart); sy.playMusic(0);
      const L = [], R = []; let lastPos = 0, wrapped = false, tail = 0, total = 0;
      while (total < SR * 240) {
        const a = new Float32Array(chunk), b = new Float32Array(chunk);
        sy.render(a, b, chunk); L.push(a); R.push(b); total += chunk;
        if (sy.music.loops > 0) wrapped = true; lastPos = sy.music.pos;
        if (wrapped || !sy.music.playing) { if (++tail > 6) break; }
      }
      const n = total * 2; const buf = new ArrayBuffer(44 + n * 2); const dv = new DataView(buf);
      const wr = (o, str) => { for (let i = 0; i < str.length; i++) dv.setUint8(o + i, str.charCodeAt(i)); };
      wr(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); wr(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
      dv.setUint32(24, SR, true); dv.setUint32(28, SR * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); wr(36, 'data'); dv.setUint32(40, n * 2, true);
      let o = 44;
      for (let c = 0; c < L.length; c++) for (let i = 0; i < chunk; i++) { dv.setInt16(o, Math.max(-1, Math.min(1, L[c][i])) * 32767, true); dv.setInt16(o + 2, Math.max(-1, Math.min(1, R[c][i])) * 32767, true); o += 4; }
      const res = await saveFile(new Blob([buf], { type: 'audio/wav' }), app.safeName() + '-music.wav', [{ description: 'WAV audio', accept: { 'audio/wav': ['.wav'] } }]);
      if (res) app.toast(`Exported ${(total / SR).toFixed(1)} s of music to ${res.name}`, 'ok');
    } catch (e) { app.toast('WAV export failed: ' + e.message, 'error'); }
  }

  // ---------- playback ----------
  function togglePlay() {
    const sy = app.audio.synth;
    if (sy.music.playing) { sy.stopMusic(); return; }
    app.audio.ensure(); app.audio.setCart(app.cart);
    sy.playMusic(ordSel);
    poll();
  }
  function playPattern() {
    app.audio.ensure(); app.audio.setCart(app.cart);
    app.audio.synth.playPattern(pat, true);
    poll();
  }
  function stopPlay() { app.audio.synth.stopMusic(); }
  function poll() {
    cancelAnimationFrame(raf);
    const f = () => {
      const sy = app.audio.synth;
      if (sy.music.playing) {
        const lr = sy.lastRow || { pos: 0, row: 0 };
        playPos = { pos: sy.music.solo !== undefined ? -1 : lr.pos, row: lr.row, pat: sy.music.pat };
        if (follow && playPos.pat !== pat) { pat = playPos.pat; if (playPos.pos >= 0) ordSel = playPos.pos; }
        raf = requestAnimationFrame(f);
      } else playPos = { pos: -1, row: -1, pat: -1 };
    };
    raf = requestAnimationFrame(f);
  }
  const isPlaying = $derived(playPos.row >= 0);
  function toggleMute(ch) { muted[ch] = !muted[ch]; app.audio.synth.mutedCh[ch] = muted[ch]; }

  const cv = (r, ch, k) => P.cells[(r * 4 + ch) * 3 + k];
  const noteStr = (n) => (n === 0 ? '---' : n === 127 ? '===' : pitchName(n - 1));
  const hex = (n) => n.toString(16).toUpperCase();
  const rows = $derived(Array.from({ length: P.len }, (_, r) => r));

  onMount(() => { app.register('music', hist); drawEnv(); return () => { cancelAnimationFrame(raf); app.audio.synth.mutedCh.fill(false); }; });
</script>

<svelte:window onkeydown={onKey} />

<div class="mu">
  <section class="orderp">
    <div class="label">Song order <span class="dimt">{song.order.length}/{ORDER_MAX}</span></div>
    <div class="olist" role="listbox" aria-label="Song order">
      {#each song.order as pidx, i}
        <button class="oi" class:sel={ordSel === i} class:now={playPos.pos === i} onclick={() => selectOrder(i)} role="option" aria-selected={ordSel === i} data-order={i}>
          <span class="oi-n">{i.toString().padStart(2, '0')}</span><span class="oi-p">pat {pidx.toString().padStart(2, '0')}</span>
          {#if song.loop === i}<span class="lp" title="loop back to here">↺</span>{/if}
        </button>
      {/each}
    </div>
    <div class="obtns">
      <button class="btn small" onclick={orderAdd} title="Insert current pattern after selection">+ Add</button>
      <button class="btn small" onclick={orderSet} title="Put the current pattern in this slot">Set</button>
      <button class="btn small" onclick={orderDel}>Del</button>
      <button class="btn small" onclick={() => orderMove(-1)}>▲</button>
      <button class="btn small" onclick={() => orderMove(1)}>▼</button>
      <button class="btn small" class:on={song.loop === ordSel} onclick={toggleLoop} title="Loop back to this entry at the end of the song">↺ Loop</button>
    </div>
    <p class="dimp">music(n) starts the song at order position n. The song ends (or loops back) after the last entry.</p>
  </section>

  <section class="center">
    <div class="bar">
      <button class="btn primary" onclick={togglePlay} title="Play / stop song (Space)">{isPlaying && playPos.pos >= 0 ? '■ Stop' : '▶ Song'}</button>
      <button class="btn" onclick={() => (isPlaying ? stopPlay() : playPattern())} title="Loop this pattern (Shift+Space)">{isPlaying && playPos.pos < 0 ? '■ Stop' : '↻ Pattern'}</button>
      <label class="chk"><input type="checkbox" bind:checked={follow} /> follow</label>
      <span class="sep"></span>
      <span class="label">Pattern</span>
      <button class="btn small icon" onclick={() => (pat = Math.max(0, pat - 1))} aria-label="Previous pattern">◀</button>
      <b class="pn" data-pat={pat}>{pat.toString().padStart(2, '0')}</b>
      <button class="btn small icon" onclick={() => (pat = Math.min(PATTERNS - 1, pat + 1))} aria-label="Next pattern">▶</button>
      <label class="num"><span class="label">Rows</span><input class="field n" type="number" min="1" max="32" value={P.len} onchange={(e) => setLen(e.target.value)} aria-label="Pattern rows" /></label>
      <label class="num"><span class="label">Speed</span><input class="field n" type="number" min="1" max="48" value={P.speed} onchange={(e) => setSpeed(e.target.value)} aria-label="Ticks per row" /><span class="dimt">{bpm} bpm</span></label>
      <span class="sep"></span>
      <span class="label">Octave</span>
      <button class="btn small icon" onclick={() => (octave = Math.max(1, octave - 1))} aria-label="Octave down">−</button><b class="pn">{octave}</b><button class="btn small icon" onclick={() => (octave = Math.min(6, octave + 1))} aria-label="Octave up">+</button>
      <label class="num"><span class="label">Step</span><input class="field n" type="number" min="0" max="8" bind:value={step} aria-label="Edit step" /></label>
      <span class="sp"></span>
      <button class="btn small" onclick={() => hist.undo()} title="Undo (Ctrl+Z)">↶</button>
      <button class="btn small" onclick={() => hist.redo()} title="Redo (Ctrl+Y)">↷</button>
    </div>

    <div class="tracker" role="grid" aria-label="Pattern editor">
      <div class="thead">
        <span class="rn"></span>
        {#each [0, 1, 2, 3] as ch}
          <span class="ch"><b>CH {ch + 1}</b><button class="mut" class:on={muted[ch]} onclick={() => toggleMute(ch)} title="Mute channel for preview" aria-label="Mute channel {ch + 1}">{muted[ch] ? 'muted' : 'M'}</button></span>
        {/each}
      </div>
      <div class="tbody">
        {#each rows as r (r)}
          <div class="trow" class:beat={r % 4 === 0} class:bar={r % 16 === 0} class:play={playPos.row === r && playPos.pat === pat} class:crow={cur.row === r}>
            <span class="rn">{r.toString(16).toUpperCase().padStart(2, '0')}</span>
            {#each [0, 1, 2, 3] as ch}
              <span class="cell" class:has={cv(r, ch, 0) > 0}>
                <button class="f nt" class:cf={cur.row === r && cur.ch === ch && cur.field === 0} class:off={cv(r, ch, 0) === 127} onclick={() => (cur = { row: r, ch, field: 0 })} data-r={r} data-c={ch} data-f="0">{noteStr(cv(r, ch, 0))}</button>
                <button class="f in" class:cf={cur.row === r && cur.ch === ch && cur.field === 1} onclick={() => (cur = { row: r, ch, field: 1 })} data-f="1">{cv(r, ch, 0) > 0 && cv(r, ch, 0) < 127 ? hex(cv(r, ch, 1)) : '·'}</button>
                <button class="f vl" class:cf={cur.row === r && cur.ch === ch && cur.field === 2} onclick={() => (cur = { row: r, ch, field: 2 })} data-f="2">{(cv(r, ch, 0) > 0 && cv(r, ch, 0) < 127) || cv(r, ch, 2) !== 15 ? hex(cv(r, ch, 2)) : '·'}</button>
              </span>
            {/each}
          </div>
        {/each}
      </div>
    </div>
    <div class="tfoot">
      <button class="btn small" onclick={copyPat}>Copy pat</button>
      <button class="btn small" onclick={pastePat}>Paste pat</button>
      <button class="btn small" onclick={dupPat}>Duplicate → free slot</button>
      <button class="btn small" onclick={() => transposePat(1)}>+1</button>
      <button class="btn small" onclick={() => transposePat(-1)}>−1</button>
      <button class="btn small" onclick={() => transposePat(12)}>+12</button>
      <button class="btn small" onclick={() => transposePat(-12)}>−12</button>
      <button class="btn small danger" onclick={clearPat}>Clear pat</button>
      <button class="btn small warn" onclick={exportWav} title="Render the whole song to a .wav file">Export WAV</button>
      <span class="dimp">Keys: Z S X D C V G B H N J M = notes · Q 2 W 3 E R… upper octave · ` = note off · 0-9 A-F in inst/vol columns · Del clears</span>
    </div>
  </section>

  <section class="inst">
    <div class="label">Instruments</div>
    <div class="igrid">
      {#each song.instruments as it, i}
        <button class="ib" class:sel={inst === i} onclick={() => (inst = i)} title={it.name} data-inst={i}>{hex(i)}</button>
      {/each}
    </div>
    <label class="f2"><span class="label">Name</span><input class="field" value={I.name} maxlength="12" oninput={(e) => setI('name', e.target.value)} onchange={endI} aria-label="Instrument name" /></label>
    <div class="label">Wave</div>
    <div class="wv">{#each WAVE_NAMES as w, i}<button class="wb" class:on={I.wave === i} onclick={() => { setI('wave', i); endI(); }}>{w}</button>{/each}</div>
    {#each [['vol', 'Volume', 15], ['a', 'Attack', 15], ['d', 'Decay', 15], ['s', 'Sustain', 15], ['r', 'Release', 15], ['vib', 'Vibrato', 15]] as [k, nm, mx]}
      <label class="sl"><span class="label">{nm}</span><input type="range" min="0" max={mx} value={I[k]} oninput={(e) => setI(k, e.target.value)} onchange={endI} aria-label={nm} /><b>{I[k]}</b></label>
    {/each}
    <canvas bind:this={envCv} width="240" height="64" class="env"></canvas>
    <div class="audrow">
      <button class="btn small" onclick={() => audition((octave - 2) * 12, 3)}>▶ Test note</button>
      <button class="btn small" onclick={() => audition((octave - 2) * 12 + 7, 3)}>▶ +7</button>
    </div>
    <p class="dimp">Instruments are shared by the whole song. Tracker notes use the instrument entered in the cell.</p>
  </section>
</div>

<style>
  .mu { display: flex; gap: 10px; padding: 10px; flex: 1; min-width: 0; overflow: auto; align-items: flex-start; }
  .orderp { width: 150px; flex: none; display: flex; flex-direction: column; gap: 6px; }
  .olist { display: flex; flex-direction: column; gap: 2px; max-height: 420px; overflow: auto; background: var(--bg2); border: 2px solid var(--line); padding: 3px; min-height: 60px; }
  .oi { display: flex; gap: 8px; align-items: center; background: var(--bg0); border: 2px solid transparent; padding: 2px 6px; cursor: pointer; color: var(--muted); text-align: left; }
  .oi.sel { border-color: var(--beak); color: var(--snow); background: var(--bg4); }
  .oi.now { background: #2c8a4e66; }
  .oi-n { color: var(--dim); } .oi-p { flex: 1; } .lp { color: var(--lime); }
  .obtns { display: flex; flex-wrap: wrap; gap: 4px; }
  .center { flex: none; display: flex; flex-direction: column; gap: 8px; }
  .bar { display: flex; gap: 6px 8px; align-items: center; flex-wrap: wrap; max-width: 610px; }
  .pn { color: var(--beak); font-family: var(--pixel); font-size: 14px; min-width: 2ch; text-align: center; }
  .sep { width: 6px; } .sp { flex: 1; }
  .num { display: flex; gap: 4px; align-items: center; }
  .field.n { width: 52px; min-height: 24px; padding: 1px 4px; }
  .chk { color: var(--muted); display: flex; gap: 4px; align-items: center; }
  .dimt { color: var(--dim); text-transform: none; font-family: var(--mono); letter-spacing: 0; margin-left: 4px; font-size: 10px; }
  .dimp { color: var(--dim); font-size: 10px; margin: 0; }
  .tracker { background: #060a18; border: 2px solid var(--line2); width: fit-content; font-size: 13px; }
  .thead { display: flex; background: var(--bg3); border-bottom: 2px solid var(--line2); }
  .thead .ch { width: 136px; display: flex; justify-content: space-between; align-items: center; padding: 2px 8px; border-left: 2px solid var(--line); }
  .thead .ch b { font-family: var(--pixel); font-size: 10px; color: var(--ice); }
  .mut { font-size: 9px; background: var(--bg0); border: 1px solid var(--line2); color: var(--muted); cursor: pointer; }
  .mut.on { background: var(--coral); color: #fff; }
  .rn { width: 34px; text-align: center; color: var(--dim); display: inline-block; }
  .tbody { max-height: 560px; overflow: auto; }
  .trow { display: flex; height: 21px; align-items: center; }
  .trow.beat { background: #0d1530; } .trow.bar { background: #131e44; }
  .trow.crow { background: #1b2a5c; }
  .trow.play { background: #2c8a4e88 !important; }
  .cell { width: 136px; display: flex; gap: 4px; padding: 0 6px; border-left: 2px solid var(--line); justify-content: flex-start; }
  .f { background: none; border: 0; padding: 0 2px; cursor: pointer; font: inherit; color: #6f80b4; height: 19px; line-height: 19px; }
  .cell.has .nt { color: var(--snow); } .cell.has .in { color: var(--ice); } .cell.has .vl { color: var(--lime); }
  .f.off { color: var(--coral); }
  .f.nt { width: 34px; } .f.in, .f.vl { width: 16px; text-align: center; }
  .f.cf { background: var(--beak); color: #1a1000 !important; }
  .tfoot { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; max-width: 610px; }
  .inst { width: 250px; flex: none; display: flex; flex-direction: column; gap: 6px; background: var(--bg2); border: 2px solid var(--line); padding: 10px; }
  .igrid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 3px; }
  .ib { background: var(--bg0); border: 2px solid var(--line); color: var(--muted); cursor: pointer; padding: 3px 0; font-family: var(--pixel); }
  .ib.sel { border-color: var(--beak); color: var(--beak); background: var(--bg4); }
  .f2 { display: flex; flex-direction: column; gap: 2px; }
  .wv { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; }
  .wb { background: var(--bg0); border: 2px solid var(--line); color: var(--muted); cursor: pointer; font-size: 10px; padding: 3px 0; }
  .wb.on { border-color: var(--beak); color: var(--snow); background: var(--bg4); }
  .sl { display: grid; grid-template-columns: 58px 1fr 20px; gap: 6px; align-items: center; }
  .sl b { color: var(--ice); text-align: right; }
  canvas.env { width: 240px; height: 64px; border: 1px solid var(--line); image-rendering: auto; }
  .audrow { display: flex; gap: 6px; }
</style>
