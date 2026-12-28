<script>
  import MenuList from './MenuList.svelte';
  import { COMMANDS, displayKey, runCommand } from '../lib/commands.js';
  import { openDemo } from '../lib/io.js';

  let { items, onclose, x = null, y = null } = $props();
  let openSub = $state(-1);

  function norm(it) {
    if (it === '-' || it.sep) return { sep: true };
    if (typeof it === 'string') {
      const c = COMMANDS[it];
      if (!c) return { label: it, disabled: true };
      return {
        label: c.label, shortcut: displayKey(c.keys), disabled: c.enabled ? !c.enabled() : false,
        checked: c.checked ? c.checked() : undefined, run: () => runCommand(it),
      };
    }
    if (it.items) return { label: it.label, sub: it.items };
    if (it.demo) return { label: it.label, hint: it.hint, run: () => openDemo(it.demo) };
    if (it.cmd) {
      const c = COMMANDS[it.cmd];
      return { label: it.label || c.label, shortcut: displayKey(c.keys), disabled: c.enabled ? !c.enabled() : false, run: () => runCommand(it.cmd) };
    }
    return it;
  }

  const list = $derived(items.map(norm));

  function pick(it) {
    if (it.disabled || it.sub) return;
    onclose && onclose();
    it.run && it.run();
  }
</script>

<div class="menu" role="menu" style={x != null ? `left:${x}px;top:${y}px;position:fixed` : ''}>
  {#each list as it, i}
    {#if it.sep}
      <div class="sep"></div>
    {:else}
      <div class={["item", (it.disabled) && 'disabled', (it.danger) && 'danger']} role="menuitem" tabindex="-1"
        onmouseenter={() => (openSub = it.sub ? i : -1)}
        onpointerdown={(e) => e.stopPropagation()}
        onclick={() => pick(it)} onkeydown={() => {}}>
        <span class="chk">{#if it.checked}✓{/if}</span>
        <span class="lbl">{it.label}{#if it.hint}<small>{it.hint}</small>{/if}</span>
        {#if it.sub}<span class="arrow">▸</span>{:else if it.shortcut}<span class="key">{it.shortcut}</span>{/if}
        {#if it.sub && openSub === i}
          <div class="subwrap"><MenuList items={it.sub} {onclose} /></div>
        {/if}
      </div>
    {/if}
  {/each}
</div>

<style>
  .menu { background: #101b32; border: 1px solid var(--line2); border-radius: 8px; padding: 5px; min-width: 230px; box-shadow: 0 12px 34px rgba(0, 0, 0, 0.55); z-index: 100; max-height: calc(100vh - 60px); overflow-y: auto; }
  .item { position: relative; display: flex; align-items: center; gap: 8px; padding: 5px 10px 5px 4px; border-radius: 5px; cursor: pointer; white-space: nowrap; }
  .item:hover:not(.disabled) { background: #1d3a66; }
  .item.disabled { color: var(--dim); cursor: default; }
  .item.danger { color: #ff9aa9; }
  .chk { width: 16px; text-align: center; color: var(--mint); }
  .lbl { flex: 1; display: flex; flex-direction: column; }
  .lbl small { color: var(--dim); font-size: 10.5px; }
  .key { color: var(--muted); font-family: var(--mono); font-size: 11px; margin-left: 20px; }
  .arrow { color: var(--muted); }
  .sep { height: 1px; background: var(--line); margin: 4px 6px; }
  .subwrap { position: absolute; left: calc(100% - 4px); top: -6px; z-index: 101; }
</style>
