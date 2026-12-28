<script>
  import MenuList from './MenuList.svelte';
  import { menus } from '../lib/commands.js';
  import { DEMOS_META } from '../lib/demometa.js';

  let open = $state(-1);
  const all = menus(DEMOS_META);

  function toggle(i) { open = open === i ? -1 : i; }
  function hover(i) { if (open >= 0) open = i; }
  function close() { open = -1; }
</script>

<svelte:window onpointerdown={close} onblur={close} onkeydown={(e) => { if (e.key === 'Escape' && open >= 0) { close(); e.stopPropagation(); } }} />

<nav class="menubar" aria-label="Main menu">
  {#each all as m, i}
    <div class="slot">
      <button class={["top", (open === i) && 'open']} onpointerdown={(e) => e.stopPropagation()} onclick={() => toggle(i)}
        onmouseenter={() => hover(i)} aria-haspopup="menu" aria-expanded={open === i}>{m.label}</button>
      {#if open === i}
        <div class="drop" role="presentation" onpointerdown={(e) => e.stopPropagation()}>
          <MenuList items={m.items} onclose={close} />
        </div>
      {/if}
    </div>
  {/each}
</nav>

<style>
  .menubar { display: flex; align-items: center; gap: 1px; }
  .slot { position: relative; }
  .top { background: none; border: none; color: var(--text); padding: 5px 10px; border-radius: 5px; font-size: 13px; }
  .top:hover, .top.open { background: #1d3358; }
  .drop { position: absolute; top: 100%; left: 0; z-index: 100; padding-top: 2px; }
</style>
