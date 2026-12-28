<script>
  import { ui } from './state.svelte.js';
  import { actionById, formatKeys } from './actions.js';
  import { demos } from '../demos/index.js';

  const menus = [
    { id: 'file', label: 'File', items: ['file.save', 'file.saveAs', 'file.open', 'file.import', 'file.export', 'file.download', '-', 'file.new', 'file.newFile', 'file.rename', 'file.delete', '-', 'file.start'] },
    { id: 'edit', label: 'Edit', items: ['edit.undo', 'edit.redo', '-', 'edit.find', 'edit.replace', 'edit.goto', '-', 'edit.comment', 'edit.duplicate'] },
    { id: 'run', label: 'Run', items: ['run.run', 'run.auto', 'run.clear', 'run.console'] },
    { id: 'view', label: 'View', items: ['view.theme', 'view.layout', '-', 'view.fontUp', 'view.fontDown', 'view.fontReset', '-', 'view.nextFile', 'view.prevFile', '-', 'view.palette', 'view.help'] },
    { id: 'demos', label: 'Demos', items: demos.map((d) => 'demo.' + d.id) },
  ];

  let bar = $state();

  const isOff = (id) => {
    const a = actionById(id);
    return !!(a.enabled && !a.enabled());
  };
  const isChecked = (id) => {
    const a = actionById(id);
    return !!(a.checked && a.checked());
  };

  function toggle(id) {
    ui.menu = ui.menu === id ? null : id;
  }
  function hover(id) {
    if (ui.menu && ui.menu !== id) ui.menu = id;
  }
  function run(id) {
    ui.menu = null;
    const a = actionById(id);
    if (a && (!a.enabled || a.enabled())) setTimeout(() => a.run(), 0);
  }

  function onwindowdown(e) {
    if (ui.menu && bar && !bar.contains(e.target)) ui.menu = null;
  }

  function focusItem(menuEl, dir) {
    const items = Array.from(menuEl.querySelectorAll('[role=menuitem]:not([disabled])'));
    const i = items.indexOf(document.activeElement);
    const n = items.length;
    items[(i + dir + n) % n]?.focus();
  }

  function onkeydown(e, mid) {
    const idx = menus.findIndex((m) => m.id === mid);
    if (e.key === 'Escape') {
      ui.menu = null;
      bar.querySelector(`[data-menu=${mid}]`)?.focus();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nm = menus[(idx + (e.key === 'ArrowRight' ? 1 : -1) + menus.length) % menus.length];
      ui.menu = nm.id;
      queueMicrotask(() => bar.querySelector(`[data-menu=${nm.id}]`)?.focus());
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const dd = bar.querySelector('.dropdown');
      if (dd) focusItem(dd, e.key === 'ArrowDown' ? 1 : -1);
    }
  }
</script>

<svelte:window onmousedown={onwindowdown} />

<nav class="menubar" bind:this={bar} aria-label="Main menu">
  {#each menus as m (m.id)}
    <div class="menu" role="none" onkeydown={(e) => onkeydown(e, m.id)}>
      <button
        class={['top', ui.menu === m.id && 'open']}
        data-menu={m.id}
        aria-haspopup="menu"
        aria-expanded={ui.menu === m.id}
        onclick={() => toggle(m.id)}
        onmouseenter={() => hover(m.id)}
        onkeydown={(e) => {
          if ((e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') && ui.menu !== m.id) {
            e.preventDefault();
            ui.menu = m.id;
            queueMicrotask(() => bar.querySelector('.dropdown [role=menuitem]')?.focus());
          }
        }}
      >
        {m.label}
      </button>
      {#if ui.menu === m.id}
        <div class="dropdown" role="menu" aria-label={m.label}>
          {#each m.items as id, i (id + i)}
            {#if id === '-'}
              <div class="sep" role="separator"></div>
            {:else}
              <button class="item" role="menuitem" disabled={isOff(id)} data-action={id} onclick={() => run(id)}>
                <span class="chk">{isChecked(id) ? '✓' : ''}</span>
                <span class="lbl">{actionById(id).label.replace(/^Open demo: /, '')}</span>
                <span class="keys">{formatKeys(actionById(id).keys[0] || '')}</span>
              </button>
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  {/each}
</nav>

<style>
  .menubar {
    display: flex;
    gap: 2px;
  }
  .menu {
    position: relative;
  }
  .top {
    background: transparent;
    color: var(--fg);
    border: 0;
    padding: 6px 10px;
    border-radius: 6px;
    font: inherit;
    cursor: pointer;
  }
  .top:hover,
  .top.open {
    background: var(--hover);
  }
  .dropdown {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    min-width: 270px;
    z-index: 50;
    background: var(--panel);
    border: 1px solid var(--border-strong);
    border-radius: 10px;
    padding: 5px;
    box-shadow: var(--shadow);
  }
  .item {
    display: flex;
    width: 100%;
    gap: 8px;
    align-items: center;
    background: transparent;
    color: var(--fg);
    border: 0;
    padding: 6px 10px 6px 6px;
    border-radius: 6px;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .item:hover:not(:disabled),
  .item:focus-visible {
    background: var(--accent-soft);
    outline: none;
  }
  .item:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .chk {
    width: 14px;
    color: var(--accent);
    text-align: center;
  }
  .lbl {
    flex: 1;
  }
  .keys {
    color: var(--muted);
    font-size: 12px;
    margin-left: 18px;
  }
  .sep {
    height: 1px;
    background: var(--border);
    margin: 5px 4px;
  }
</style>
