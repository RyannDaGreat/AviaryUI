<script>
  import { onMount } from 'svelte';
  import Header from './components/Header.svelte';
  import Start from './components/Start.svelte';
  import Catalogue from './components/Catalogue.svelte';
  import Product from './components/Product.svelte';
  import Cart from './components/Cart.svelte';
  import Checkout from './components/Checkout.svelte';
  import OrderView from './components/OrderView.svelte';
  import Orders from './components/Orders.svelte';
  import Wishlist from './components/Wishlist.svelte';
  import Admin from './components/Admin.svelte';
  import ProductEditor from './components/ProductEditor.svelte';
  import ShortcutsDialog from './components/ShortcutsDialog.svelte';
  import Toasts from './components/Toasts.svelte';
  import Icon from './components/Icon.svelte';
  import { app, route, syncRoute, currentStore, go, storePath, undo, redo, toast, getStore, savePrefs, getProduct } from './lib/state.svelte.js';
  import { saveCatalogue, loadCatalogueFromFile, loadCatalogueText } from './lib/actions.js';
  import { isTyping, isTextEntry } from './lib/util.js';

  let header = $state(null);
  let dragging = $state(false);
  const store = $derived(currentStore());
  const themed = $derived(route.store && getStore(route.store) ? getStore(route.store) : route.name === 'start' ? null : store);

  $effect(() => {
    document.documentElement.dataset.theme = app.prefs.dark ? 'dark' : 'light';
    savePrefs();
  });

  $effect(() => {
    // page title
    const base = 'Penguin Store (demo)';
    if (route.name === 'product') {
      const h = getProduct(route.pid);
      document.title = (h ? h.product.name + ' · ' : '') + base;
    } else if (route.store && getStore(route.store)) document.title = getStore(route.store).name + ' · ' + base;
    else document.title = base;
  });

  onMount(() => {
    syncRoute();
    const hc = () => {
      syncRoute();
      app.ui.filters = false;
      app.ui.demos = false;
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', hc);
    return () => window.removeEventListener('hashchange', hc);
  });

  function onkey(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') {
      if (app.ui.shortcuts) app.ui.shortcuts = false;
      else if (app.ui.editor) app.ui.editor = null;
      else if (app.ui.demos) app.ui.demos = false;
      else if (app.ui.filters) app.ui.filters = false;
      return;
    }
    if (mod && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'z' && !isTextEntry(e)) {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if (k === 'y' && !isTextEntry(e)) {
        e.preventDefault();
        redo();
      } else if (k === 's' && (app.admin || route.name === 'admin')) {
        e.preventDefault();
        saveCatalogue();
      } else if (k === 'o' && (app.admin || route.name === 'admin')) {
        e.preventDefault();
        loadCatalogueFromFile();
      }
      return;
    }
    if (isTyping(e) || e.altKey) {
      return;
    }
    if (app.ui.shortcuts || app.ui.editor) return;
    const sid = route.store || (store && store.id);
    switch (e.key) {
      case '/':
        if (route.store) {
          e.preventDefault();
          header && header.focusSearch();
        }
        break;
      case '?':
        app.ui.shortcuts = true;
        break;
      case 'd':
        app.ui.demos = !app.ui.demos;
        break;
      case 'c':
        sid && go(storePath(sid, '/cart'));
        break;
      case 'w':
        go('/wishlist');
        break;
      case 'o':
        go('/orders');
        break;
      case 'a':
        app.admin = !app.admin;
        toast(app.admin ? 'Admin mode on. Edit buttons are now visible.' : 'Admin mode off.');
        break;
    }
  }

  function dragOver(e) {
    if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) {
      e.preventDefault();
      dragging = true;
    }
  }
  async function drop(e) {
    dragging = false;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    e.preventDefault();
    if (!/\.json$/i.test(f.name)) return toast('Drop a catalogue .json file to load it.', { kind: 'warn' });
    try {
      loadCatalogueText(await f.text(), f.name);
    } catch (err) {
      toast('Could not read that file: ' + err.message, { kind: 'error' });
    }
  }
</script>

<svelte:window onkeydown={onkey} ondragover={dragOver} ondragleave={() => (dragging = false)} ondrop={drop} />

<div
  class="shell"
  data-font={themed ? themed.theme.font : 'sans'}
  style:--accent={themed ? themed.theme.accent : null}
  style:--accent-ink={themed ? themed.theme.accentInk : null}
  style:--deep={themed ? themed.theme.deep : null}
  style:--soft={themed && !app.prefs.dark ? themed.theme.soft : null}
>
  <a class="skip" href="#main" onclick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
  <Header bind:this={header} />
  {#if app.storageError}
    <div class="container" style="margin-top:12px"><div class="notice bad" role="alert"><b>Storage problem:</b> {app.storageError} <button class="btn sm" onclick={() => (app.storageError = '')}>Dismiss</button></div></div>
  {/if}

  <main id="main" tabindex="-1">
    {#if route.name === 'start'}
      <Start />
    {:else if route.name === 'catalogue'}
      <Catalogue />
    {:else if route.name === 'product'}
      {#key route.pid}<Product />{/key}
    {:else if route.name === 'cart'}
      <Cart />
    {:else if route.name === 'checkout'}
      <Checkout />
    {:else if route.name === 'order'}
      <OrderView />
    {:else if route.name === 'orders'}
      <Orders />
    {:else if route.name === 'wishlist'}
      <Wishlist />
    {:else if route.name === 'admin'}
      <Admin />
    {/if}
  </main>

  <footer class="foot">
    <div class="container row wrap">
      <span><b>Penguin Store</b> is a demo. All brands, products, reviews and people are fictional; no payments are taken; nothing ships.</span>
      <span class="spacer"></span>
      <a href="../../">Penguin Suite</a>
      <button class="lnk" onclick={() => (app.ui.shortcuts = true)}>Keyboard shortcuts</button>
    </div>
  </footer>

  {#if app.ui.editor}<ProductEditor />{/if}
  {#if app.ui.shortcuts}<ShortcutsDialog />{/if}
  <Toasts />
  {#if dragging}
    <div class="drop"><div><Icon name="upload" size={42} /><h2>Drop a catalogue file to load it</h2></div></div>
  {/if}
</div>

<style>
  .shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }
  main {
    flex: 1;
    outline: none;
  }
  .skip {
    position: absolute;
    left: -999px;
    top: 0;
    background: #fff;
    color: #000;
    padding: 8px 14px;
    z-index: 300;
  }
  .skip:focus {
    left: 8px;
    top: 8px;
  }
  .foot {
    background: var(--shell);
    color: #a9c1d1;
    padding: 20px 0;
    font-size: 0.85rem;
    margin-top: 30px;
  }
  .foot a, .foot .lnk {
    color: var(--beak);
    font-weight: 700;
    text-decoration: none;
    background: none;
    border: 0;
    cursor: pointer;
    font-size: inherit;
  }
  .drop {
    position: fixed;
    inset: 0;
    z-index: 400;
    background: rgba(12, 30, 45, 0.85);
    color: #fff;
    display: grid;
    place-items: center;
    text-align: center;
    border: 5px dashed var(--beak);
    pointer-events: none;
  }
</style>
