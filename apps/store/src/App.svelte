<script>
  import {untrack} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {app, store, cart, wishlist, history, status, undo, redo, setting, storeIds, notify} from "./lib/state.svelte.js";
  import {route, go, href, replaceQuery} from "./lib/router.svelte.js";
  import {FAMILIES, applyTheme} from "./lib/theme.js";
  import {logoSvg, svgUrl} from "./art/render.js";
  import {loadImages} from "./lib/images.svelte.js";
  import Catalog from "./views/Catalog.svelte";
  import Product from "./views/Product.svelte";
  import Cart from "./views/Cart.svelte";
  import Checkout from "./views/Checkout.svelte";
  import Wishlist from "./views/Wishlist.svelte";
  import Orders from "./views/Orders.svelte";
  import Admin from "./views/Admin.svelte";
  import Lab from "./views/Lab.svelte";
  import Shortcuts from "./components/Shortcuts.svelte";
  const gallery = import.meta.env.DEV ? import("./dev/Gallery.svelte") : null;  // the kit gallery, a dev-only audit page (#/gallery)

  let search = $state(route.query.q ?? "");
  let searchInput = $state();
  let shortcuts = $state();

  loadImages();

  // The route names the store: #/s/<store>/… ; other routes keep the current one.
  $effect(() => {
    if (route.path[0] !== "s") return;
    const id = route.path[1], known = app.stores[id];
    if (!known) { untrack(() => { notify(`No store "${id}"; showing ${store().name}`, "error"); go(["s", app.storeId]); }); return; }  // untracked: notify reads and writes the status, which would re-run this effect forever before the hash change lands
    if (id !== app.storeId) untrack(() => setting(() => { app.storeId = id; app.prefs.family = known.family; }));
  });
  $effect(() => { if (route.path.length === 0) go(["s", app.storeId]); });
  $effect(() => applyTheme(app.prefs.family ?? store().family, app.prefs.theme));
  $effect(() => { document.title = `${store().short} · Penguin Store`; });
  $effect(() => { if (route.path[2] === undefined && route.path[0] === "s") search = route.query.q ?? ""; });

  /** The sections of the top bar: label, icon (shown alone on narrower windows), shortcut and route. */
  const TABS = [
    {id: "shop", label: "Shop", icon: "mdi:storefront-outline", key: "S", squares: "sq-3", path: () => ["s", app.storeId]},
    {id: "wishlist", label: "Wishlist", icon: "mdi:heart-outline", key: "W", squares: "sq-4", path: () => ["s", app.storeId, "wishlist"]},
    {id: "orders", label: "Orders", icon: "mdi:receipt-text-outline", key: "O", squares: "sq-3", path: () => ["orders"]},
    {id: "admin", label: "Admin", icon: "mdi:tune-variant", key: "A", squares: "sq-3", path: () => ["s", app.storeId, "admin"]},
  ];
  /** Pure function. Which top-bar tab a route belongs to. Examples: tabOf(["s","cairn","wishlist"]) // "wishlist" */
  const tabOf = path => path[0] === "orders" ? "orders" : path[0] === "s" ? ({wishlist: "wishlist", admin: "admin", cart: "cart", checkout: "cart"}[path[2]] ?? "shop") : "";
  const tab = $derived(tabOf(route.path));
  const view = $derived(route.path[0] === "s" ? (route.path[2] ?? "catalog") : route.path[0]);
  const cartCount = $derived(cart().reduce((sum, line) => sum + line.qty, 0));
  const storeItems = $derived(storeIds().map(id => ({value: id, label: app.stores[id].short})));

  /** Command. Search the catalogue as the user types (stays on the catalogue, keeps its filters). */
  function onSearch() {
    if (view === "catalog" && route.path[0] === "s") replaceQuery({...route.query, q: search});
    else go(["s", app.storeId], {q: search});
  }

  /** Pure function. True when a key event comes from a text field (shortcuts must not steal typing). */
  const typing = event => event.target.closest?.("input, textarea, select, [contenteditable=true]");

  /** Command. Global keyboard shortcuts (listed in the Shortcuts dialog). */
  function onKey(event) {
    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.key.toLowerCase() === "z" && !typing(event)) { event.preventDefault(); event.shiftKey ? redo() : undo(); return; }
    if (mod && event.key.toLowerCase() === "y" && !typing(event)) { event.preventDefault(); redo(); return; }
    if (mod || event.altKey || typing(event) || document.querySelector("dialog[open]")) return;
    const actions = {
      "/": () => searchInput.focus(), s: () => go(["s", app.storeId]), c: () => go(["s", app.storeId, "cart"]), w: () => go(["s", app.storeId, "wishlist"]),
      o: () => go(["orders"]), a: () => go(["s", app.storeId, "admin"]), d: toggleMode, "?": () => shortcuts.open(),
    };
    if (actions[event.key]) { event.preventDefault(); actions[event.key](); }
  }

  /** Command. Switch light and dark mode. */
  function toggleMode() { setting(() => { app.prefs.theme = app.prefs.theme === "dark" ? "light" : "dark"; }); }
