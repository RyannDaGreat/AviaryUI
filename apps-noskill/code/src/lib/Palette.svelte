<script>
  import { ui } from './state.svelte.js';
  import { actions, formatKeys } from './actions.js';
  import { tick } from 'svelte';

  let q = $state('');
  let sel = $state(0);
  let input = $state();
  let list = $state();

  const items = $derived.by(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return actions.filter((a) => {
      if (a.enabled && !a.enabled()) return false;
      const hay = (a.group + ' ' + a.label).toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  });

  $effect(() => {
    if (ui.palette) {
      q = '';
      sel = 0;
      tick().then(() => input?.focus());
    }
  });
  $effect(() => {
    items;
    sel = 0;
  });

  function close() {
    ui.palette = false;
  }
  function choose(a) {
    close();
    setTimeout(() => a.run(), 0);
  }
  function onkey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      sel = Math.min(items.length - 1, sel + 1);
      scroll();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      sel = Math.max(0, sel - 1);
      scroll();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[sel]) choose(items[sel]);
    }
  }
  function scroll() {
    tick().then(() => list?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }));
  }
</script>

{#if ui.palette}
  <div class="backdrop" role="presentation" onmousedown={(e) => e.target === e.currentTarget && close()}>
    <div class="palette" role="dialog" aria-modal="true" aria-label="Command palette" data-testid="palette">
      <input bind:this={input} bind:value={q} onkeydown={onkey} placeholder="Type a command…" aria-label="Command" spellcheck="false" data-testid="palette-input" />
      <div class="list" bind:this={list} role="listbox">
        {#each items as a, i (a.id)}
          <button class={["row", i === sel && "sel"]} role="option" aria-selected={i === sel} onmousemove={() => (sel = i)} onclick={() => choose(a)}>
            <span class="grp">{a.group}</span>
            <span class="lbl">{a.label}</span>
            <span class="keys">{a.keys.map(formatKeys).join('  ·  ')}</span>
          </button>
        {:else}
          <div class="none">No matching commands</div>
        {/each}
      </div>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 150;
    background: rgba(3, 10, 22, 0.45);
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding-top: 12vh;
  }
  .palette {
    width: min(620px, 94vw);
    background: var(--panel);
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  input {
    width: 100%;
    border: 0;
    border-bottom: 1px solid var(--border);
    background: transparent;
    color: var(--fg);
    padding: 13px 16px;
    font: inherit;
    font-size: 15px;
    outline: none;
  }
  .list {
    max-height: 52vh;
    overflow: auto;
    padding: 5px;
  }
  .row {
    display: flex;
    gap: 10px;
    align-items: center;
    width: 100%;
    background: transparent;
    border: 0;
    color: var(--fg);
    padding: 7px 10px;
    border-radius: 6px;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .row.sel {
    background: var(--accent-soft);
  }
  .grp {
    font-size: 11px;
    color: var(--accent);
    width: 48px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .lbl {
    flex: 1;
  }
  .keys {
    color: var(--muted);
    font-size: 12px;
  }
  .none {
    padding: 16px;
    color: var(--muted);
    text-align: center;
  }
</style>
