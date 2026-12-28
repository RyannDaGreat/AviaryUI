<script>
  import { TILE_DEFS, ENT_DEFS, ENT_CATS, TILE_ORDER_SOLID, TILE_ORDER_HAZARD, TILE_ORDER_DECOR } from '../lib/defs.js';
  import { iconCanvas } from '../lib/art.js';

  let { brush, theme, onpick } = $props();
  let tab = $state('solid');
  let hover = $state('');
  const tabs = [['solid', 'Blocks'], ['hazard', 'Hazards'], ['decor', 'Decor'], ['enemy', 'Enemies'], ['item', 'Items'], ['mech', 'Mechanics'], ['core', 'Core']];

  const items = $derived.by(() => {
    if (tab === 'solid') return TILE_ORDER_SOLID.map((id) => ({ kind: 'tile', id, label: TILE_DEFS[id].name }));
    if (tab === 'hazard') return TILE_ORDER_HAZARD.map((id) => ({ kind: 'tile', id, label: TILE_DEFS[id].name }));
    if (tab === 'decor') return TILE_ORDER_DECOR.map((id) => ({ kind: 'tile', id, label: TILE_DEFS[id].name }));
    return Object.keys(ENT_DEFS).filter((t) => ENT_DEFS[t].cat === tab).map((t) => ({ kind: 'ent', id: t, label: ENT_DEFS[t].label }));
  });

  const iconAttach = (it, th) => (node) => {
    node.textContent = '';
    try { node.appendChild(iconCanvas(it.kind, it.id, th, 32)); } catch (e) { node.textContent = '?'; }
  };
  const isSel = (it) => (it.kind === 'tile' ? brush.kind === 'tile' && brush.id === it.id : brush.kind === 'ent' && brush.type === it.id);
  function pick(it) { onpick(it.kind === 'tile' ? { kind: 'tile', id: it.id } : { kind: 'ent', type: it.id, props: {} }); }
  const curLabel = $derived(brush.kind === 'tile' ? TILE_DEFS[brush.id]?.name : ENT_DEFS[brush.type]?.label);
</script>

<div class="palette" data-testid="palette">
  <div class="tabs" role="tablist">
    {#each tabs as [id, label]}
      <button role="tab" aria-selected={tab === id} class={tab === id && 'on'} onclick={() => (tab = id)} data-testid={'ptab-' + id}>{label}</button>
    {/each}
    <span class="cur">Brush: <b>{curLabel}</b>{#if hover && hover !== curLabel} <span class="dim">· {hover}</span>{/if}</span>
  </div>
  <div class="grid">
    {#each items as it (it.kind + it.id)}
      <button class={['cell', isSel(it) && 'sel']} title={it.label} aria-label={it.label} data-testid={'pal-' + it.kind + '-' + it.id}
        onclick={() => pick(it)} onpointerenter={() => (hover = it.label)} onpointerleave={() => (hover = '')}>
        <span class="ic" {@attach iconAttach(it, theme)}></span>
      </button>
    {/each}
  </div>
</div>

<style>
  .palette { display: flex; flex-direction: column; height: 100%; min-height: 0; }
  .tabs { display: flex; gap: 2px; align-items: flex-end; padding: 0 8px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .tabs button { background: none; border: 1px solid transparent; border-bottom: none; padding: 5px 12px; border-radius: 8px 8px 0 0; color: var(--dim); font-weight: 600; font-size: 13px; }
  .tabs button:hover { color: var(--text); background: var(--bg2); }
  .tabs button.on { background: var(--bg3); color: var(--accent); border-color: var(--line2); }
  .cur { margin-left: auto; padding: 4px 8px; font-size: 12.5px; color: var(--dim); }
  .cur b { color: var(--accent2); }
  .grid { display: flex; flex-wrap: wrap; gap: 5px; padding: 8px; overflow-y: auto; align-content: flex-start; min-height: 0; }
  .cell { width: 46px; height: 46px; padding: 0; background: var(--bg0); border: 2px solid var(--line); border-radius: 8px; display: grid; place-items: center; }
  .cell:hover { border-color: var(--accent); background: var(--bg2); }
  .cell.sel { border-color: var(--accent2); background: #2a2210; box-shadow: 0 0 0 2px rgba(255,179,71,.25); }
  .ic { display: grid; place-items: center; width: 32px; height: 32px; }
  .ic :global(canvas) { width: 32px; height: 32px; image-rendering: pixelated; }
</style>
