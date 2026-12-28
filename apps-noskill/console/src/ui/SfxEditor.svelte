<script>
  import { onMount, untrack } from 'svelte';
  import { app } from '../lib/app.svelte.js';
  import { History } from '../lib/history.js';
  import { PALETTE_HEX, WAVE_NAMES, FX_NAMES, pitchName, pitchFreq, SFX_STEPS } from '../lib/spec.js';

  const CW = 22, RH = 4, ROWS = 64, PW = SFX_STEPS * CW, PH = ROWS * RH; // pitch canvas size
  const WCOL = [8, 7, 5, 10, 11, 12, 15, 13].map((i) => PALETTE_HEX[i]);
  let cur = $state(0);
  let brush = $state({ wave: 3, vol: 5, fx: 0 });
  let paintAll = $state(false);
  let pitchCv = $state(), volCv = $state();
  let slotCvs = $state([]), waveIcons = $state([]);
  let hoverStep = $state(-1), hoverPitch = $state(-1);
  let playStep = $state(-1);
  let drag = null;
  let clipSfx = null;
  let raf = 0;

  const sfx = $derived.by(() => { app.rev.cart; return app.cart.sfx[cur]; });
  const hist = new History(
    () => app.cart.sfx.map((s) => ({ speed: s.speed, ls: s.loopStart, le: s.loopEnd, st: s.steps.slice() })),
    (snap) => { snap.forEach((v, i) => { const s = app.cart.sfx[i]; s.speed = v.speed; s.loopStart = v.ls; s.loopEnd = v.le; s.steps.set(v.st); }); app.touch('sfx'); redraw(); },
  );
  const commit = () => { hist.record(); app.touch('sfx'); redraw(); };

  // ---------- drawing ----------
  function redraw() {
    drawPitch(); drawVol(); drawSlots();
  }
  function drawPitch() {
    if (!pitchCv) return;
    const ctx = pitchCv.getContext('2d');
    const s = app.cart.sfx[cur];
    ctx.fillStyle = '#080d1e'; ctx.fillRect(0, 0, PW, PH);
    // octave bands
    for (let p = 0; p < ROWS; p++) {
      const y = (ROWS - 1 - p) * RH;
      const black = [1, 3, 6, 8, 10].includes(p % 12);
      ctx.fillStyle = black ? '#0b1226' : '#0e162d';
      ctx.fillRect(0, y, PW, RH);
      if (p % 12 === 0) { ctx.fillStyle = '#2a3a74'; ctx.fillRect(0, y + RH - 1, PW, 1); ctx.fillStyle = '#5d6c9c'; ctx.font = '9px monospace'; ctx.fillText('C' + (p / 12 + 2), 2, y - 1); }
    }
    for (let i = 0; i <= SFX_STEPS; i++) { ctx.fillStyle = i % 4 === 0 ? '#2a3a74' : '#141d3a'; ctx.fillRect(i * CW, 0, 1, PH); }
    // loop region
    if (s.loopEnd > s.loopStart) { ctx.fillStyle = '#3fa46818'; ctx.fillRect(s.loopStart * CW, 0, (s.loopEnd - s.loopStart) * CW, PH); ctx.fillStyle = '#3fa468'; ctx.fillRect(s.loopStart * CW, 0, 2, PH); ctx.fillRect(s.loopEnd * CW - 2, 0, 2, PH); }
    for (let i = 0; i < SFX_STEPS; i++) {
      const o = i * 4; const p = s.steps[o], w = s.steps[o + 1], v = s.steps[o + 2], fx = s.steps[o + 3];
      if (v === 0) { ctx.fillStyle = '#ffffff10'; ctx.fillRect(i * CW + 3, (ROWS - 1 - p) * RH + 1, CW - 6, 2); continue; }
      const y = (ROWS - 1 - p) * RH;
      ctx.globalAlpha = 0.35 + 0.65 * (v / 7);
      ctx.fillStyle = WCOL[w];
      ctx.fillRect(i * CW + 1, y, CW - 2, PH - y);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff'; ctx.fillRect(i * CW + 1, y, CW - 2, 2);
      if (fx) { ctx.fillStyle = '#04122a'; ctx.font = 'bold 10px monospace'; ctx.fillText(String(fx), i * CW + 7, y + 12 > PH - 2 ? y - 2 : y + 12); }
    }
    if (hoverStep >= 0) { ctx.strokeStyle = '#ffffff66'; ctx.strokeRect(hoverStep * CW + 0.5, 0.5, CW - 1, PH - 1); }
  }
  function drawVol() {
    if (!volCv) return;
    const ctx = volCv.getContext('2d');
    const s = app.cart.sfx[cur];
    ctx.fillStyle = '#080d1e'; ctx.fillRect(0, 0, PW, 64);
    for (let l = 1; l <= 7; l++) { ctx.fillStyle = '#141d3a'; ctx.fillRect(0, 64 - l * 8, PW, 1); }
    for (let i = 0; i < SFX_STEPS; i++) {
      const v = s.steps[i * 4 + 2], w = s.steps[i * 4 + 1];
      ctx.fillStyle = v ? WCOL[w] : '#222c55';
      ctx.fillRect(i * CW + 2, 64 - Math.max(1, v) * 8 + 1, CW - 4, Math.max(1, v) * 8 - 1);
    }
  }
  function drawSlots() {
    for (let n = 0; n < 64; n++) {
      const cv = slotCvs[n]; if (!cv) continue;
      const ctx = cv.getContext('2d'); const s = app.cart.sfx[n];
      ctx.fillStyle = '#0a1028'; ctx.fillRect(0, 0, 40, 18);
      for (let i = 0; i < SFX_STEPS; i++) {
        const v = s.steps[i * 4 + 2]; if (!v) continue;
        const p = s.steps[i * 4]; const h = 2 + Math.round((p / 63) * 14);
        ctx.fillStyle = WCOL[s.steps[i * 4 + 1]]; ctx.globalAlpha = 0.5 + v / 14;
        ctx.fillRect(Math.floor(i * 1.25), 18 - h, 1, h);
      }
      ctx.globalAlpha = 1;
    }
  }
  function drawWaveIcon(cv, w) {
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#080d1e'; ctx.fillRect(0, 0, 32, 16);
    ctx.strokeStyle = WCOL[w]; ctx.lineWidth = 1.5; ctx.beginPath();
    let seed = 7;
    for (let x = 0; x < 32; x++) {
      const ph = (x / 16) % 1; let y;
      switch (w) { case 0: y = Math.sin(ph * 6.283); break; case 1: y = 1 - 4 * Math.abs(ph - 0.5); break; case 2: y = 2 * ph - 1; break; case 3: y = ph < 0.5 ? 1 : -1; break; case 4: y = ph < 0.25 ? 1 : -1; break; case 5: y = ph < 0.125 ? 1 : -1; break;
        case 6: seed = (seed * 16807) % 2147483647; y = (seed / 2147483647) * 2 - 1; break; default: y = (Math.sin(ph * 6.283) + 0.5 * Math.sin(ph * 12.566) + 0.3 * Math.sin(ph * 25.1)) * 0.62; }
      const py = 8 - y * 6; if (x === 0) ctx.moveTo(x, py); else ctx.lineTo(x, py);
    }
    ctx.stroke();
  }

  $effect(() => { app.rev.sfx; app.rev.cart; cur; hoverStep; if (pitchCv) untrack(redraw); });
  $effect(() => { app.rev.cart; hist.reset(); });

  // ---------- editing ----------
  const stepAt = (e, cv) => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(SFX_STEPS - 1, Math.floor(((e.clientX - r.left) / r.width) * SFX_STEPS))); };
  const pitchAtY = (e) => { const r = pitchCv.getBoundingClientRect(); return Math.max(0, Math.min(ROWS - 1, ROWS - 1 - Math.floor(((e.clientY - r.top) / r.height) * ROWS))); };
  function setPitchStep(i, p, erase) {
    const s = app.cart.sfx[cur]; const o = i * 4;
    if (erase) { s.steps[o + 2] = 0; return; }
    const was = s.steps[o + 2];
    s.steps[o] = p;
    if (was === 0 || paintAll) { s.steps[o + 1] = brush.wave; s.steps[o + 3] = brush.fx; }
    if (was === 0) s.steps[o + 2] = brush.vol || 1;
  }
  function preview(i) {
    const s = app.cart.sfx[cur]; const o = i * 4;
    if (!s.steps[o + 2]) return;
    app.audio.ensure(); app.audio.setCart(app.cart);
    app.audio.synth.previewStep(s.steps[o], s.steps[o + 1], s.steps[o + 2], 0);
  }
  function pDown(e) {
    pitchCv.setPointerCapture?.(e.pointerId);
    const i = stepAt(e, pitchCv), p = pitchAtY(e); const erase = e.button === 2;
    drag = { kind: 'pitch', erase };
    setPitchStep(i, p, erase); if (!erase) preview(i); redraw();
  }
  function pMove(e) {
    const i = stepAt(e, pitchCv), p = pitchAtY(e);
    hoverStep = i; hoverPitch = p;
    if (drag && drag.kind === 'pitch') { const before = app.cart.sfx[cur].steps[i * 4]; setPitchStep(i, p, drag.erase); if (!drag.erase && before !== p) preview(i); drawPitch(); drawVol(); }
  }
  function vDown(e) { volCv.setPointerCapture?.(e.pointerId); drag = { kind: 'vol' }; vSet(e); }
  function vMove(e) { if (drag && drag.kind === 'vol') vSet(e); else hoverStep = stepAt(e, volCv); }
  function vSet(e) {
    const r = volCv.getBoundingClientRect(); const i = stepAt(e, volCv);
    const v = Math.max(0, Math.min(7, Math.round((1 - (e.clientY - r.top) / r.height) * 8)));
    const o = i * 4; const s = app.cart.sfx[cur];
    s.steps[o + 2] = v;
    if (v > 0 && s.steps[o + 1] === 0 && s.steps[o] === 0 && !s.steps[o + 3]) { s.steps[o + 1] = brush.wave; }
    redraw();
  }
  function up() { if (drag) { drag = null; commit(); } }
  function setLane(kind, i) { const s = app.cart.sfx[cur]; s.steps[i * 4 + (kind === 'wave' ? 1 : 3)] = kind === 'wave' ? brush.wave : brush.fx; commit(); }
  let laneDrag = null;
  function laneDown(kind, i, e) { e.currentTarget.releasePointerCapture?.(e.pointerId); laneDrag = kind; const s = app.cart.sfx[cur]; s.steps[i * 4 + (kind === 'wave' ? 1 : 3)] = kind === 'wave' ? brush.wave : brush.fx; app.touch('sfx'); redraw(); }
  function laneEnter(kind, i, e) { if (e.buttons === 1 && laneDrag === kind) { const s = app.cart.sfx[cur]; s.steps[i * 4 + (kind === 'wave' ? 1 : 3)] = kind === 'wave' ? brush.wave : brush.fx; app.touch('sfx'); redraw(); } }
  function laneUp() { if (laneDrag) { laneDrag = null; commit(); } }

  function setSpeed(v) { app.cart.sfx[cur].speed = Math.max(1, Math.min(32, +v || 1)); commit(); }
  function setLoop(which, v) { const s = app.cart.sfx[cur]; v = Math.max(0, Math.min(32, +v || 0)); if (which === 's') s.loopStart = v; else s.loopEnd = v; commit(); }
  function transpose(d) { const s = app.cart.sfx[cur]; for (let i = 0; i < SFX_STEPS; i++) { s.steps[i * 4] = Math.max(0, Math.min(63, s.steps[i * 4] + d)); } commit(); }
  function clearSfx() { const s = app.cart.sfx[cur]; s.steps.fill(0); s.loopStart = 0; s.loopEnd = 0; s.speed = 8; commit(); }
  function copySfx() { const s = app.cart.sfx[cur]; clipSfx = { speed: s.speed, ls: s.loopStart, le: s.loopEnd, st: s.steps.slice() }; app.status = `Copied SFX ${cur}.`; }
  function pasteSfx() { if (!clipSfx) { app.status = 'Nothing copied yet.'; return; } const s = app.cart.sfx[cur]; s.speed = clipSfx.speed; s.loopStart = clipSfx.ls; s.loopEnd = clipSfx.le; s.steps.set(clipSfx.st); commit(); }
  function reverse() { const s = app.cart.sfx[cur]; const a = s.steps.slice(); for (let i = 0; i < SFX_STEPS; i++) for (let k = 0; k < 4; k++) s.steps[i * 4 + k] = a[(SFX_STEPS - 1 - i) * 4 + k]; commit(); }

  // ---------- generators ----------
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const GEN = {
    Coin() { const p = R(30, 40); return { speed: 3, steps: [[p, 3, 6, 0], [p + 12, 3, 6, 0], [p + 12, 3, 4, 5]] }; },
    Laser() { const st = []; const p0 = R(48, 58); for (let i = 0; i < 10; i++) st.push([Math.max(4, p0 - i * 5), R(0, 1) ? 2 : 3, 6 - Math.floor(i / 3), 0]); return { speed: 2, steps: st }; },
    Boom() { const st = []; for (let i = 0; i < 20; i++) st.push([Math.max(0, 22 - i), 6, Math.max(1, 7 - Math.floor(i / 3)), i < 2 ? 0 : 3]); return { speed: 4, steps: st }; },
    Jump() { const st = []; const p = R(20, 28); for (let i = 0; i < 6; i++) st.push([p + i * 3, 3, 5 - Math.floor(i / 3), 0]); return { speed: 2, steps: st }; },
    Power() { const st = []; const p = R(24, 32); [0, 4, 7, 12, 16, 19, 24].forEach((d, i) => st.push([p + d, 4, 6 - Math.floor(i / 3), 0])); return { speed: 3, steps: st }; },
    Hit() { return { speed: 3, steps: [[R(14, 24), 6, 7, 3], [R(8, 14), 6, 4, 5]] }; },
    Blip() { return { speed: 3, steps: [[R(36, 52), 1, 6, 0], [R(36, 52), 1, 3, 5]] }; },
    Siren() { const st = []; for (let i = 0; i < 16; i++) st.push([i % 2 ? 40 : 34, 3, 5, 1]); return { speed: 5, steps: st }; },
    Random() { const st = []; const n = R(4, 20); for (let i = 0; i < n; i++) st.push([R(10, 55), R(0, 7), R(2, 7), R(0, 3) === 0 ? R(1, 7) : 0]); return { speed: R(2, 9), steps: st }; },
  };
  function generate(name) {
    const g = GEN[name](); const s = app.cart.sfx[cur];
    s.steps.fill(0); s.speed = g.speed; s.loopStart = 0; s.loopEnd = 0;
    g.steps.slice(0, 32).forEach((st, i) => s.steps.set(st, i * 4));
    commit(); play();
  }

  // ---------- playback ----------
  function play() {
    app.audio.ensure(); app.audio.setCart(app.cart);
    app.audio.synth.playSfx(cur, 0);
    loopPoll();
  }
  function stopPlay() { app.audio.synth.stopChannel(-1); playStep = -1; }
  function loopPoll() {
    cancelAnimationFrame(raf);
    const f = () => {
      const s = app.audio.synth.sfxv[0];
      if (s.idx === cur) { playStep = Math.floor(s.t / Math.max(1, app.cart.sfx[cur].speed)); raf = requestAnimationFrame(f); }
      else playStep = -1;
    };
    raf = requestAnimationFrame(f);
  }
  const playing = $derived(playStep >= 0);

  function onKey(e) {
    if (app.tab !== 'sfx' || app.modal || app.confirm) return;
    const t = e.target && e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    if (e.code === 'Space' && !e.ctrlKey) { e.preventDefault(); document.activeElement?.blur?.(); if (playing) stopPlay(); else play(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight') { cur = Math.min(63, cur + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { cur = Math.max(0, cur - 1); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { cur = Math.min(63, cur + 8); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { cur = Math.max(0, cur - 8); e.preventDefault(); }
    else if (/^[1-8]$/.test(e.key)) brush.wave = +e.key - 1;
  }

  onMount(() => {
    app.register('sfx', hist);
    waveIcons.forEach((cv, i) => cv && drawWaveIcon(cv, i));
    redraw();
    return () => cancelAnimationFrame(raf);
  });
</script>

<svelte:window onkeydown={onKey} onpointerup={() => { up(); laneUp(); }} />

<div class="sx">
  <section class="slots">
    <div class="label">SFX slots</div>
    <div class="grid">
      {#each { length: 64 } as _, n}
        <button class="slot" class:on={cur === n} class:used={app.cart.sfx[n].steps.some((v, i) => i % 4 === 2 && v)} onclick={() => (cur = n)} aria-label="SFX {n}" data-slot={n}>
          <canvas width="40" height="18" bind:this={slotCvs[n]}></canvas>
          <i>{n}</i>
        </button>
      {/each}
    </div>
  </section>

  <section class="main">
    <div class="bar">
      <button class="btn primary" onclick={() => (playing ? stopPlay() : play())} title="Play / stop (Space)">{playing ? '■ Stop' : '▶ Play'}</button>
      <span class="label">Slot</span><b class="cn">{cur}</b>
      <label class="num"><span class="label">Speed</span><input type="range" min="1" max="32" value={sfx.speed} oninput={(e) => (app.cart.sfx[cur].speed = +e.target.value, app.touch('sfx'))} onchange={() => commit()} aria-label="Speed" /><b>{sfx.speed}</b></label>
      <label class="num"><span class="label">Loop</span>
        <input class="field n" type="number" min="0" max="32" value={sfx.loopStart} onchange={(e) => setLoop('s', e.target.value)} aria-label="Loop start" />
        <input class="field n" type="number" min="0" max="32" value={sfx.loopEnd} onchange={(e) => setLoop('e', e.target.value)} aria-label="Loop end" /></label>
      <span class="sp"></span>
      <button class="btn small" onclick={() => hist.undo()} title="Undo (Ctrl+Z)">↶</button>
      <button class="btn small" onclick={() => hist.redo()} title="Redo (Ctrl+Y)">↷</button>
    </div>

    <div class="tools">
      <label class="chk"><input type="checkbox" bind:checked={paintAll} /> brush overwrites wave/fx when editing pitch</label>
      <span class="sp"></span>
      <button class="btn small" onclick={copySfx}>Copy</button>
      <button class="btn small" onclick={pasteSfx}>Paste</button>
      <button class="btn small" onclick={() => transpose(1)}>+1</button>
      <button class="btn small" onclick={() => transpose(-1)}>−1</button>
      <button class="btn small" onclick={() => transpose(12)}>+12</button>
      <button class="btn small" onclick={() => transpose(-12)}>−12</button>
      <button class="btn small" onclick={reverse}>Reverse</button>
      <button class="btn small danger" onclick={clearSfx}>Clear</button>
    </div>
    <div class="tools gens">
      <span class="label">Generate</span>
      {#each Object.keys(GEN) as g}<button class="btn small warn" onclick={() => generate(g)} data-gen={g}>{g}</button>{/each}
    </div>
    <div class="brushes">
      <div class="grp"><span class="label">Wave (1-8)</span>
        <div class="wv">
          {#each WAVE_NAMES as w, i}
            <button class="wb" class:on={brush.wave === i} onclick={() => (brush.wave = i)} title={w} aria-label="Wave {w}" data-wave={i}>
              <canvas width="32" height="16" bind:this={waveIcons[i]}></canvas><i>{w}</i>
            </button>
          {/each}
        </div>
      </div>
      <div class="grp"><span class="label">Volume</span>
        <div class="vv">{#each [1, 2, 3, 4, 5, 6, 7] as v}<button class="vb" class:on={brush.vol === v} onclick={() => (brush.vol = v)} aria-label="Volume {v}">{v}</button>{/each}</div>
      </div>
      <div class="grp"><span class="label">Effect</span>
        <div class="fv">{#each FX_NAMES as f, i}<button class="fb" class:on={brush.fx === i} onclick={() => (brush.fx = i)} title={f} aria-label="Effect {f}" data-fx={i}>{i}<i>{f}</i></button>{/each}</div>
      </div>
    </div>

    <div class="editor">
      <div class="pw">
        <canvas bind:this={pitchCv} width={PW} height={PH} class="pitch" aria-label="Pitch editor"
          onpointerdown={pDown} onpointermove={pMove} onpointerleave={() => { hoverStep = -1; hoverPitch = -1; }} oncontextmenu={(e) => e.preventDefault()}></canvas>
        {#if playStep >= 0}<div class="ph" style="left:{playStep * CW}px;height:{PH}px"></div>{/if}
      </div>
      <div class="lane"><span class="ll label">Vol</span>
        <div class="pw"><canvas bind:this={volCv} width={PW} height="64" class="vol" aria-label="Volume editor" onpointerdown={vDown} onpointermove={vMove}></canvas>
          {#if playStep >= 0}<div class="ph" style="left:{playStep * CW}px;height:64px"></div>{/if}</div>
      </div>
      <div class="lane"><span class="ll label">Wave</span>
        <div class="cells">{#each { length: SFX_STEPS } as _, i}<button class="cell" style="background:{sfx.steps[i * 4 + 2] ? WCOL[sfx.steps[i * 4 + 1]] : '#161f45'}" onpointerdown={(e) => laneDown('wave', i, e)} onpointerenter={(e) => laneEnter('wave', i, e)} aria-label="Wave of step {i}">{sfx.steps[i * 4 + 2] ? sfx.steps[i * 4 + 1] + 1 : ''}</button>{/each}</div>
      </div>
      <div class="lane"><span class="ll label">FX</span>
        <div class="cells">{#each { length: SFX_STEPS } as _, i}<button class="cell fxc" class:has={sfx.steps[i * 4 + 3] > 0 && sfx.steps[i * 4 + 2] > 0} onpointerdown={(e) => laneDown('fx', i, e)} onpointerenter={(e) => laneEnter('fx', i, e)} aria-label="Effect of step {i}">{sfx.steps[i * 4 + 2] && sfx.steps[i * 4 + 3] ? sfx.steps[i * 4 + 3] : ''}</button>{/each}</div>
      </div>
      <div class="readout">
        {#if hoverStep >= 0}Step <b>{hoverStep}</b> · {pitchName(sfx.steps[hoverStep * 4])} ({Math.round(pitchFreq(sfx.steps[hoverStep * 4]))} Hz) · {WAVE_NAMES[sfx.steps[hoverStep * 4 + 1]]} · vol {sfx.steps[hoverStep * 4 + 2]} · {FX_NAMES[sfx.steps[hoverStep * 4 + 3]]}
          {#if hoverPitch >= 0} <span class="dim">| cursor pitch {pitchName(hoverPitch)}</span>{/if}
        {:else}<span class="dim">Click or drag to draw pitch · right-click removes a note · lanes below paint volume, wave and effect · Space plays</span>{/if}
      </div>
    </div>

  </section>
</div>

<style>
  .sx { display: flex; flex-direction: column; gap: 10px; padding: 10px 12px; flex: 1; min-width: 0; overflow: auto; align-items: flex-start; }
  .slots { flex: none; width: 748px; max-width: 100%; display: flex; flex-direction: column; gap: 4px; }
  .grid { display: grid; grid-template-columns: repeat(16, 1fr); gap: 2px; }
  .slot { position: relative; background: var(--bg2); border: 2px solid var(--line); padding: 0; cursor: pointer; line-height: 0; }
  .slot canvas { width: 100%; height: 20px; display: block; opacity: .55; }
  .slot.used canvas { opacity: 1; }
  .slot i { position: absolute; top: 1px; left: 3px; font-style: normal; font-size: 9px; color: var(--muted); line-height: 1; text-shadow: 0 0 3px #000; }
  .slot.on { border-color: var(--beak); background: var(--bg4); }
  .slot:hover { border-color: var(--ice); }
  .main { flex: none; width: 748px; display: flex; flex-direction: column; gap: 8px; }
  .bar { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
  .cn { color: var(--beak); font-size: 18px; font-family: var(--pixel); min-width: 2ch; }
  .sp { flex: 1; }
  .num { display: flex; gap: 6px; align-items: center; }
  .num b { color: var(--ice); min-width: 2ch; }
  .num input[type='range'] { width: 140px; }
  .field.n { width: 56px; min-height: 24px; padding: 1px 4px; }
  .brushes { display: flex; gap: 10px 16px; flex-wrap: wrap; background: var(--bg2); border: 2px solid var(--line); padding: 8px; }
  .grp { display: flex; flex-direction: column; gap: 4px; }
  .wv, .vv, .fv { display: flex; gap: 3px; }
  .wb { background: var(--bg0); border: 2px solid var(--line); padding: 2px; cursor: pointer; display: flex; flex-direction: column; align-items: center; line-height: 1; }
  .wb canvas { width: 36px; height: 18px; image-rendering: auto; }
  .wb i, .fb i { font-style: normal; font-size: 8px; color: var(--muted); margin-top: 1px; }
  .wb.on, .vb.on, .fb.on { border-color: var(--beak); background: var(--bg4); }
  .vb { width: 26px; height: 34px; background: var(--bg0); border: 2px solid var(--line); cursor: pointer; font-family: var(--pixel); }
  .fb { min-width: 40px; height: 34px; background: var(--bg0); border: 2px solid var(--line); cursor: pointer; font-family: var(--pixel); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 0 2px; }
  .editor { background: var(--bg2); border: 2px solid var(--line); padding: 10px; display: flex; flex-direction: column; gap: 6px; width: fit-content; max-width: 100%; overflow-x: auto; }
  .pw { position: relative; line-height: 0; width: 704px; }
  .editor > .pw { margin-left: 44px; }
  canvas.pitch, canvas.vol { width: 704px; display: block; cursor: crosshair; touch-action: none; border: 1px solid var(--line); }
  canvas.pitch { height: 256px; }
  canvas.vol { height: 64px; }
  .ph { position: absolute; top: 0; width: 22px; background: #ffffff30; border-left: 2px solid #fff; pointer-events: none; }
  .lane { display: flex; align-items: center; gap: 6px; }
  .ll { width: 38px; flex: none; }
  .lane .pw { margin: 0; }
  .cells { display: flex; width: 704px; }
  .cell { width: 22px; height: 20px; border: 1px solid #0a1030; padding: 0; color: #04122a; font-size: 10px; cursor: pointer; font-weight: 700; }
  .cell.fxc { background: #161f45; color: var(--ice); }
  .cell.fxc.has { background: var(--ember); color: #1a0a00; }
  .readout { min-height: 20px; color: var(--ice); font-size: 11px; padding-left: 44px; }
  .readout b { color: var(--beak); } .dim { color: var(--dim); }
  .tools { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .chk { color: var(--muted); display: flex; gap: 5px; align-items: center; }
  .gens { padding: 0; }
</style>
