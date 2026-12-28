<script>
  import Icon from './Icon.svelte';
  import ProductImage from './ProductImage.svelte';
  import { app, route, getStore, updateStore, addProduct, duplicateProduct, deleteProduct, updateProduct, resetCatalogue, createStore, toast, toastError, go, storePath, totalStock } from '../lib/state.svelte.js';
  import { saveCatalogue, loadCatalogueFromFile } from '../lib/actions.js';
  import { fileEnv } from '../lib/files.js';
  import { money, isTyping } from '../lib/util.js';

  const store = $derived(getStore(route.store));
  const env = fileEnv();
  let newName = $state('');
  let sortBy = $state('name');
  let filter = $state('');

  const rows = $derived.by(() => {
    if (!store) return [];
    const q = filter.trim().toLowerCase();
    const l = store.products.filter((p) => !q || (p.name + p.brand + p.category).toLowerCase().includes(q));
    const cmp = { name: (a, b) => a.name.localeCompare(b.name), price: (a, b) => b.price - a.price, stock: (a, b) => totalStock(a) - totalStock(b), category: (a, b) => a.category.localeCompare(b.category) }[sortBy];
    return [...l].sort(cmp);
  });
  const lowCount = $derived(store ? store.products.filter((p) => totalStock(p) <= 5).length : 0);

  function priceChange(p, e) {
    const v = parseFloat(e.currentTarget.value);
    if (!Number.isFinite(v) || v < 0) {
      e.currentTarget.value = p.price;
      return toastError('Price must be a number, 0 or more.');
    }
    updateProduct(p.id, { price: v }, `Change price of ${p.name} to ${money(v)}`);
  }
  function addP() {
    const id = addProduct(store.id);
    app.ui.editor = id;
  }
  function delP(p) {
    if (!confirm(`Delete “${p.name}”? You can undo this with Ctrl+Z.`)) return;
    deleteProduct(p.id);
    toast(`Deleted ${p.name}. Press Ctrl+Z to undo.`);
  }
  function setPromo(i, patch) {
    const promos = store.promos.map((x) => ({ ...x }));
    promos[i] = { ...promos[i], ...patch };
    if (patch.code !== undefined) promos[i].code = patch.code.trim().toUpperCase();
    const p = promos[i];
    p.label = p.type === 'percent' ? `${p.value}% off your order` : p.type === 'amount' ? `$${p.value} off${p.minSubtotal ? ' orders over $' + p.minSubtotal : ''}` : 'Free standard shipping';
    updateStore(store.id, { promos }, 'Edit promo codes');
  }
  function addPromo() {
    updateStore(store.id, { promos: [...store.promos, { code: 'NEWCODE', type: 'percent', value: 5, minSubtotal: 0, label: '5% off your order' }] }, 'Add promo code');
  }
  function removePromo(i) {
    updateStore(store.id, { promos: store.promos.filter((_, j) => j !== i) }, 'Remove promo code');
  }
  function create() {
    const n = newName.trim();
    if (!n) return toastError('Give the new store a name first.');
    const id = createStore(n);
    newName = '';
    go(storePath(id, '/admin'));
  }
  function key(e) {
    if (route.name !== 'admin' || isTyping(e) || e.ctrlKey || e.metaKey) return;
    if (e.key === 'n') {
      e.preventDefault();
      addP();
    }
  }
</script>

<svelte:window onkeydown={key} />

