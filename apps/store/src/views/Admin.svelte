<script>
  /**
   * Admin mode: the product list (search, new, duplicate, delete) beside the product or store editor, and catalogue
   * files: save the store to the computer, load one back, or reset to the demo. All edits are undoable (Ctrl+Z).
   */
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import {splitAxis} from "../lib/viewport.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import ProductImage from "../components/ProductImage.svelte";
  import ProductEditor from "../components/admin/ProductEditor.svelte";
  import StoreEditor from "../components/admin/StoreEditor.svelte";
  import {store, app, commit, notify, demoStores, clone} from "../lib/state.svelte.js";
  import {route, replaceQuery, go} from "../lib/router.svelte.js";
  import {editStore} from "../lib/admin.svelte.js";
  import {totalStock, firstAvailableChoice} from "../lib/model.js";
  import {money} from "../lib/pricing.js";
  import {catalogueFile, parseCatalogueFile, catalogueName, usedImages, uniqueId} from "../lib/catalogue-file.js";
  import {saveFile, openFile} from "../lib/files.js";
  import {imageUrl, addImageUrl} from "../lib/images.svelte.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";
  import {MODELS} from "../data/stores/index.js";
  import {artOf} from "../art/render.js";
  import {matches, terms} from "../lib/catalog.js";

  const shop = $derived(store());
  let filter = $state("");
  let modelKinds = $state([]);
  const tab = $derived(route.query.tab === "store" ? "store" : "product");
  const shown = $derived(shop.products.filter(p => matches(p, terms(filter))));
  const product = $derived(shop.products.find(p => p.id === route.query.p) ?? shop.products[0] ?? null);

  $effect(() => { const id = shop.id; MODELS[id]().then(module => { if (id === shop.id) modelKinds = Object.entries(module.kinds).map(([value, k]) => ({value, label: k.label})); }); });

  /** Command. Select a product in the editor. */
  const select = id => replaceQuery({...route.query, p: id, tab: "product"});

  /** Command. Add a new product (first category, first drawing and 3D kind) and select it. */
  function addProduct() {
    const id = uniqueId("New product", shop.products.map(p => p.id));
    const artKind = Object.keys(artOf(shop.id).kinds)[0];
    const added = editStore("New product", s => s.products.unshift({
      id, name: "New product", brand: s.short, category: s.categories[0], tags: [], price: 49, compareAt: null, summary: "A new product.", description: "Describe it here.",
      features: [], specs: [], attrs: {}, options: [], stock: {"": 10}, weight: 1, art: {kind: artKind, params: {}}, model: {kind: modelKinds[0]?.value ?? artKind, params: {}},
      images: [], reviews: [], badges: ["New"], added: new Date().toISOString().slice(0, 10),
    }));
    if (added) { select(id); notify("Added a new product: edit it on the right"); }
  }
  /** Command. Copy the selected product (no reviews) and select the copy. */
  function duplicate() {
    if (!product) return;
    const id = uniqueId(`${product.name} copy`, shop.products.map(p => p.id));
    const copy = {...clone($state.snapshot(product)), id, name: `${product.name} (copy)`, reviews: []};
    if (editStore("Duplicate product", s => s.products.splice(s.products.findIndex(p => p.id === product.id) + 1, 0, copy))) select(id);
  }
  /** Command. Delete the selected product after asking (undoable). */
  async function remove() {
    if (!product) return;
    if (await ask("Delete product", `Delete ${product.name}? Carts keep a note that it is gone. Undo brings it back.`, [{value: "cancel", label: "Keep"}, {value: "delete", label: "Delete"}]) !== "delete") return;
    const index = shop.products.findIndex(p => p.id === product.id), name = product.name;
    if (editStore("Delete product", s => { s.products.splice(index, 1); })) { replaceQuery({...route.query, p: shop.products[Math.min(index, shop.products.length - 1)]?.id ?? ""}); notify(`Deleted ${name}`); }
  }
  /** Command. Move the selected product up or down in the shop's "Featured" order. */
  function move(delta) {
    const index = shop.products.findIndex(p => p.id === product.id), to = index + delta;
    if (to < 0 || to >= shop.products.length) return;
    editStore("Reorder products", s => { const [item] = s.products.splice(index, 1); s.products.splice(to, 0, item); });
  }

  /** Command. Save the store (with its uploaded images) as a catalogue file. */
  async function save() {
    const now = new Date().toISOString(), snapshot = $state.snapshot(shop), images = {};
    for (const id of usedImages(snapshot)) { const url = await imageUrl(id); if (!url) { notify(`Image ${id} is missing from this browser; save stopped`, "error"); return; } images[id] = url; }
    const name = await saveFile(catalogueName(snapshot, now), catalogueFile(snapshot, images, now), "application/json", "Catalogue");
    if (name) notify(`Saved ${snapshot.products.length} products to ${name}`);
  }
  /** Command. Load a catalogue file, replacing the store with the same id (undoable). */
  async function load() {
    const file = await openFile({"application/json": [".json"]}, "Catalogue");
    if (!file) return;
    let data;
    try { data = parseCatalogueFile(await file.text()); }
    catch (error) { notify(`Could not load ${file.name}: ${error.message}`, "error"); return; }  // a wrong or damaged file: say why, change nothing
    const target = app.stores[data.store.id];
    if (await ask("Load catalogue", `Replace ${target.name} (${target.products.length} products) with ${data.store.name} from ${file.name} (${data.store.products.length} products)? Undo brings the old one back.`,
      [{value: "cancel", label: "Cancel"}, {value: "load", label: "Replace"}]) !== "load") return;
    for (const [id, url] of Object.entries(data.images)) if (await addImageUrl(url) !== id) notify(`Image ${id} was re-keyed on load`);
    commit(`Load ${file.name}`, [["stores", data.store.id]], () => { app.stores[data.store.id] = data.store; });
    notify(`Loaded ${data.store.products.length} products from ${file.name}`);
    if (data.store.id !== app.storeId) go(["s", data.store.id, "admin"]);
    else replaceQuery({tab: "product"});
  }
  /** Command. Put the demo catalogue back (undoable). */
  async function reset() {
    if (await ask("Reset to demo", `Replace ${shop.name} with the original demo catalogue? Your edits go; undo brings them back.`, [{value: "cancel", label: "Cancel"}, {value: "reset", label: "Reset"}]) !== "reset") return;
    const fresh = demoStores()[shop.id];
    commit("Reset to demo", [["stores", shop.id]], () => { app.stores[shop.id] = fresh; });
    notify(`${fresh.name} is back to the demo catalogue`);
  }

  /** Pure function. True when a key event comes from a text field. */
  const typing = event => event.target.closest?.("input, textarea, select, [contenteditable=true]");
  /** Command. Admin shortcuts: Ctrl+S save, Ctrl+O open, N new product, Delete delete product. */
  function onKey(event) {
    if (document.querySelector("dialog[open]")) return;
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    if (mod && key === "s") { event.preventDefault(); save(); }
    else if (mod && key === "o") { event.preventDefault(); load(); }
    else if (!mod && !event.altKey && !typing(event) && key === "n") { event.preventDefault(); addProduct(); }
    else if (!mod && !typing(event) && event.key === "Delete") { event.preventDefault(); remove(); }
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="admin">
  {#key splitAxis()}
  <SplitPane orientation={splitAxis()} splits={splitAxis() === "horizontal" ? [0.24] : [0.3]} minPanePx={splitAxis() === "horizontal" ? 280 : 160}>
    {#snippet children(pane)}
      {#if pane === 0}
        <aside class="list-pane" aria-label="Products">
          <div class="theme-toolbar" aria-label="Product list bar">
            <span class="bar-label">Products</span>
            <div class="bar-fill"></div>
            <button class="theme-control icon-button" type="button" aria-label="New product (N)" onclick={addProduct}><iconify-icon icon="mdi:plus"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Duplicate product" disabled={!product} onclick={duplicate}><iconify-icon icon="mdi:content-copy"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Move up" disabled={!product || shop.products[0] === product} onclick={() => move(-1)}><iconify-icon icon="mdi:arrow-up"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Move down" disabled={!product || shop.products.at(-1) === product} onclick={() => move(1)}><iconify-icon icon="mdi:arrow-down"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Delete product (Delete)" disabled={!product} onclick={remove}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
          </div>
          <div class="theme-toolbar" aria-label="Find product">
            <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input bind:value={filter} placeholder="Find product" aria-label="Find product" /></label>
            <span class="joined-control bar-readout sq-2">{shown.length}</span>
          </div>
          <ul class="rows" role="listbox" aria-label="Products">
            {#each shown as p (p.id)}
              <li><button class="row" class:on={tab === "product" && product?.id === p.id} role="option" aria-selected={tab === "product" && product?.id === p.id} type="button" onclick={() => select(p.id)}>
                <span class="thumb"><ProductImage product={p} choice={firstAvailableChoice(p)} storeId={shop.id} alt="" /></span>
                <span class="what"><span class="name">{p.name}</span><span class="muted">{p.category} · {totalStock(p)} in stock</span></span>
                <span class="mono price">{money(p.price)}</span>
              </button></li>
            {:else}
              <li class="none muted">No product matches "{filter}"</li>
            {/each}
          </ul>
        </aside>
      {:else}
        <section class="edit-pane" aria-label="Editor">
          <div class="theme-toolbar" aria-label="Editor bar">
            <button class="theme-control theme-tab sq-4" class:active={tab === "product"} aria-pressed={tab === "product"} type="button" onclick={() => replaceQuery({...route.query, tab: "product"})}>Product</button>
            <button class="theme-control theme-tab sq-4" class:active={tab === "store"} aria-pressed={tab === "store"} type="button" onclick={() => replaceQuery({...route.query, tab: "store"})}>Store</button>
            <span class="bar-text">{tab === "product" ? product?.name ?? "No products" : shop.name}{app.edited[shop.id] ? " · edited" : " · demo"}</span>
            <div class="bar-fill"></div>
            <button class="theme-control sq-4" type="button" title="Open a catalogue file (Ctrl+O)" onclick={load}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon>Open</button>
            <button class="theme-control sq-4" type="button" title="Save the catalogue to a file (Ctrl+S)" onclick={save}><iconify-icon icon="mdi:content-save-outline"></iconify-icon>Save</button>
            <button class="theme-control sq-4" type="button" title="Back to the demo catalogue" onclick={reset}><iconify-icon icon="mdi:restore"></iconify-icon>Reset</button>
            <button class="theme-control icon-button" type="button" aria-label="View in shop" disabled={tab === "product" && !product} onclick={() => tab === "product" ? go(["s", shop.id, "p", product.id]) : go(["s", shop.id])}><iconify-icon icon="mdi:storefront-outline"></iconify-icon></button>
          </div>
          <div class="scroll">
            {#if tab === "store"}<StoreEditor {shop} />
            {:else if product}{#key product.id}<ProductEditor {shop} {product} {modelKinds} />{/key}
            {:else}<div class="empty-state"><iconify-icon icon="mdi:package-variant"></iconify-icon><p>No products. Add one with the plus button.</p></div>{/if}
          </div>
        </section>
      {/if}
    {/snippet}
  </SplitPane>
  {/key}
</div>

<style>
  .admin { position: absolute; inset: var(--zero); }
  .list-pane, .edit-pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .list-pane { background: var(--panel); }
  .scroll { flex: 1; min-height: var(--zero); overflow: auto; }
  .bar-field { gap: var(--space-small); padding-left: var(--text-inset); color: var(--muted); }
  .bar-field input { padding-left: var(--zero); }
  .rows { list-style: none; margin: var(--zero); padding: var(--zero); flex: 1; min-height: var(--zero); overflow: auto; }
  .row { display: grid; grid-template-columns: var(--toolbar-height) 1fr auto; gap: var(--space-medium); align-items: center; width: var(--full); padding: var(--zero) var(--text-inset) var(--zero) var(--zero); border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: none; color: var(--text); text-align: left; cursor: pointer; }
  .row:hover { background: var(--hover); }
  .row:focus { outline: none; background: var(--hover); }
  .row.on { background: var(--selection); box-shadow: inset var(--space-small) var(--zero) var(--zero) var(--accent); }
  .thumb { width: var(--toolbar-height); height: calc(var(--toolbar-height) - var(--line-width)); display: block; border-right: var(--line-width) solid var(--line); }
  .what { display: flex; flex-direction: column; min-width: var(--zero); }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; letter-spacing: normal; }
  .what .muted { font-size: var(--font-size-small); }
  .price { font-size: var(--font-size-small); }
  .none { padding: var(--space-medium) var(--pane-gutter); }
</style>