</script>

<svelte:window onkeydown={onKey} />

{#if view === "gallery" && gallery}
  {#await gallery then module}<module.default />{/await}
{:else}
<div class="shell theme-layout">
  <header class="theme-toolbar topbar" aria-label="Store bar">
    <button class="theme-control icon-button" type="button" aria-label="Penguin Suite" onclick={() => { location.href = "../"; }}><iconify-icon icon="mdi:penguin"></iconify-icon></button>
    <span class="bar-label joined-control app-name sq-3">Penguin Store</span>
    <div class="bar-slot sq-6 store-slot">
      <Dropdown items={storeItems} value={app.storeId} ariaLabel="Demos" onchange={id => go(["s", id])}>
        {#snippet trigger(current)}
          <img class="logo" src={svgUrl(logoSvg(app.storeId))} alt="" />
          <span class="dd-trigger-label">{current?.label}</span>
          <iconify-icon class="caret" icon="mdi:chevron-down"></iconify-icon>
        {/snippet}
        {#snippet header()}<span class="section-label">Demo stores</span>{/snippet}
        {#snippet item(option)}<span class="store-option"><img class="logo" src={svgUrl(logoSvg(option.value))} alt="" />{option.label}</span>{/snippet}
      </Dropdown>
    </div>
    <nav class="tabs" aria-label="Sections">
      {#each TABS as item (item.id)}
        <button class="theme-control theme-tab tab-{item.id} {item.squares}" class:active={tab === item.id} aria-current={tab === item.id ? "page" : undefined} type="button" title="{item.label} ({item.key})" onclick={() => go(item.path())}>
          <iconify-icon class="tab-icon" icon={item.icon}></iconify-icon><span class="tab-label">{item.label}</span>{#if item.id === "wishlist"}<span class="count">{wishlist().length}</span>{/if}
        </button>
      {/each}
    </nav>
    <label class="bar-field search">
      <iconify-icon icon="mdi:magnify"></iconify-icon>
      <input bind:this={searchInput} bind:value={search} oninput={onSearch} onkeydown={event => { if (event.key === "Escape") { search = ""; onSearch(); searchInput.blur(); } }}
        type="search" placeholder="Search {store().short}" aria-label="Search products" />
    </label>
    <button class="theme-control sq-3 cart-button" class:active={tab === "cart"} type="button" aria-label="Cart, {cartCount} items" onclick={() => go(["s", app.storeId, "cart"])}>
      <iconify-icon icon="mdi:cart-outline"></iconify-icon><span class="count">{cartCount}</span>
    </button>
    <button class="theme-control icon-button roomy" type="button" aria-label="Undo{history.undo.length ? `: ${history.undo.at(-1).label}` : ""} (Ctrl+Z)" disabled={!history.undo.length} onclick={undo}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="theme-control icon-button roomy" type="button" aria-label="Redo{history.redo.length ? `: ${history.redo.at(-1).label}` : ""} (Ctrl+Shift+Z)" disabled={!history.redo.length} onclick={redo}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <div class="bar-slot sq-4 family"><Dropdown items={FAMILIES} value={app.prefs.family ?? store().family} ariaLabel="Colour family" onchange={family => setting(() => { app.prefs.family = family; })} /></div>
    <button class="theme-control icon-button mode" type="button" aria-label={app.prefs.theme === "dark" ? "Light mode (D)" : "Dark mode (D)"} onclick={toggleMode}><iconify-icon icon={app.prefs.theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="theme-control icon-button kbd" type="button" aria-label="Keyboard shortcuts (?)" onclick={() => shortcuts.open()}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
  </header>

  <main class="view">
    {#key app.storeId}
      {#if view === "catalog"}<Catalog />
      {:else if view === "p"}<Product id={route.path[3]} />
      {:else if view === "cart"}<Cart />
      {:else if view === "checkout"}<Checkout />
      {:else if view === "wishlist"}<Wishlist />
      {:else if view === "admin"}<Admin />
      {:else if view === "orders"}<Orders id={route.path[1]} />
      {:else if view === "lab"}<Lab />
      {:else}<div class="missing"><p>No page here.</p><a href={href(["s", app.storeId])}>Back to the shop</a></div>
      {/if}
    {/key}
  </main>

  <footer class="theme-toolbar statusbar" aria-label="Status">
    <span class="bar-text status" class:error={status.kind === "error"} role="status">{status.text}</span>
    <span class="bar-text demo-note"><iconify-icon icon="mdi:information-outline"></iconify-icon>Demo shop: fictional products, nothing is sold or charged</span>
  </footer>
</div>
{/if}

<Shortcuts bind:this={shortcuts} />
<Ask />

<style>
  .shell { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .view { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); margin-bottom: calc(-1 * var(--line-width)); overflow: hidden; }  /* shares the bars' lines above and below */
  .tabs { display: flex; height: var(--full); margin-left: calc(-1 * var(--line-width)); }
  .tabs .theme-tab { justify-content: center; }
  .tab-icon { display: none; }
  /* Narrower windows (breakpoints are window px: media queries cannot read the unit token). The bar keeps whole squares:
     tabs become one-square icons, then the app name and the undo/redo pair go (Ctrl+Z still works), the store menu narrows. */
  @media (max-width: 1499px) {
    .tabs .theme-tab { width: var(--toolbar-height); padding: var(--zero); position: relative; }
    .tab-icon { display: inline-flex; }
    .tab-label { display: none; }
    .tabs .count { position: absolute; top: var(--space-small); right: var(--star-gap); margin: var(--zero); font-size: var(--font-size-small); letter-spacing: normal; }
  }
  @media (max-width: 1149px) { .app-name { display: none; } .family { width: calc(3 * var(--toolbar-step) + var(--line-width)); } }
  @media (max-width: 899px) { .roomy { display: none; } .store-slot { width: calc(4 * var(--toolbar-step) + var(--line-width)); } .cart-button { width: calc(2 * var(--toolbar-step) + var(--line-width)); } }
  /* Windows under 720 px: the family menu goes first, then (one square each) the shortcuts button and Admin tab, the Orders tab, the store name, and the light/dark button, so the cart and search always stay in the bar. */
  @media (max-width: 719px) { .family { display: none; } }
  @media (max-width: 599px) { .kbd, .tab-admin { display: none; } }
  @media (max-width: 504px) { .tab-orders { display: none; } }
  @media (max-width: 464px) { .store-slot { width: calc(2 * var(--toolbar-step) + var(--line-width)); } .store-slot :global(.dd-trigger-label) { display: none; } }
  @media (max-width: 389px) { .mode { display: none; } }
  .search { min-width: calc(2 * var(--toolbar-step)); gap: var(--space-small); padding-left: var(--text-inset); color: var(--muted); }
  .search input { padding-left: var(--zero); }
  .search input::-webkit-search-cancel-button { display: none; }
  .count { font-family: var(--font-code); color: var(--muted); }
  .theme-tab .count { margin-left: var(--space-small); }
  .cart-button { gap: var(--space-small); }
  .cart-button .count { color: inherit; }
  .logo { width: var(--icon-size); height: var(--icon-size); flex: none; }
  .store-slot :global(.dd-trigger) { gap: var(--space-small); text-transform: none; font-size: var(--font-size-normal); letter-spacing: var(--letter-spacing); }
  .store-slot .caret { margin-left: auto; }
  .store-slot :global(.caret) { transform: none; }
  .store-option { display: flex; align-items: center; gap: var(--space-small); }
  .app-name { font-family: var(--font-label); color: var(--text); }
  .statusbar { color: var(--muted); }
  .status { flex: 1; }
  .status.error { color: var(--color-error); }
  .demo-note { gap: var(--space-small); }
  .missing { padding: var(--space-large); }
</style>
