<script>
  import { app } from '../lib/app.svelte.js';
  import { isDim } from '../lib/model.js';
  import { constraintLabel } from '../lib/sketchops.js';
  import ExprInput from './ExprInput.svelte';
  import Icon from './Icon.svelte';

  const sk = $derived(app.sketch);
  const solve = $derived(app.solveInfo);
  const dims = $derived(sk ? sk.constraints.filter(isDim) : []);
  const cons = $derived(sk ? sk.constraints.filter((c) => !isDim(c)) : []);
  const bad = $derived(new Set(solve?.conflicts || []));
  const statusText = $derived.by(() => {
    if (!solve) return ['', ''];
    if (solve.status === 'full') return ['ok', 'Fully constrained'];
    if (solve.status === 'under') return ['warn', `Under-constrained · ${solve.dof} degree${solve.dof === 1 ? '' : 's'} of freedom`];
    if (solve.status === 'over') return ['warn', 'Redundant constraints (still solvable)'];
    return ['err', 'Conflicting constraints'];
  });
  const label = (c) => ({ distance: 'Distance', hdist: 'Horizontal', vdist: 'Vertical', radius: 'Radius', diameter: 'Diameter', angle: 'Angle' }[c.type] || c.type);
  function del(id) { app.sketchApply((s) => { s.constraints = s.constraints.filter((c) => c.id !== id); }); }
  function setExpr(c, v) { app.sketchApply((s) => { const x = s.constraints.find((k) => k.id === c.id); if (x) x.expr = v; }, 'dim' + c.id); }
  const toggleCons = () => app.sketchApply((s) => {
    for (const id of app.sketchSel) { const e = s.entities.find((x) => x.id === id); if (e && e.type !== 'point') e.construction = !e.construction; }
  });
  const fmt = (v) => (Math.round((v ?? 0) * 1000) / 1000).toString();
</script>

<div class="sp" data-testid="sketch-panel">
  <div class="head"><h3>{sk?.name}</h3><span class="type">sketch</span></div>
  <div class="status {statusText[0]}" data-testid="sketch-status">{statusText[1]}</div>
  {#if solve && solve.status === 'conflict'}
    <div class="note">Highlighted constraints cannot all be satisfied. Delete one below, or undo (Ctrl+Z).</div>
  {/if}
  <div class="row"><label for="skname">Name</label><input id="skname" value={sk?.name} oninput={(e) => app.rename(sk.id, e.currentTarget.value)} /></div>
  <div class="row"><label for="skoff">Plane offset</label><ExprInput id="skoff" value={sk?.plane?.offset ?? '0'} suffix=" mm" label="Plane offset" oninput={(v) => app.edit('skoff', () => { sk.plane.offset = v; })} /></div>

  <div class="opts">
    <label class="chk"><input type="checkbox" bind:checked={app.snapOn} /> Snap to grid</label>
    <label class="chk"><input type="checkbox" bind:checked={app.autoCon} /> Auto horizontal/vertical</label>
    <label class="chk"><input type="checkbox" bind:checked={app.showConstraints} /> Show constraint glyphs</label>
  </div>
  <div class="btns">
    <button onclick={toggleCons} disabled={!app.sketchSel.length} title="Toggle selected curves between normal and construction geometry">Construction</button>
    <button onclick={() => window.__sketchDelete?.()} disabled={!app.sketchSel.length}><Icon name="trash" size={13} /> Delete</button>
  </div>

  <h4>Dimensions <span class="cnt">{dims.length}</span></h4>
  {#each dims as c (c.id)}
    <div class={['drow', { 'bad': bad.has(c.id), 'sel': app.sketchSel.includes(c.id) }]}>
      <button class="nm" onclick={() => (app.sketchSel = [c.id])}>{label(c)}</button>
      <ExprInput value={c.expr ?? fmt(c.value)} label={label(c) + ' value'} suffix={c.type === 'angle' ? '°' : ''} oninput={(v) => setExpr(c, v)} />
      <button class="x" title="Delete dimension" onclick={() => del(c.id)}><Icon name="x" size={12} /></button>
    </div>
  {:else}
    <p class="muted">None yet. Use the Dimension tool (D) and click geometry.</p>
  {/each}

  <h4>Constraints <span class="cnt">{cons.length}</span></h4>
  <div class="clist">
    {#each cons as c (c.id)}
      <div class={['crow', { 'bad': bad.has(c.id), 'sel': app.sketchSel.includes(c.id) }]}>
        <button class="nm" onclick={() => (app.sketchSel = [c.id])}>{constraintLabel(c.type)}</button>
        <span class="refs">{c.refs.join(' · ')}</span>
        <button class="x" title="Delete constraint" onclick={() => del(c.id)}><Icon name="x" size={12} /></button>
      </div>
    {:else}
      <p class="muted">None yet. Select geometry and use the constraint buttons.</p>
    {/each}
  </div>
</div>

<style>
  .sp { padding: 12px 14px 24px; overflow: auto; height: 100%; }
  h3 { margin: 0; font-size: 15px; }
  h4 { margin: 16px 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
  .head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; }
  .type { font-size: 11px; text-transform: uppercase; letter-spacing: .1em; color: var(--accent); }
  .status { padding: 7px 10px; border-radius: 6px; font-size: 13px; font-weight: 600; margin-bottom: 8px; }
  .status.ok { background: #1f4a32; color: #9df0b8; border: 1px solid #3b8f5c; }
  .status.warn { background: #473a17; color: #ffe29a; border: 1px solid #9a7d2c; }
  .status.err { background: #4a1d22; color: #ffc9cd; border: 1px solid #a1424a; }
  .note { font-size: 12px; color: #ffb4b4; margin-bottom: 8px; }
  .row { display: grid; grid-template-columns: 90px 1fr; gap: 8px; align-items: center; margin: 7px 0; }
  label { font-size: 12px; color: var(--muted); }
  .row input:not([type='checkbox']) { background: var(--field); border: 1px solid var(--line); border-radius: 5px; color: var(--text); padding: 5px 7px; font-size: 13px; min-width: 0; }
  .opts { display: flex; flex-direction: column; gap: 4px; margin: 10px 0 2px; }
  .chk { display: flex; gap: 8px; align-items: center; font-size: 12.5px; color: var(--text); }
  .btns { display: flex; gap: 8px; margin: 10px 0; }
  .cnt { background: var(--field); border-radius: 9px; padding: 0 6px; font-size: 11px; color: var(--text); }
  .drow { display: grid; grid-template-columns: 80px 1fr 22px; gap: 6px; align-items: center; margin-bottom: 5px; padding: 3px; border-radius: 6px; border: 1px solid transparent; }
  .drow.sel, .crow.sel { border-color: var(--accent2); }
  .drow.bad, .crow.bad { background: #4a1d2255; border-color: #a1424a; }
  .crow { display: grid; grid-template-columns: 92px 1fr 22px; gap: 6px; align-items: center; padding: 3px; border-radius: 6px; border: 1px solid transparent; font-size: 12px; }
  .nm { background: none; border: 0; color: var(--text); text-align: left; cursor: pointer; font-size: 12.5px; padding: 3px 0; }
  .refs { color: var(--muted); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .x { background: none; border: 0; color: var(--muted); cursor: pointer; display: grid; place-items: center; }
  .x:hover { color: var(--bad); }
  .muted { color: var(--muted); font-size: 12.5px; }
  .clist { max-height: 40vh; overflow: auto; }
</style>
