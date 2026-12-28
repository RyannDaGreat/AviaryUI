<script>
  import { S, begin, end, touch, edit, setKfEase, clipById } from '../lib/store.svelte.js';
  import { evalKeyframes, EASE_LIST, ease, BEZIER_PRESETS } from '../lib/easing.js';
  import { PARAMS, parseKey, setKeyframe, paramAt, paramBounds } from '../lib/project.js';
  import { EFFECTS } from '../lib/effects.js';
  import { clamp } from '../lib/util.js';

  let { clip } = $props();
  const GW = 292, GH = 168, PX = 30, PY = 12;
  let cv = $state();
  let bz = $state();

  const keys = $derived(Object.keys(clip.kf).filter((k) => clip.kf[k] && clip.kf[k].length));
  const key = $derived(keys.includes(S.graphKey) ? S.graphKey : keys[0] || null);
  const kfs = $derived(key ? clip.kf[key] : []);
  const sel = $derived(S.graphSel >= 0 && S.graphSel < kfs.length ? S.graphSel : -1);

  function label(k) {
    const f = parseKey(k);
    if (f) {
      const fx = clip.fx.find((x) => x.id === f.fx);
      if (!fx) return k;
      const def = EFFECTS[fx.type];
      const pd = def.params.find((p) => p.k === f.name);
      return `${def.name} · ${pd ? pd.l : f.name}`;
    }
    return PARAMS[k] ? PARAMS[k].l : k;
  }

  const range = $derived.by(() => {
    if (!kfs.length) return [0, 1];
    let mn = Infinity, mx = -Infinity;
    for (const k of kfs) { mn = Math.min(mn, k.v); mx = Math.max(mx, k.v); }
    for (let i = 0; i <= 40; i++) { const v = evalKeyframes(kfs, (clip.dur * i) / 40); mn = Math.min(mn, v); mx = Math.max(mx, v); }
    if (mx - mn < 1e-6) { mn -= 0.5; mx += 0.5; }
    const pad = (mx - mn) * 0.15;
    return [mn - pad, mx + pad];
  });

  const tx = (t) => PX + (t / clip.dur) * (GW - PX - 6);
  const vy = (v) => PY + (1 - (v - range[0]) / (range[1] - range[0])) * (GH - 2 * PY);
  const xt = (x) => clamp(((x - PX) / (GW - PX - 6)) * clip.dur, 0, clip.dur);
  const yv = (y) => range[0] + (1 - (y - PY) / (GH - 2 * PY)) * (range[1] - range[0]);

  $effect(() => {
    S.rev; S.time; S.graphSel; range;
    const g = cv && cv.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, GW, GH);
    g.fillStyle = '#0a101b';
    g.fillRect(0, 0, GW, GH);
    if (!kfs.length) {
      g.fillStyle = '#6f82a8'; g.font = '12px system-ui, sans-serif';
      g.fillText('No animated parameters.', 14, 40);
      g.fillText('Click a ◇ keyframe button next to any', 14, 62);
      g.fillText('parameter to start animating it.', 14, 80);
      return;
    }
    g.strokeStyle = '#1b2840'; g.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = PY + (i / 4) * (GH - 2 * PY);
      g.beginPath(); g.moveTo(PX, y); g.lineTo(GW - 6, y); g.stroke();
      g.fillStyle = '#6f82a8'; g.font = '9px ui-monospace, monospace';
      const v = range[1] - (i / 4) * (range[1] - range[0]);
      g.fillText(Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2), 2, y + 3);
    }
    for (let i = 0; i <= 4; i++) {
      const x = PX + (i / 4) * (GW - PX - 6);
      g.beginPath(); g.moveTo(x, PY); g.lineTo(x, GH - PY); g.stroke();
    }
    // curve
    g.strokeStyle = '#5ad1ff'; g.lineWidth = 2;
    g.beginPath();
    for (let x = PX; x <= GW - 6; x += 2) {
      const v = evalKeyframes(kfs, xt(x));
      x === PX ? g.moveTo(x, vy(v)) : g.lineTo(x, vy(v));
    }
    g.stroke();
    // playhead
    const lt = S.time - clip.start;
    if (lt >= 0 && lt <= clip.dur) { g.strokeStyle = '#ff5d73'; g.beginPath(); g.moveTo(tx(lt), PY); g.lineTo(tx(lt), GH - PY); g.stroke(); }
    kfs.forEach((k, i) => {
      const x = tx(k.t), y = vy(k.v);
      g.save(); g.translate(x, y); g.rotate(Math.PI / 4);
      g.fillStyle = i === sel ? '#fff' : '#ffd23f'; g.strokeStyle = '#3a2a00'; g.lineWidth = 1.5;
      g.fillRect(-5, -5, 10, 10); g.strokeRect(-5, -5, 10, 10);
      g.restore();
    });
  });

  function clampV(v) {
    const b = key ? paramBounds(clip, key) : null;
    return b ? clamp(v, b[0], b[1]) : v;
  }
  function pos(e) {
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * GW, ((e.clientY - r.top) / r.height) * GH];
  }
  function down(e) {
    cv.focus();
    if (!key) return;
    const [x, y] = pos(e);
    let idx = -1, bd = 12;
    kfs.forEach((k, i) => { const d = Math.hypot(tx(k.t) - x, vy(k.v) - y); if (d < bd) { bd = d; idx = i; } });
    S.graphSel = idx;
    if (idx < 0) return;
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    begin('Move keyframe');
    const k0 = key;
    const mv = (ev) => {
      const [mx, my] = pos(ev);
      const arr = clip.kf[k0];
      if (!arr || !arr[idx]) return;
      const prev = arr[idx - 1], next = arr[idx + 1];
      let t = xt(mx);
      t = clamp(t, prev ? prev.t + 0.01 : 0, next ? next.t - 0.01 : clip.dur);
      arr[idx].t = Math.round(t * 1000) / 1000;
      arr[idx].v = clampV(Math.round(yv(my) * 10000) / 10000);
      touch();
    };
    const up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); end(); };
    cv.addEventListener('pointermove', mv);
    cv.addEventListener('pointerup', up);
  }
  function dbl(e) {
    if (!key) return;
    const [x, y] = pos(e);
    const hitIdx = kfs.findIndex((k) => Math.hypot(tx(k.t) - x, vy(k.v) - y) < 10);
    if (hitIdx >= 0) return;
    const t = xt(x);
    edit('Add keyframe', (p) => {
      const c = p.clips.find((q) => q.id === clip.id);
      setKeyframe(c, key, Math.round(t * 1000) / 1000, clampV(evalKeyframes(c.kf[key], t)));
    });
  }
  function delSel() {
    if (sel < 0 || !key) return;
    const i = sel;
    edit('Delete keyframe', (p) => {
      const c = p.clips.find((q) => q.id === clip.id);
      c.kf[key].splice(i, 1);
      if (!c.kf[key].length) {
        delete c.kf[key];
      }
    });
    S.graphSel = -1;
  }
  function kdown(e) {
    if (e.key === 'Delete' || e.key === 'Backspace') { delSel(); e.preventDefault(); }
    e.stopPropagation();
  }
  function setSelVal(field, v) {
    if (sel < 0 || isNaN(v)) return;
    const i = sel;
    edit('Edit keyframe', (p) => {
      const c = p.clips.find((q) => q.id === clip.id);
      const k = c.kf[key][i];
      if (field === 't') {
        const arr = c.kf[key];
        k.t = clamp(v, arr[i - 1] ? arr[i - 1].t + 0.01 : 0, arr[i + 1] ? arr[i + 1].t - 0.01 : c.dur);
      } else k.v = clampV(v);
    }, { coalesce: 'kfval' + key + i });
  }

  function easePath(name, b) {
    let d = '';
    for (let i = 0; i <= 20; i++) { const u = i / 20; const y = ease(name, u, b); d += (i ? 'L' : 'M') + (u * 28 + 2).toFixed(1) + ' ' + (22 - y * 18 + 2).toFixed(1); }
    return d;
  }

  // Bezier editor
  const BZ = 128;
  const selEase = $derived(sel >= 0 ? kfs[sel].e || 'easeInOut' : null);
  const bez = $derived(sel >= 0 ? kfs[sel].b || BEZIER_PRESETS[selEase] || [0.42, 0, 0.58, 1] : [0.42, 0, 0.58, 1]);
  const bzx = (v) => 14 + v * (BZ - 28), bzy = (v) => BZ - 14 - v * (BZ - 28);
  function bzDown(e, which) {
    e.preventDefault();
    e.stopPropagation();
    if (sel < 0) return;
    const i = sel, k0 = key;
    begin('Edit easing curve');
    const r = bz.getBoundingClientRect();
    const mv = (ev) => {
      const k = clip.kf[k0] && clip.kf[k0][i];
      if (!k) return;
      const x = clamp(((ev.clientX - r.left) / r.width * BZ - 14) / (BZ - 28), 0, 1);
      const y = clamp((1 - ((ev.clientY - r.top) / r.height * BZ - 14) / (BZ - 28)), -0.6, 1.6);
      const b = [...(k.b || bez)];
      if (which === 1) { b[0] = Math.round(x * 100) / 100; b[1] = Math.round(y * 100) / 100; }
      else { b[2] = Math.round(x * 100) / 100; b[3] = Math.round(y * 100) / 100; }
      k.b = b; k.e = 'bezier';
      touch();
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); end(); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }
  function pickEase(name) {
    if (sel < 0) return;
    const b = name === 'bezier' ? [...bez] : BEZIER_PRESETS[name] ? [...BEZIER_PRESETS[name]] : undefined;
    setKfEase(clip.id, key, sel, name, name === 'bezier' ? b : undefined);
  }