{#if !store}
  <div class="container page empty card"><h3>Store not found</h3></div>
{:else}
  <div class="container page">
    <div class="row wrap ph">
      <div class="grow">
        <h1 class="page-title">Admin: {store.name}</h1>
        <p class="muted">Edit products, prices, stock and images. Changes are saved in this browser instantly and can be undone with <kbd>Ctrl</kbd> <kbd>Z</kbd>.</p>
      </div>
      {#if !app.admin}<button class="btn primary" onclick={() => (app.admin = true)}>Turn on admin mode</button>{/if}
    </div>

    <section class="card pad files">
      <h2>Catalogue file</h2>
      <p class="small muted">Save the whole catalogue (every store, product, price and uploaded image) to a file, and load it again later or on another computer.</p>
      <div class="row wrap">
        <button class="btn primary" onclick={() => saveCatalogue()} id="save-all"><Icon name="save" size={18} /> Save catalogue… <kbd>Ctrl S</kbd></button>
        <button class="btn" onclick={() => saveCatalogue(store.id)} id="save-store"><Icon name="download" size={18} /> Save this store only</button>
        <button class="btn" onclick={loadCatalogueFromFile} id="load-file"><Icon name="folder" size={18} /> Load catalogue file… <kbd>Ctrl O</kbd></button>
        <span class="spacer"></span>
        <button class="btn danger" onclick={() => { if (confirm('Reset all stores to the built-in demos? (Undo-able with Ctrl+Z)')) { resetCatalogue(); toast('Catalogue reset. Ctrl+Z brings your edits back.', { kind: 'ok' }); } }}><Icon name="rotate" size={18} /> Reset to built-in demos</button>
      </div>
      <p class="notice small {env.picker ? 'info' : ''}" style="margin:12px 0 0">
        {#if env.picker}<b>Direct file access is available:</b> Save opens a normal “Save as” dialog and Load opens a file picker.
        {:else}<b>Downloads mode:</b> {env.why}{/if}
      </p>
    </section>

    <div class="two">
      <section class="card pad">
        <h2>Store settings</h2>
        <div class="field"><label for="s-name">Store name</label><input id="s-name" type="text" value={store.name} onchange={(e) => updateStore(store.id, { name: e.currentTarget.value.trim() || store.name }, 'Rename store')} /></div>
        <div class="field"><label for="s-tag">Tagline</label><input id="s-tag" type="text" value={store.tagline} onchange={(e) => updateStore(store.id, { tagline: e.currentTarget.value }, 'Edit tagline')} /></div>
        <div class="field"><label for="s-hero">Hero headline</label><input id="s-hero" type="text" value={store.heroTitle} onchange={(e) => updateStore(store.id, { heroTitle: e.currentTarget.value }, 'Edit headline')} /></div>
        <div class="row wrap">
          <div class="field"><label for="s-acc">Accent colour</label><input id="s-acc" type="color" value={store.theme.accent} onchange={(e) => updateStore(store.id, { theme: { accent: e.currentTarget.value } }, 'Change accent colour')} /></div>
          <div class="field"><label for="s-deep">Deep colour</label><input id="s-deep" type="color" value={store.theme.deep} onchange={(e) => updateStore(store.id, { theme: { deep: e.currentTarget.value } }, 'Change deep colour')} /></div>
          <div class="field"><label for="s-free">Free shipping over ($)</label><input id="s-free" type="number" min="0" value={store.freeShipOver} onchange={(e) => updateStore(store.id, { freeShipOver: Math.max(0, parseFloat(e.currentTarget.value) || 0) }, 'Change free shipping threshold')} /></div>
        </div>
      </section>

      <section class="card pad">
        <h2>Promo codes</h2>
        {#each store.promos as pr, i}
          <div class="promo row">
            <input type="text" value={pr.code} aria-label="Code" onchange={(e) => setPromo(i, { code: e.currentTarget.value })} />
            <select value={pr.type} aria-label="Type" onchange={(e) => setPromo(i, { type: e.currentTarget.value })}>
              <option value="percent">% off</option><option value="amount">$ off</option><option value="freeship">Free shipping</option>
            </select>
            <input type="number" min="0" value={pr.value} aria-label="Value" disabled={pr.type === 'freeship'} onchange={(e) => setPromo(i, { value: parseFloat(e.currentTarget.value) || 0 })} />
            <input type="number" min="0" value={pr.minSubtotal || 0} aria-label="Minimum subtotal" title="Minimum subtotal" onchange={(e) => setPromo(i, { minSubtotal: parseFloat(e.currentTarget.value) || 0 })} />
            <button class="iconbtn" onclick={() => removePromo(i)} aria-label="Remove code {pr.code}"><Icon name="trash" size={16} /></button>
          </div>
        {/each}
        <p class="small muted">Columns: code · type · value · minimum subtotal.</p>
        <button class="btn sm" onclick={addPromo}><Icon name="plus" size={14} /> Add code</button>
        <hr />
        <h3>Create a new store</h3>
        <div class="row"><input type="text" placeholder="Store name" bind:value={newName} onkeydown={(e) => e.key === 'Enter' && create()} /><button class="btn" onclick={create}>Create</button></div>
      </section>
    </div>

    <section class="card pad prods">
      <div class="row wrap ph2">
        <h2 class="grow">Products <small class="muted">({store.products.length}{lowCount ? `, ${lowCount} low or out of stock` : ''})</small></h2>
        <input type="search" placeholder="Filter…" bind:value={filter} style="max-width:200px" aria-label="Filter products" />
        <select bind:value={sortBy} style="width:auto" aria-label="Sort admin table"><option value="name">Name</option><option value="category">Category</option><option value="price">Price</option><option value="stock">Stock (low first)</option></select>
        <button class="btn primary" onclick={addP} id="add-product"><Icon name="plus" size={16} /> New product <kbd>N</kbd></button>
      </div>
      <div class="tw">
        <table>
          <thead><tr><th></th><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th></th></tr></thead>
          <tbody>
            {#each rows as p (p.id)}
              <tr data-pid={p.id}>
                <td class="th"><ProductImage product={p} {store} image={p.images[0]} /></td>
                <td><b>{p.name}</b><br /><small class="muted">{p.brand} · {p.id}</small></td>
                <td>{p.category}</td>
                <td><input class="pin" type="number" min="0" step="0.01" value={p.price} onchange={(e) => priceChange(p, e)} aria-label="Price of {p.name}" /></td>
                <td><span class={["badge", { "out": totalStock(p) <= 0, "low": totalStock(p) > 0 && totalStock(p) <= 5 }]}>{totalStock(p)}</span></td>
                <td class="acts">
                  <button class="btn sm" onclick={() => (app.ui.editor = p.id)}><Icon name="edit" size={14} /> Edit</button>
                  <button class="iconbtn" onclick={() => duplicateProduct(p.id)} aria-label="Duplicate {p.name}" title="Duplicate"><Icon name="copy" size={16} /></button>
                  <button class="iconbtn" onclick={() => delP(p)} aria-label="Delete {p.name}" title="Delete"><Icon name="trash" size={16} /></button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  </div>
{/if}

<style>
  .ph { margin-bottom: 12px; }
  .files, .two, .prods { margin-bottom: 20px; }
  h2 { font-size: 1.15rem; }
  h3 { font-size: 1rem; }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
    align-items: start;
  }
  .two > section { margin: 0; }
  input[type='color'] {
    width: 56px;
    height: 38px;
    padding: 2px;
    border: 1.5px solid var(--line);
    border-radius: 8px;
    background: var(--card);
  }
  .promo {
    margin-bottom: 8px;
  }
  .promo input:first-child {
    max-width: 130px;
    text-transform: uppercase;
    font-weight: 700;
  }
  .promo input[type='number'] {
    max-width: 80px;
  }
  .promo select {
    width: auto;
  }
  .ph2 { margin-bottom: 10px; }
  .tw { overflow-x: auto; }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.92rem;
  }
  th {
    text-align: left;
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    padding: 8px;
  }
  td {
    padding: 8px;
    border-top: 1px solid var(--line);
    vertical-align: middle;
  }
  .th {
    width: 64px;
  }
  .th :global(.pimg) {
    border-radius: 10px;
  }
  .pin {
    width: 100px;
  }
  .acts {
    white-space: nowrap;
    text-align: right;
  }
  @media (max-width: 860px) {
    .two { grid-template-columns: 1fr; }
  }
</style>
