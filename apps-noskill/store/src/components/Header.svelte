<script>
  import Icon from './Icon.svelte';
  import Logo from './Logo.svelte';
  import DemosMenu from './DemosMenu.svelte';
  import { app, route, currentStore, cartCount, go, storePath, productPath, undo, redo, filtersFor, ensureFilters } from '../lib/state.svelte.js';
  import { searchScore, tokenize, priceOf } from '../lib/search.js';
  import { money } from '../lib/util.js';

  let { onsearchfocus = null } = $props();
  const store = $derived(currentStore());
  const inStore = $derived(!!route.store);
  const count = $derived(store ? cartCount(store.id) : 0);
  let q = $state('');
  let focused = $state(false);
  let box = $state(null);
  let input = $state(null);

  export function focusSearch() {
    input && input.focus();
    input && input.select();
  }

  $effect(() => {
    // mirror the catalogue's search text
    if (store) q = filtersFor(store.id).q;
  });

  const suggestions = $derived.by(() => {
    if (!store) return [];
    const t = tokenize(q);
    if (!t.length) return [];
    return store.products
      .map((p) => ({ p, s: searchScore(p, t) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 5);
  });

  function submit(e) {
    e && e.preventDefault();
    if (!store) return;
    const f = ensureFilters(store.id);
    f.q = q;
    f.sort = q.trim() ? 'relevance' : 'featured';
    focused = false;
    go(storePath(store.id));
    input && input.blur();
  }
  function onInput() {
    if (!store) return;
    const f = ensureFilters(store.id);
    f.q = q;
    if (q.trim() && f.sort === 'featured') f.sort = 'relevance';
    if (!q.trim() && f.sort === 'relevance') f.sort = 'featured';
    if (route.name === 'catalogue') return;
  }
  function toggleAdmin() {
    app.admin = !app.admin;
  }
  function toggleDark() {
    app.prefs.dark = !app.prefs.dark;
  }
</script>

<div class="demo-bar" role="note">
  <span class="badge demo">Demo</span>
  Fictional brands and sample content. No real payments, no real shipping; we never ask for card details or passwords.
</div>

<header class="hdr">
  <div class="container top">
    <a class="brand" href="#/" aria-label="Penguin Store home">
      <Logo size={36} />
      <span class="bname">Penguin Store</span>
    </a>

    <DemosMenu />

    {#if inStore && store}
      <form class="search" role="search" onsubmit={submit} bind:this={box}>
        <Icon name="search" size={18} />
        <input
          bind:this={input}
          bind:value={q}
          oninput={onInput}
          onfocus={() => (focused = true)}
          onblur={() => setTimeout(() => (focused = false), 150)}
          type="search"
          placeholder="Search {store.name}…  ( / )"
          aria-label="Search products"
          autocomplete="off"
        />
        {#if focused && suggestions.length}
          <ul class="sugg" role="listbox">
            {#each suggestions as { p } (p.id)}
              <li>
                <a href={'#' + productPath(store.id, p.id)} onclick={() => (focused = false)}>
                  <span class="dot" style:background={p.colours[0].hex}></span>
                  <span class="grow"><b>{p.name}</b><br /><small>{p.brand} · {p.category}</small></span>
                  <span>{money(priceOf(p))}</span>
                </a>
              </li>
            {/each}
            <li class="all"><button type="submit">See all results for “{q}”</button></li>
          </ul>
        {/if}
      </form>
    {:else}
      <div class="grow"></div>
    {/if}

    <nav class="tools" aria-label="Tools">
      <button class="iconbtn" onclick={undo} disabled={!app.undoLabel} title={app.undoLabel ? 'Undo: ' + app.undoLabel + ' (Ctrl+Z)' : 'Nothing to undo (Ctrl+Z)'} aria-label="Undo">
        <Icon name="undo" />
      </button>
      <button class="iconbtn" onclick={redo} disabled={!app.redoLabel} title={app.redoLabel ? 'Redo: ' + app.redoLabel + ' (Ctrl+Shift+Z)' : 'Nothing to redo (Ctrl+Shift+Z)'} aria-label="Redo">
        <Icon name="redo" />
      </button>
      <a class="iconbtn" href="#/wishlist" title="Wishlist (W)" aria-label="Wishlist">
        <Icon name="heart" />
        {#if app.wishlist.length}<span class="pip">{app.wishlist.length}</span>{/if}
      </a>
      <a class="iconbtn" href="#/orders" title="Order history (O)" aria-label="Order history">
        <Icon name="receipt" />
        {#if app.orders.length}<span class="pip">{app.orders.length}</span>{/if}
      </a>
      {#if store}
        <a class="iconbtn cartbtn" href={'#' + storePath(store.id, '/cart')} title="Cart (C)" aria-label="Cart, {count} items">
          <Icon name="cart" />
          {#if count}<span class="pip hot">{count}</span>{/if}
        </a>
      {/if}
      <button class={["iconbtn", { "on": app.admin }]} onclick={toggleAdmin} title="Admin mode (A)" aria-pressed={app.admin} aria-label="Admin mode">
        <Icon name="sliders" />
      </button>
      <button class="iconbtn" onclick={toggleDark} title="Light / dark" aria-label="Toggle dark mode">
        <Icon name={app.prefs.dark ? 'sun' : 'moon'} />
      </button>
      <button class="iconbtn" onclick={() => (app.ui.shortcuts = true)} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">
        <Icon name="keyboard" />
      </button>
    </nav>
    <a class="suite" href="../../">Penguin Suite</a>
  </div>

  {#if inStore && store}
    <div class="strip">
      <div class="container strip-in">
        {#each app.catalogue.stores as s (s.id)}
          <a href={'#' + storePath(s.id)} class={["tab", { "active": s.id === store.id }]} aria-current={s.id === store.id ? 'page' : undefined}>
            <i style:background={s.theme.accent}></i>{s.name}
          </a>
        {/each}
        <span class="spacer"></span>
        {#if app.admin}
          <a class="tab admin" href={'#' + storePath(store.id, '/admin')}><Icon name="edit" size={15} /> Admin: {store.name}</a>
        {/if}
      </div>
    </div>
  {/if}
  {#if app.admin}
    <div class="adminbar">
      <div class="container row wrap">
        <b>Admin mode</b>
        <span>Edit products, prices, images and stock. Every edit can be undone.</span>
        <span class="spacer"></span>
        <a class="btn sm" href={'#' + storePath(store ? store.id : '', '/admin')}>Open admin panel</a>
        <button class="btn sm" onclick={toggleAdmin}>Exit admin</button>
      </div>
    </div>
  {/if}
</header>

<style>
  .demo-bar {
    background: #fff3cd;
    color: #5c4100;
    font-size: 0.8rem;
    text-align: center;
    padding: 5px 12px;
    border-bottom: 1px solid #e6c56b;
  }
  .hdr {
    position: sticky;
    top: 0;
    z-index: 40;
    background: var(--shell);
    color: var(--shell-ink);
    box-shadow: 0 2px 14px rgba(0, 0, 0, 0.25);
  }
  .top {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 0;
    flex-wrap: wrap;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 9px;
    text-decoration: none;
    font-weight: 800;
    font-size: 1.15rem;
    letter-spacing: -0.02em;
  }
  .search {
    position: relative;
    flex: 1 1 260px;
    max-width: 560px;
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(255, 255, 255, 0.1);
    border: 1.5px solid rgba(255, 255, 255, 0.14);
    border-radius: 999px;
    padding: 0 14px;
    color: #cfe0ea;
  }
  .search:focus-within {
    background: #fff;
    color: #14222e;
    border-color: var(--beak);
  }
  .search input {
    border: 0;
    background: transparent;
    padding: 9px 0;
    box-shadow: none !important;
    color: inherit;
  }
  .search input::placeholder {
    color: inherit;
    opacity: 0.7;
  }
  .sugg {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    right: 0;
    margin: 0;
    padding: 6px;
    list-style: none;
    background: var(--card);
    color: var(--ink);
    border-radius: 14px;
    box-shadow: var(--shadow-lg);
    border: 1px solid var(--line);
    z-index: 50;
  }
  .sugg a {
    display: flex;
    gap: 10px;
    align-items: center;
    padding: 8px 10px;
    border-radius: 10px;
    text-decoration: none;
  }
  .sugg a:hover, .sugg button:hover {
    background: var(--soft);
  }
  .sugg small {
    color: var(--muted);
  }
  .sugg .dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid var(--line);
  }
  .sugg .all button {
    width: 100%;
    text-align: left;
    background: none;
    border: 0;
    padding: 9px 10px;
    border-radius: 10px;
    cursor: pointer;
    color: var(--accent);
    font-weight: 600;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 2px;
    margin-left: auto;
    color: var(--shell-ink);
  }
  .iconbtn {
    color: var(--shell-ink);
    text-decoration: none;
  }
  .iconbtn.on {
    background: var(--beak);
    color: #1c1200;
  }
  .pip {
    position: absolute;
    top: 1px;
    right: 0;
    background: #3b5870;
    color: #fff;
    font-size: 0.66rem;
    font-weight: 700;
    min-width: 17px;
    height: 17px;
    border-radius: 9px;
    display: grid;
    place-items: center;
    padding: 0 4px;
  }
  .pip.hot {
    background: var(--beak);
    color: #1c1200;
  }
  .suite {
    color: var(--beak);
    font-weight: 700;
    font-size: 0.85rem;
    text-decoration: none;
    border: 1.5px solid color-mix(in srgb, var(--beak) 60%, transparent);
    padding: 5px 12px;
    border-radius: 999px;
    white-space: nowrap;
  }
  .suite:hover {
    background: var(--beak);
    color: #1c1200;
  }
  .strip {
    background: var(--shell-2);
    border-top: 1px solid rgba(255, 255, 255, 0.06);
  }
  .strip-in {
    display: flex;
    gap: 4px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tab {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 9px 14px;
    color: #b6cad8;
    text-decoration: none;
    font-size: 0.88rem;
    font-weight: 600;
    border-bottom: 3px solid transparent;
    white-space: nowrap;
  }
  .tab i {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }
  .tab:hover {
    color: #fff;
  }
  .tab.active {
    color: #fff;
    border-bottom-color: var(--beak);
  }
  .tab.admin {
    color: var(--beak);
  }
  .adminbar {
    background: var(--beak);
    color: #1c1200;
    font-size: 0.88rem;
    padding: 6px 0;
  }
  .adminbar :global(.btn) {
    background: rgba(255, 255, 255, 0.55);
    border-color: transparent;
    color: #1c1200;
  }
  @media (max-width: 760px) {
    .bname {
      display: none;
    }
    .suite {
      order: 2;
      margin-left: auto;
    }
    .tools {
      order: 3;
      flex-basis: 100%;
      margin-left: 0;
      justify-content: space-between;
    }
    .search {
      order: 10;
      flex-basis: 100%;
      max-width: none;
    }
  }
</style>