</script>

<div class="ge">
  <div class="row">
    <select aria-label="Animated parameter" value={key} onchange={(e) => { S.graphKey = e.target.value; S.graphSel = -1; }} disabled={!keys.length}>
      {#each keys as k}<option value={k}>{label(k)}</option>{/each}
      {#if !keys.length}<option>— none —</option>{/if}
    </select>
    <button title="Delete selected keyframe" aria-label="Delete keyframe" disabled={sel < 0} onclick={delSel}>Delete key</button>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <canvas bind:this={cv} width={GW} height={GH} class="gc" data-own-keys tabindex="0" aria-label="Keyframe graph" onpointerdown={down} ondblclick={dbl} onkeydown={kdown}></canvas>
  <div class="hint dim">Drag keys to retime / change value · double-click the graph to add a key</div>

  {#if sel >= 0}
    <div class="sel">
      <label>Time <input type="number" step="0.01" value={kfs[sel].t.toFixed(2)} onchange={(e) => setSelVal('t', +e.target.value)} onkeydown={(e) => e.stopPropagation()} /></label>
      <label>Value <input type="number" step="0.01" value={+kfs[sel].v.toFixed(3)} onchange={(e) => setSelVal('v', +e.target.value)} onkeydown={(e) => e.stopPropagation()} /></label>
    </div>
    {#if sel < kfs.length - 1}
      <div class="panel-title" style="margin-top:6px">Easing to next key</div>
      <div class="eases">
        {#each EASE_LIST as [id, nm]}
          <button class={['eb', { on: selEase === id }]} title={nm} aria-label={nm} onclick={() => pickEase(id)}>
            <svg width="32" height="26" viewBox="0 0 32 26"><path d={id === 'bezier' ? easePath('bezier', bez) : easePath(id)} fill="none" stroke="currentColor" stroke-width="1.6" /></svg>
          </button>
        {/each}
      </div>
      <div class="ename">{EASE_LIST.find((x) => x[0] === selEase)?.[1]}</div>
      {#if selEase === 'bezier'}
        <svg class="bz" bind:this={bz} width={BZ} height={BZ} viewBox="0 0 {BZ} {BZ}">
          <rect x="14" y="14" width={BZ - 28} height={BZ - 28} fill="#0a101b" stroke="#2a3a5a" />
          <path d="M{bzx(0)} {bzy(0)} C {bzx(bez[0])} {bzy(bez[1])}, {bzx(bez[2])} {bzy(bez[3])}, {bzx(1)} {bzy(1)}" fill="none" stroke="#5ad1ff" stroke-width="2" />
          <line x1={bzx(0)} y1={bzy(0)} x2={bzx(bez[0])} y2={bzy(bez[1])} stroke="#ffd23f" />
          <line x1={bzx(1)} y1={bzy(1)} x2={bzx(bez[2])} y2={bzy(bez[3])} stroke="#ffd23f" />
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <circle cx={bzx(bez[0])} cy={bzy(bez[1])} r="6" fill="#ffd23f" stroke="#000a" onpointerdown={(e) => bzDown(e, 1)} style="cursor:grab" />
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <circle cx={bzx(bez[2])} cy={bzy(bez[3])} r="6" fill="#ffd23f" stroke="#000a" onpointerdown={(e) => bzDown(e, 2)} style="cursor:grab" />
        </svg>
        <div class="mono dim bzv">cubic-bezier({bez.map((x) => x.toFixed(2)).join(', ')})</div>
      {/if}
    {:else}
      <div class="hint dim">The last keyframe has no outgoing easing.</div>
    {/if}
  {:else if keys.length}
    <div class="hint dim" style="margin-top:6px">Select a keyframe to edit its easing curve.</div>
  {/if}
</div>

<style>
  .ge { display: flex; flex-direction: column; gap: 5px; }
  .row { display: flex; gap: 5px; }
  .row select { flex: 1; }
  .gc { width: 100%; max-width: 292px; border: 1px solid var(--line2); border-radius: 6px; touch-action: none; cursor: crosshair; }
  .hint { font-size: 10.5px; }
  .sel { display: flex; gap: 8px; }
  .sel label { display: flex; align-items: center; gap: 4px; color: var(--dim); }
  .sel input { width: 70px; font: 11px var(--mono); }
  .eases { display: grid; grid-template-columns: repeat(8, 1fr); gap: 3px; }
  .eb { padding: 1px; justify-content: center; color: var(--dim); }
  .eb.on { color: var(--accent); background: #17435c; border-color: var(--accent); }
  .ename { font-size: 11px; color: var(--accent); }
  .bz { background: var(--bg0); border: 1px solid var(--line2); border-radius: 6px; align-self: flex-start; touch-action: none; }
  .bzv { font-size: 10px; }
</style>
