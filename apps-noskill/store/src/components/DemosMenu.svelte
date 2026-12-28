<script>
  import Icon from './Icon.svelte';
  import { app, go, storePath, resetCatalogue, toast } from '../lib/state.svelte.js';
  import { loadCatalogueFromFile } from '../lib/actions.js';

  let root = $state(null);
  const open = $derived(app.ui.demos);

  function close() {
    app.ui.demos = false;
  }
  function choose(id) {
    close();
    go(storePath(id));
  }
  $effect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (root && !root.contains(e.target)) close();
    };
    document.addEventListener('pointerdown', onDoc);
    return () => document.removeEventListener('pointerdown', onDoc);
  });
</script>

<div class="demos" bind:this={root}>
  <button class="btn dm" onclick={() => (app.ui.demos = !app.ui.demos)} aria-haspopup="menu" aria-expanded={open} title="Demo stores (D)">
    <Icon name="grid" size={17} /> Demos <Icon name="chevron" size={15} />
  </button>
  {#if open}
    <div class="menu card" role="menu" aria-label="Demo stores">
      <div class="mh">Built-in demo stores</div>
      {#each app.catalogue.stores as s (s.id)}
        <button class="item" role="menuitem" onclick={() => choose(s.id)}>
          <span class="sw" style:background="linear-gradient(135deg, {s.theme.deep}, {s.theme.accent})"></span>
          <span class="grow">
            <b>{s.name}</b>
            <small>{s.tagline} · {s.products.length} products</small>
          </span>
        </button>
      {/each}
      <hr />
      <button class="item" role="menuitem" onclick={() => { close(); go('/'); }}>
        <span class="ic"><Icon name="home" size={18} /></span><span class="grow"><b>Start screen</b></span>
      </button>
      <button class="item" role="menuitem" onclick={() => { close(); loadCatalogueFromFile(); }}>
        <span class="ic"><Icon name="folder" size={18} /></span><span class="grow"><b>Load a catalogue file…</b><small>Open a catalogue you saved earlier (Ctrl+O)</small></span>
      </button>
      <button class="item" role="menuitem" onclick={() => { close(); resetCatalogue(); toast('Catalogue reset to the built-in demos.', { kind: 'ok' }); }}>
        <span class="ic"><Icon name="rotate" size={18} /></span><span class="grow"><b>Reset to built-in demos</b><small>Undo-able</small></span>
      </button>
    </div>
  {/if}
</div>

<style>
  .demos {
    position: relative;
  }
  .dm {
    background: rgba(255, 255, 255, 0.1);
    border-color: rgba(255, 255, 255, 0.16);
    color: var(--shell-ink);
  }
  .menu {
    position: absolute;
    top: calc(100% + 10px);
    left: 0;
    width: min(380px, 92vw);
    padding: 8px;
    color: var(--ink);
    z-index: 60;
    box-shadow: var(--shadow-lg);
  }
  .mh {
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
    font-weight: 700;
    padding: 6px 10px;
  }
  .item {
    display: flex;
    gap: 12px;
    align-items: center;
    width: 100%;
    text-align: left;
    background: none;
    border: 0;
    padding: 9px 10px;
    border-radius: 10px;
    cursor: pointer;
  }
  .item:hover, .item:focus-visible {
    background: var(--soft);
  }
  .item small {
    display: block;
    color: var(--muted);
    font-size: 0.78rem;
  }
  .sw {
    width: 38px;
    height: 38px;
    border-radius: 11px;
    flex: none;
  }
  .ic {
    width: 38px;
    height: 38px;
    display: grid;
    place-items: center;
    flex: none;
    color: var(--muted);
  }
</style>
