<script>
  import { doc, ui, setText, removeItem, moveItem, duplicateItem } from '../store.svelte.js';
  import Menu from './Menu.svelte';
  import Icon from './Icon.svelte';
  import { onDown } from './actions.js';

  let { item, index } = $props();
  let ta = $state(null);
  function fitHeight() {
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 2 + 'px';
  }
  $effect(() => { void item.text; void ta; requestAnimationFrame(fitHeight); });

  $effect(() => {
    if (ui.focusId === item.id && ta) { ta.focus(); ui.focusId = null; }
  });

  const menuItems = $derived([
    { label: 'Duplicate', action: () => duplicateItem(item.id) },
    { label: 'Move up', action: () => moveItem(item.id, -1), disabled: index === 0 },
    { label: 'Move down', action: () => moveItem(item.id, 1), disabled: index === doc.items.length - 1 },
    { divider: true },
    { label: 'Delete note', action: () => removeItem(item.id) },
  ]);
</script>

<div class={['row', 'note', { selected: ui.selectedId === item.id }]} data-row={item.id} {@attach onDown(() => { ui.selectedId = item.id; })}>
  <div class="gutter"><span class="idx">{index + 1}</span><Icon name="note" size={16} /></div>
  <div class="body">
    <textarea bind:this={ta} rows="1" aria-label="Note {index + 1}" placeholder="Write a note…" value={item.text} oninput={(e) => setText(item.id, e.target.value)}
      onkeydown={(e) => { if (e.key === 'Backspace' && ta.value === '') { e.preventDefault(); removeItem(item.id); } }}></textarea>
  </div>
  <div class="actions">
    <Menu id={'row-' + item.id} icon="more" title="More actions" items={menuItems} align="right" btnClass="icon-btn" caret={false} />
  </div>
</div>

<style>
  .row { display: grid; grid-template-columns: 38px 1fr 34px; border-bottom: 1px solid var(--line); background: color-mix(in srgb, var(--accent-2) 7%, var(--panel)); }
  .row.selected { box-shadow: inset 3px 0 0 var(--accent-2); }
  .gutter { display: flex; flex-direction: column; align-items: center; gap: 6px; padding-top: 10px; background: var(--panel-3); border-right: 1px solid var(--line); color: var(--accent-2); }
  .idx { font-size: 11px; color: var(--muted); }
  .body { padding: 8px 8px 8px 10px; }
  textarea { width: 100%; resize: none; border: 0; background: transparent; font-family: var(--sans); font-size: 13.5px; line-height: 1.45; padding: 2px 2px; outline: none; color: var(--text); }
  textarea:focus { background: var(--panel); border-radius: 6px; box-shadow: 0 0 0 2px var(--accent-soft); }
  .actions { padding-top: 6px; opacity: 0.55; }
  .row:hover .actions, .actions:focus-within { opacity: 1; }
</style>
