<script>
  import { app } from '../lib/app.svelte.js';
  import Icon from './Icon.svelte';
  import ExprInput from './ExprInput.svelte';

  const icons = { sketch: 'sketch', extrude: 'extrude', revolve: 'revolve', fillet: 'fillet', pattern: 'patternL', mirror: 'mirror', move: 'move' };
  const feats = $derived(app.features);
  const res = $derived((app.resultRev, app.result));
  let renaming = $state(null);
  const selF = $derived(app.selected);

  function iconFor(f) {
    if (f.type === 'extrude' && f.op === 'cut') return 'cut';
    if (f.type === 'fillet' && f.mode === 'chamfer') return 'chamfer';
    if (f.type === 'pattern' && f.kind === 'circular') return 'patternC';
    return icons[f.type] || 'body';
  }
  function badge(f) { const s = app.statusOf(f.id); return s ? s.state : null; }
  function onSelect(f) { app.selId = f.id; }
  function onDbl(f) { if (f.type === 'sketch') app.enterSketch(f.id); else renaming = f.id; }
  function paramVal(name) { return app.scope[name]; }
  const fmt = (v) => (v === undefined ? '' : (Math.round(v * 10000) / 10000).toString());
  const pv = (p, i) => { app.resultRev; return fmt(app.scope[p.name]); };
</script>

<div class="tabs" role="tablist">
  <button class={[{ 'on': app.leftTab === 'features' }]} role="tab" aria-selected={app.leftTab === 'features'} onclick={() => (app.leftTab = 'features')}>Features</button>
  <button role="tab" aria-selected={app.leftTab === 'params'} onclick={() => (app.leftTab = 'params')}>Parameters <span class={['cnt', { 'on': app.leftTab === 'params' }]}>{app.params.length}</span></button>
</div>

