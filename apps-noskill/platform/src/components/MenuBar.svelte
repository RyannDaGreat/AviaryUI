<script>
  // menus: [{label, items:[{label, shortcut, action, disabled, sep, check}]}]
  let { menus = [] } = $props();
  let open = $state(-1);
  function toggle(i) { open = open === i ? -1 : i; }
  function hover(i) { if (open >= 0) open = i; }
  function run(it) { open = -1; if (!it.disabled && it.action) it.action(); }
  function away(e) { if (open >= 0 && !e.target.closest('.menubar')) open = -1; }
  function key(e) { if (e.key === 'Escape' && open >= 0) { open = -1; e.stopPropagation(); } }
</script>

<svelte:window onpointerdown={away} onkeydown={key} />
<nav class="menubar" aria-label="Main menu">
  {#each menus as m, i}
    <div class="menu">
      <button class={['top', open === i && 'on']} onclick={() => toggle(i)} onpointerenter={() => hover(i)} aria-haspopup="menu" aria-expanded={open === i} data-testid={'menu-' + m.label.toLowerCase()}>{m.label}</button>
      {#if open === i}
        <div class="drop" role="menu">
          {#each m.items as it}
            {#if it.sep}<hr />
            {:else}
              <button role="menuitem" disabled={it.disabled} onclick={() => run(it)} data-testid={'mi-' + it.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}>
                <span class="chk">{it.check === undefined ? '' : it.check ? '✓' : ''}</span>
                <span class="lbl">{it.label}</span>
                {#if it.shortcut}<span class="sc">{it.shortcut}</span>{/if}
              </button>
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  {/each}
</nav>

<style>
  .menubar { display: flex; gap: 2px; }
  .menu { position: relative; }
  .top { background: none; border: none; padding: 6px 11px; border-radius: 6px; font-weight: 600; color: var(--text); }
  .top:hover, .top.on { background: var(--bg3); }
  .drop { position: absolute; top: 100%; left: 0; min-width: 250px; background: #14204a; border: 1px solid var(--line2); border-radius: 10px; padding: 5px; z-index: 40; box-shadow: 0 14px 40px rgba(0,0,0,.55); max-height: 80vh; overflow: auto; }
  .drop button { display: flex; width: 100%; align-items: center; gap: 6px; text-align: left; background: none; border: none; padding: 6px 10px; border-radius: 6px; font-size: 13.5px; }
  .drop button:hover:not(:disabled) { background: var(--bg3); }
  .drop button:disabled { opacity: 0.4; }
  .chk { width: 14px; color: var(--accent); }
  .lbl { flex: 1; }
  .sc { color: var(--dim); font: 11px ui-monospace, Consolas, monospace; }
  hr { border: none; border-top: 1px solid var(--line); margin: 4px 2px; }
</style>
