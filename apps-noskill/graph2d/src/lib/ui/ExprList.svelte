<script>
  import { doc, ui, addItem, undo, redo, playAll, anyPlaying } from '../store.svelte.js';
  import ExprRow from './ExprRow.svelte';
  import TableRow from './TableRow.svelte';
  import NoteRow from './NoteRow.svelte';
  import Keypad from './Keypad.svelte';
  import Icon from './Icon.svelte';
  import Menu from './Menu.svelte';

  const addMenu = [
    { label: 'Expression', hint: 'Alt+N', action: () => addItem('expr') },
    { label: 'Table', hint: 'Alt+T', action: () => addItem('table') },
    { label: 'Note', action: () => addItem('note') },
  ];
</script>

<div class="list-wrap">
  <div class="toolbar">
    <button class="btn primary small" onclick={() => addItem('expr')} aria-label="Add expression" title="Add expression (Alt+N)"><Icon name="plus" size={15} /> Expression</button>
    <Menu id="add-more" label="" icon="down" title="Add table or note" items={addMenu} btnClass="icon-btn" caret={false} />
    <span class="sp"></span>
    <button class="icon-btn" title="Play / pause all sliders (Space)" aria-label="Play or pause all sliders" onclick={playAll}><Icon name={anyPlaying() ? 'pause' : 'play'} size={16} /></button>
    <button class="icon-btn" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!ui.canUndo} onclick={undo}><Icon name="undo" /></button>
    <button class="icon-btn" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!ui.canRedo} onclick={redo}><Icon name="redo" /></button>
    <button class={['icon-btn', { on: ui.keypad }]} title="Math keypad" aria-label="Toggle math keypad" aria-pressed={ui.keypad} onclick={() => { ui.keypad = !ui.keypad; }}><Icon name="keyboard" /></button>
  </div>

  <div class="items" role="list" aria-label="Expression list">
    {#each doc.items as item, i (item.id)}
      {#if item.type === 'table'}
        <TableRow {item} index={i} />
      {:else if item.type === 'note'}
        <NoteRow {item} index={i} />
      {:else}
        <ExprRow {item} index={i} />
      {/if}
    {/each}
    <div class="end">
      <button class="btn ghost small" onclick={() => addItem('expr')}><Icon name="plus" size={14} /> Add expression</button>
      <button class="btn ghost small" onclick={() => addItem('table')}><Icon name="table" size={14} /> Table</button>
      <button class="btn ghost small" onclick={() => addItem('note')}><Icon name="note" size={14} /> Note</button>
    </div>
  </div>
  {#if ui.keypad}<Keypad />{/if}
</div>

<style>
  .list-wrap { display: flex; flex-direction: column; height: 100%; min-height: 0; }
  .toolbar { display: flex; align-items: center; gap: 2px; padding: 8px 8px; border-bottom: 1px solid var(--line); background: var(--panel); }
  .sp { flex: 1; }
  .icon-btn.on { background: var(--accent-soft); color: var(--accent); }
  .items { flex: 1; overflow-y: auto; overflow-x: hidden; min-height: 0; background: var(--panel); }
  .end { padding: 14px 10px 90px; display: flex; gap: 4px; flex-wrap: wrap; color: var(--muted); }
</style>