{#if app.leftTab === 'features'}
  <div class="tree" data-testid="feature-tree">
    <div class="origin"><Icon name="grid" size={14} /> Origin · planes XY XZ YZ</div>
    {#each feats as f, i (f.id)}
      {#if app.rollback === i}<div class="rb" title="Features below are rolled back">▶ rollback marker — features below are not built</div>{/if}
      <div class={['item', { 'sel': app.selId === f.id, 'sup': f.suppressed, 'rolled': app.statusOf(f.id)?.state === 'rolled' }]} role="button" tabindex="0"
        onclick={() => onSelect(f)} ondblclick={() => onDbl(f)} onkeydown={(e) => { if (e.key === 'Enter') onSelect(f); }} data-feature={f.id}>
        <span class="ic"><Icon name={iconFor(f)} size={16} /></span>
        {#if renaming === f.id}
          <input class="rn" value={f.name} onclick={(e) => e.stopPropagation()} oninput={(e) => app.rename(f.id, e.currentTarget.value)}
            onblur={() => (renaming = null)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') renaming = null; }} />
        {:else}
          <span class="nm">{f.name}</span>
        {/if}
        {#if badge(f) === 'error'}<span class="b err" title={app.statusOf(f.id).msg}>✖</span>{/if}
        {#if badge(f) === 'warn'}<span class="b warn" title={app.statusOf(f.id).msg}>⚠</span>{/if}
        {#if f.type === 'sketch'}
          <button class="mini" title={f.hidden ? 'Show sketch' : 'Hide sketch'} onclick={(e) => { e.stopPropagation(); app.toggleHide(f.id); }}><Icon name={f.hidden ? 'eyeoff' : 'eye'} size={14} /></button>
        {/if}
      </div>
    {/each}
    {#if app.rollback === feats.length}<div class="rb">▶ rollback marker</div>{/if}
    {#if !feats.length}<p class="empty">No features yet.<br />Use <b>Sketch</b> in the toolbar to begin.</p>{/if}
    {#if app.selId}
            {#if selF}
        <div class="actions">
          {#if selF.type === 'sketch'}<button title="Edit sketch (Enter)" onclick={() => app.enterSketch(selF.id)}><Icon name="sketch" size={14} /></button>{/if}
          <button title="Move up" onclick={() => app.moveFeature(selF.id, -1)}><Icon name="up" size={14} /></button>
          <button title="Move down" onclick={() => app.moveFeature(selF.id, 1)}><Icon name="down" size={14} /></button>
          <button title={selF.suppressed ? 'Unsuppress' : 'Suppress'} onclick={() => app.toggleSuppress(selF.id)}><Icon name={selF.suppressed ? 'eyeoff' : 'eye'} size={14} /></button>
          <button title="Duplicate" onclick={() => app.duplicateFeature(selF.id)}><Icon name="copy" size={14} /></button>
          <button title={app.rollback === app.featureIndex(selF.id) + 1 ? 'Clear rollback' : 'Roll the model back to just after this feature'}
            onclick={() => app.setRollback(app.rollback === app.featureIndex(selF.id) + 1 ? null : app.featureIndex(selF.id) + 1)}>⏪</button>
          <button class="del" title="Delete (Del)" onclick={() => app.deleteFeature(selF.id)}><Icon name="trash" size={14} /></button>
        </div>
      {/if}
    {/if}
    {#if res && res.bodies.length}
      <div class="sect">Bodies</div>
      {#each res.bodies as b}
        <div class="bd"><i style="background:{b.color}"></i>{b.name || b.id}</div>
      {/each}
    {/if}
  </div>
{:else}
  <div class="params" data-testid="param-table">
    <div class="phead"><span>Name</span><span>Expression</span><span></span></div>
    {#each app.params as p, i (i)}
      <div class="prow">
        <input class="pn" aria-label="Parameter name" value={p.name} oninput={(e) => app.edit('pn' + i, () => { p.name = e.currentTarget.value.replace(/[^A-Za-z0-9_]/g, ''); })} />
        <ExprInput value={p.expr} label={'Value of ' + p.name} suffix="" oninput={(v) => app.edit('pe' + i, () => { p.expr = v; })} />
        <button class="mini" title="Delete parameter" onclick={() => app.deleteParam(i)}><Icon name="x" size={13} /></button>
        <div class="pnote">
          <span class="val">= {pv(p, i)}</span>
          <input class="note" placeholder="note" aria-label="Note" value={p.note || ''} oninput={(e) => app.edit('pt' + i, () => { p.note = e.currentTarget.value; })} />
        </div>
        {#if app.result?.paramErrors[p.name]}<div class="perr">⚠ {app.result.paramErrors[p.name]}</div>{/if}
      </div>
    {/each}
    <button class="add" onclick={() => app.addParam()}><Icon name="plus" size={14} /> Add parameter</button>
    <p class="hint">Parameters can be used in any numeric field and in sketch dimensions: <code>width/2</code>, <code>sin(30)*r</code>. Edit a value and the model rebuilds.</p>
  </div>
{/if}

<style>
  .tabs { display: flex; border-bottom: 1px solid var(--line); }
  .tabs button { flex: 1; background: none; border: 0; color: var(--muted); padding: 9px 4px; font-size: 12.5px; cursor: pointer; border-bottom: 2px solid transparent; }
  .tabs button.on { color: var(--text); border-bottom-color: var(--accent); }
  .cnt { background: var(--field); border-radius: 9px; padding: 0 6px; font-size: 11px; }
  .tree { padding: 6px; overflow: auto; flex: 1; }
  .origin { color: var(--muted); font-size: 12px; padding: 6px 8px; display: flex; gap: 6px; align-items: center; }
  .item { display: flex; align-items: center; gap: 7px; padding: 6px 8px; border-radius: 6px; cursor: pointer; font-size: 13px; border: 1px solid transparent; }
  .item:hover { background: #ffffff0d; }
  .item.sel { background: #4fc3f722; border-color: #4fc3f766; }
  .item.sup { opacity: .45; text-decoration: line-through; }
  .item.rolled { opacity: .35; }
  .ic { color: var(--accent); display: grid; }
  .nm { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .b { font-size: 12px; }
  .b.err { color: var(--bad); } .b.warn { color: #ffcc66; }
  .mini { background: none; border: 0; color: var(--muted); cursor: pointer; padding: 2px; border-radius: 4px; display: grid; }
  .mini:hover { color: var(--text); background: #ffffff14; }
  .rn { flex: 1; background: var(--field); color: var(--text); border: 1px solid var(--accent); border-radius: 4px; padding: 2px 5px; font-size: 13px; }
  .rb { font-size: 11px; color: var(--accent2); padding: 3px 8px; border-top: 2px solid var(--accent2); margin: 2px 0; }
  .actions { display: flex; gap: 4px; padding: 8px 4px; margin-top: 6px; border-top: 1px solid var(--line); flex-wrap: wrap; }
  .actions button { background: var(--field); border: 1px solid var(--line); color: var(--text); border-radius: 5px; padding: 4px 7px; cursor: pointer; display: grid; place-items: center; font-size: 12px; }
  .actions button:hover { border-color: var(--accent); }
  .actions .del:hover { border-color: var(--bad); color: var(--bad); }
  .empty { color: var(--muted); font-size: 13px; text-align: center; margin: 24px 8px; line-height: 1.6; }
  .sect { margin: 14px 8px 4px; font-size: 11px; text-transform: uppercase; letter-spacing: .1em; color: var(--muted); }
  .bd { display: flex; align-items: center; gap: 8px; padding: 3px 10px; font-size: 13px; }
  .bd i { width: 11px; height: 11px; border-radius: 3px; display: block; }
  .params { padding: 8px; overflow: auto; flex: 1; }
  .phead { display: grid; grid-template-columns: 78px 1fr 20px; gap: 6px; font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; padding: 0 2px 6px; }
  .prow { display: grid; grid-template-columns: 78px 1fr 20px; gap: 6px; align-items: center; margin-bottom: 4px; }
  .pn { background: var(--field); border: 1px solid var(--line); border-radius: 5px; color: var(--accent2); padding: 5px 6px; font: 13px ui-monospace, monospace; min-width: 0; }
  .pn:focus, .note:focus { outline: none; border-color: var(--accent); }
  .pnote { grid-column: 1 / -1; display: grid; grid-template-columns: 78px 1fr; gap: 6px; margin-bottom: 8px; align-items: center; }
  .val { font-size: 11px; color: var(--accent); text-align: right; font-family: ui-monospace, monospace; }
  .note { background: transparent; border: 0; border-bottom: 1px dotted var(--line); color: var(--muted); font-size: 11.5px; padding: 2px 2px; min-width: 0; }
  .perr { grid-column: 1 / -1; color: var(--bad); font-size: 11.5px; }
  .add { width: 100%; margin-top: 6px; background: var(--field); color: var(--text); border: 1px dashed var(--line); border-radius: 6px; padding: 7px; cursor: pointer; display: flex; gap: 6px; justify-content: center; align-items: center; }
  .add:hover { border-color: var(--accent); }
  .hint { color: var(--muted); font-size: 12px; line-height: 1.5; margin-top: 14px; }
  code { background: var(--field); padding: 1px 5px; border-radius: 4px; color: var(--accent2); }
</style>
