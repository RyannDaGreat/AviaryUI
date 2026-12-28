<script>
  import { onMount, tick } from 'svelte';
  import { ui } from '../store.svelte.js';
  import Icon from './Icon.svelte';

  let { id, label = '', icon = '', title = '', items = [], align = 'left', btnClass = 'btn ghost', caret = true } = $props();
  let btn = $state(null);
  let pop = $state(null);
  let pos = $state({ left: 0, top: 0, right: 0, maxH: 420 });
  const open = $derived(ui.openMenu === id);

  async function toggle() {
    if (open) { ui.openMenu = null; return; }
    const r = btn.getBoundingClientRect();
    pos = { left: r.left, right: Math.max(8, window.innerWidth - r.right), top: r.bottom + 6, maxH: Math.max(160, window.innerHeight - r.bottom - 16) };
    ui.openMenu = id;
    await tick();
    pop?.querySelector('button:not(:disabled)')?.focus();
  }
  function choose(it) {
    if (it.disabled) return;
    ui.openMenu = null;
    it.action?.();
  }
  function onkey(e) {
    if (e.key === 'Escape') { ui.openMenu = null; btn?.focus(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const els = [...pop.querySelectorAll('button:not(:disabled)')];
      const i = els.indexOf(document.activeElement);
      const n = e.key === 'ArrowDown' ? (i + 1) % els.length : (i - 1 + els.length) % els.length;
      els[n]?.focus();
    }
  }
  onMount(() => {
    const down = (e) => {
      if (ui.openMenu !== id) return;
      if (pop && pop.contains(e.target)) return;
      if (btn && btn.contains(e.target)) return;
      ui.openMenu = null;
    };
    window.addEventListener('pointerdown', down, true);
    return () => window.removeEventListener('pointerdown', down, true);
  });
</script>

<button bind:this={btn} class={btnClass} {title} aria-haspopup="menu" aria-expanded={open} aria-label={title || label} data-menu-btn={id} onclick={toggle}>
  {#if icon}<Icon name={icon} />{/if}
  {#if label}<span>{label}</span>{/if}
  {#if caret && label}<Icon name="down" size={14} />{/if}
</button>

{#if open}
  <div class="pop" role="menu" tabindex="-1" bind:this={pop} onkeydown={onkey}
    style="top:{pos.top}px; {align === 'right' ? `right:${pos.right}px` : `left:${Math.min(pos.left, window.innerWidth - 270)}px`}; max-height:{pos.maxH}px">
    {#each items as it}
      {#if it.divider}
        <div class="div"></div>
      {:else if it.heading}
        <div class="head">{it.heading}</div>
      {:else if it.note}
        <div class="note">{it.note}</div>
      {:else}
        <button class="item" role="menuitem" disabled={it.disabled} onclick={() => choose(it)}>
          <span class="chk">{#if it.check}<Icon name="check" size={14} />{/if}</span>
          <span class="lab">{it.label}</span>
          {#if it.hint}<span class="hint">{it.hint}</span>{/if}
        </button>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .pop {
    position: fixed; z-index: 200; min-width: 230px; max-width: min(340px, 94vw); overflow: auto;
    background: var(--panel); color: var(--text); border: 1px solid var(--line-2); border-radius: 12px; padding: 6px;
    box-shadow: var(--shadow); animation: pop 0.12s ease-out;
  }
  @keyframes pop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } to { opacity: 1; transform: none; } }
  .item {
    display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; border: 0; background: none; padding: 7px 10px;
    border-radius: 7px; font-size: 13.5px;
  }
  .item:hover:not(:disabled), .item:focus-visible { background: var(--accent-soft); outline: none; }
  .item:disabled { opacity: 0.45; cursor: default; }
  .chk { width: 14px; display: inline-grid; place-items: center; color: var(--accent); }
  .lab { flex: 1; }
  .hint { color: var(--muted); font-size: 12px; font-family: var(--mono); }
  .div { height: 1px; background: var(--line); margin: 5px 4px; }
  .head { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); padding: 6px 10px 3px; }
  .note { font-size: 12px; color: var(--muted); padding: 4px 10px 6px; line-height: 1.4; max-width: 300px; }
</style>
