<script>
  import {
    doc, ui, live, handles, setCell, setColName, addColumn, removeColumn, removeRow, removeItem, toggleHidden, addRegression, moveItem, duplicateItem,
  } from '../store.svelte.js';
  import Menu from './Menu.svelte';
  import Icon from './Icon.svelte';
  import StylePanel from './StylePanel.svelte';
  import { onDown } from './actions.js';

  let { item, index } = $props();
  const info = $derived(live.info[item.id]);
  let showStyle = $state(false);
  let root = $state(null);

  const rows = $derived(item.cols[0]?.cells.length ?? 0);

  $effect(() => {
    if (ui.focusId === item.id && root) {
      root.querySelector('input.h, input.c')?.focus();
      ui.focusId = null;
    }
  });

  function onCellKey(e, ci, ri) {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      root.querySelector(`[data-c="${ci}"][data-r="${ri + 1}"]`)?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      root.querySelector(`[data-c="${ci}"][data-r="${ri - 1}"]`)?.focus();
    }
  }

  const regMenu = $derived([
    { heading: 'Fit a model to the first two columns' },
    { label: 'Linear   y = m·x + b', action: () => addRegression(item.id, 'linear') },
    { label: 'Quadratic   y = a·x² + b·x + c', action: () => addRegression(item.id, 'quadratic') },
    { label: 'Exponential   y = a·eᵇˣ', action: () => addRegression(item.id, 'exponential') },
    { label: 'Power   y = a·xᵇ', action: () => addRegression(item.id, 'power') },
    { note: 'Or type your own, e.g. y_1 ~ a sin(b x_1) + c' },
  ]);
  const menuItems = $derived([
    { label: 'Style…', action: () => { showStyle = !showStyle; } },
    { label: 'Duplicate', action: () => duplicateItem(item.id) },
    { label: 'Move up', action: () => moveItem(item.id, -1), disabled: index === 0 },
    { label: 'Move down', action: () => moveItem(item.id, 1), disabled: index === doc.items.length - 1 },
    { divider: true },
    { label: 'Delete table', action: () => removeItem(item.id) },
  ]);
</script>

<div class={['row', { selected: ui.selectedId === item.id, off: item.hidden }]} bind:this={root} data-row={item.id} {@attach onDown(() => { ui.selectedId = item.id; })}>
  <div class="gutter">
    <span class="idx">{index + 1}</span>
    <button class={['dot', { hollow: item.hidden }]} style="--c:{item.color}" title={item.hidden ? 'Show' : 'Hide'} aria-label={item.hidden ? 'Show table' : 'Hide table'} onclick={() => toggleHidden(item.id)}></button>
  </div>
  <div class="body">
    <div class="grid" style="grid-template-columns: repeat({item.cols.length}, minmax(62px, 1fr)) 26px" role="table" aria-label="Data table">
      {#each item.cols as col, ci}
        <div class="hcell" role="columnheader">
          <input class={['h', { bad: info?.cols?.[ci]?.err }]} type="text" aria-label="Column {ci + 1} name" spellcheck="false" value={col.name}
            oninput={(e) => setColName(item.id, ci, e.target.value)} title={info?.cols?.[ci]?.err || 'Column name'} />
          {#if item.cols.length > 1}
            <button class="x" title="Remove column" aria-label="Remove column {col.name}" onclick={() => removeColumn(item.id, ci)}>×</button>
          {/if}
        </div>
      {/each}
      <button class="icon-btn addc" title="Add column" aria-label="Add column" onclick={() => addColumn(item.id)}><Icon name="plus" size={15} /></button>
      {#each Array(rows) as _, ri (ri)}
        {#each item.cols as col, ci}
          <input class={['c', { bad: info?.cols?.[ci]?.cellErr?.[ri] }]} type="text" inputmode="decimal" spellcheck="false" autocomplete="off" aria-label="{col.name} row {ri + 1}" data-c={ci} data-r={ri} value={col.cells[ri] ?? ''}
            title={info?.cols?.[ci]?.cellErr?.[ri] || ''}
            oninput={(e) => setCell(item.id, ci, ri, e.target.value)} onkeydown={(e) => onCellKey(e, ci, ri)} onfocus={() => { ui.selectedId = item.id; }} />
        {/each}
        <button class="x rowx" title="Delete row" aria-label="Delete row {ri + 1}" onclick={() => removeRow(item.id, ri)}>×</button>
      {/each}
    </div>
    {#each info?.cols || [] as c}
      {#if c.err}<div class="err-msg">{c.err}</div>{/if}
    {/each}
    <div class="tools">
      <Menu id={'reg-' + item.id} icon="chart" label="Regression" items={regMenu} btnClass="btn small" />
      <span class="hint">Drag the points on the graph to edit cells.</span>
    </div>
    {#if showStyle}<StylePanel {item} />{/if}
  </div>
  <div class="actions">
    <Menu id={'row-' + item.id} icon="more" title="More actions" items={menuItems} align="right" btnClass="icon-btn" caret={false} />
  </div>
</div>

<style>
  .row { position: relative; display: grid; grid-template-columns: 38px 1fr 34px; border-bottom: 1px solid var(--line); background: var(--panel); }
  .row.selected { background: var(--panel-2); box-shadow: inset 3px 0 0 var(--accent); }
  .row.off .grid { opacity: 0.5; }
  .gutter { display: flex; flex-direction: column; align-items: center; gap: 6px; padding-top: 10px; background: var(--panel-3); border-right: 1px solid var(--line); }
  .idx { font-size: 11px; color: var(--muted); }
  .dot { width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--c); background: var(--c); padding: 0; box-shadow: 0 0 0 2px var(--panel-3), 0 0 0 3px var(--line-2); }
  .dot.hollow { background: transparent; }
  .body { padding: 8px 6px 8px 10px; min-width: 0; }
  .grid { display: grid; gap: 4px; align-items: center; }
  .hcell { position: relative; }
  .h, .c {
    width: 100%; min-width: 0; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); padding: 4px 6px; font-family: var(--math); font-size: 15px;
  }
  .h { font-style: italic; font-weight: 600; background: var(--panel-3); }
  .c { font-family: var(--mono); font-size: 13px; font-variant-numeric: tabular-nums; }
  .h:focus, .c:focus { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); outline: none; }
  .bad { border-color: var(--danger) !important; background: color-mix(in srgb, var(--danger) 10%, var(--panel)); }
  .x { border: 0; background: none; color: var(--muted); width: 22px; height: 22px; border-radius: 50%; padding: 0; line-height: 1; font-size: 15px; opacity: 0; }
  .hcell .x { position: absolute; right: 2px; top: -9px; background: var(--panel); border: 1px solid var(--line-2); width: 16px; height: 16px; font-size: 12px; }
  .grid:hover .x, .x:focus-visible { opacity: 0.8; }
  .x:hover { color: var(--danger); opacity: 1 !important; }
  .addc { width: 24px; height: 24px; }
  .tools { display: flex; align-items: center; gap: 10px; margin-top: 8px; flex-wrap: wrap; }
  .hint { font-size: 11.5px; color: var(--muted); }
  .err-msg { margin-top: 4px; padding: 3px 8px; border-radius: 6px; font-size: 12px; color: var(--danger); background: color-mix(in srgb, var(--danger) 12%, transparent); }
  .actions { display: flex; align-items: flex-start; padding-top: 6px; opacity: 0.55; }
  .row:hover .actions, .row.selected .actions, .actions:focus-within { opacity: 1; }
</style>
