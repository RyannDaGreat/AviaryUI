<script>
  // items: [{label, shortcut, action, disabled, sep, hint}]
  let { label, items, isOpen = false, anyOpen = false, ontoggle, onhover, onclose } = $props();
  let root;
  function pick(it) {
    onclose?.();
    if (!it.disabled && it.action) it.action();
  }
  function onwin(e) {
    if (isOpen && root && !root.contains(e.target)) onclose?.();
  }
</script>

<svelte:window onpointerdown={onwin} />

<div class="menu" bind:this={root}>
  <button class="mbtn pix" class:open={isOpen} onclick={() => ontoggle?.()} onpointerenter={() => { if (anyOpen && !isOpen) onhover?.(); }} aria-haspopup="menu" aria-expanded={isOpen}>{label}</button>
  {#if isOpen}
    <div class="drop" role="menu">
      {#each items as it}
        {#if it.sep}
          <div class="sep"></div>
        {:else}
          <button class="item" role="menuitem" disabled={it.disabled} onclick={() => pick(it)} title={it.hint || ''}>
            <span class="il">{it.label}</span>
            {#if it.shortcut}<span class="kbd">{it.shortcut}</span>{/if}
          </button>
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .menu { position: relative; }
  .mbtn { background: transparent; border: 2px solid transparent; color: var(--snow); padding: 5px 10px; cursor: pointer; font-size: 11px; }
  .mbtn:hover, .mbtn.open { background: var(--bg3); border-color: var(--line2); color: var(--ice); }
  .drop { position: absolute; top: 100%; left: 0; min-width: 270px; z-index: 200; background: var(--bg2); border: 2px solid var(--ice); box-shadow: 4px 4px 0 #000a; padding: 3px; max-height: 78vh; overflow: auto; }
  .item { display: flex; width: 100%; justify-content: space-between; align-items: center; gap: 16px; background: transparent; border: 0; padding: 5px 8px; text-align: left; cursor: pointer; color: var(--snow); font-size: 12px; }
  .item:hover:not(:disabled) { background: var(--bg4); color: var(--beak); }
  .item:disabled { color: var(--dim); cursor: default; }
  .sep { height: 2px; background: var(--line); margin: 3px 0; }
</style>
