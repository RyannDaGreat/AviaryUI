<script>
  import { app } from '../lib/store.svelte.js';
  let { id, label, items = [], align = 'left' } = $props();
  const open = $derived(app.ui.menu === id);
  const hasChecks = $derived(items.some((i) => 'checked' in i));

  function toggle() { app.ui.menu = open ? '' : id; }
  function hover() { if (app.ui.menu && app.ui.menu !== id) app.ui.menu = id; }
  function run(it) {
    if (it.disabled) return;
    app.ui.menu = '';
    if (it.action) it.action();
  }
  function keynav(e) {
    if (!open) return;
    const btns = [...e.currentTarget.querySelectorAll('.menu-item:not(:disabled)')];
    if (!btns.length) return;
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
    else if (e.key === 'Escape') { app.ui.menu = ''; }
  }
  function openKey(e) {
    if (e.key === 'ArrowDown' && !open) { app.ui.menu = id; }
  }
</script>

<div class="menu-wrap" data-menu role="presentation" onkeydown={keynav}>
  <button class="menu-btn" aria-haspopup="menu" aria-expanded={open} onclick={toggle} onmouseenter={hover} onkeydown={openKey}>{label}</button>
  {#if open}
    <div class="menu {align}" role="menu" aria-label={label}>
      {#each items as it, i (i)}
        {#if it.sep}
          <div class="menu-sep" role="separator"></div>
        {:else if it.head}
          <div class="menu-head">{it.head}</div>
        {:else}
          <button class="menu-item" role="menuitem" disabled={it.disabled} onclick={() => run(it)}>
            {#if hasChecks}<span class="check">{it.checked ? '✓' : ''}</span>{/if}
            <span class="grow">{it.label}{#if it.sub}<small style="display:block;color:var(--muted);font-size:11.5px">{it.sub}</small>{/if}</span>
            {#if it.kbd}<kbd>{it.kbd}</kbd>{/if}
          </button>
        {/if}
      {/each}
    </div>
  {/if}
</div>
