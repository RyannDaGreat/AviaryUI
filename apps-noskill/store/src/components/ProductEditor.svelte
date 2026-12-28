<script>
  import Modal from './Modal.svelte';
  import Icon from './Icon.svelte';
  import ProductImage from './ProductImage.svelte';
  import { app, getProduct, updateProduct, deleteProduct, duplicateProduct, toastError, toast, go, productPath } from '../lib/state.svelte.js';
  import { IMAGE_VIEWS } from '../lib/state.svelte.js';
  import { MODEL_KINDS } from '../lib/models.js';
  import { imageFileToDataURL } from '../lib/files.js';
  import { money, vkey } from '../lib/util.js';

  const hit = $derived(getProduct(app.ui.editor));
  const p = $derived(hit && hit.product);
  const store = $derived(hit && hit.store);
  const categories = $derived(store ? [...new Set(store.products.map((x) => x.category))] : []);

  function close() {
    app.ui.editor = null;
  }
  const set = (patch, label) => updateProduct(p.id, patch, label);
  const text = (field, label) => (e) => set({ [field]: e.currentTarget.value }, `Edit ${label || field} of ${p.name}`);
  const numf = (field, label, min = 0) => (e) => {
    const v = parseFloat(e.currentTarget.value);
    if (!Number.isFinite(v) || v < min) {
      e.currentTarget.value = p[field];
      return toastError(`${label} must be a number of at least ${min}.`);
    }
    set({ [field]: v }, `Change ${label} of ${p.name}`);
  };
  const lines = (arr) => arr.join('\n');

  function setPrice(e) {
    const v = parseFloat(e.currentTarget.value);
    if (!Number.isFinite(v) || v < 0) {
      e.currentTarget.value = p.price;
      return toastError('Price must be a number, 0 or more.');
    }
    set({ price: v }, `Change price of ${p.name} to ${money(v)}`);
  }
  function setCompare(e) {
    const raw = e.currentTarget.value.trim();
    if (!raw) return set({ compareAt: null }, `Remove sale price of ${p.name}`);
    const v = parseFloat(raw);
    if (!Number.isFinite(v) || v <= p.price) {
      e.currentTarget.value = p.compareAt ?? '';
      return toastError('The “was” price must be higher than the price (or empty).');
    }
    set({ compareAt: v }, `Set was-price of ${p.name}`);
  }
  function setSpecs(e) {
    const specs = {};
    for (const ln of e.currentTarget.value.split('\n')) {
      const i = ln.indexOf(':');
      if (i > 0) specs[ln.slice(0, i).trim()] = ln.slice(i + 1).trim();
    }
    set({ specs }, `Edit specs of ${p.name}`);
  }

  // colours
  function setColour(i, patch) {
    const cols = p.colours.map((c) => ({ ...c }));
    const old = cols[i].name;
    cols[i] = { ...cols[i], ...patch };
    let patchAll = { colours: cols };
    if (patch.name !== undefined && patch.name !== old) {
      if (!patch.name.trim() || cols.some((c, j) => j !== i && c.name === patch.name)) return toastError('Colour names must be unique and not empty.');
      const stock = {};
      for (const [k, v] of Object.entries(p.stock)) {
        const [c, s] = k.split('|');
        stock[vkey(c === old ? patch.name : c, s)] = v;
      }
      patchAll.stock = stock;
    }
    set(patchAll, `Edit colour of ${p.name}`);
  }
  function addColour() {
    let n = p.colours.length + 1;
    while (p.colours.some((c) => c.name === 'Colour ' + n)) n++;
    set({ colours: [...p.colours, { name: 'Colour ' + n, hex: '#7a8fa3' }] }, `Add colour to ${p.name}`);
  }
  function removeColour(i) {
    if (p.colours.length <= 1) return toastError('A product needs at least one colour.');
    set({ colours: p.colours.filter((_, j) => j !== i) }, `Remove colour from ${p.name}`);
  }
  function setSizes(e) {
    const sizes = [...new Set(e.currentTarget.value.split(',').map((s) => s.trim()).filter(Boolean))];
    set({ sizes }, `Edit sizes of ${p.name}`);
  }
  function setMult(s, e) {
    const v = parseFloat(e.currentTarget.value);
    if (!Number.isFinite(v) || v <= 0) return toastError('Price multiplier must be above 0.');
    set({ sizeMult: { ...p.sizeMult, [s]: v } }, `Change ${s} price of ${p.name}`);
  }
  function setStock(k, e) {
    const v = Math.max(0, Math.floor(parseFloat(e.currentTarget.value) || 0));
    e.currentTarget.value = v;
    set({ stock: { ...p.stock, [k]: v } }, `Change stock of ${p.name}`);
  }

  // images
  function moveImg(i, d) {
    const arr = p.images.map((x) => ({ ...x }));
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    set({ images: arr }, `Reorder images of ${p.name}`);
  }
  function removeImg(i) {
    if (p.images.length <= 1) return toastError('Keep at least one image.');
    set({ images: p.images.filter((_, j) => j !== i) }, `Remove image from ${p.name}`);
  }
  function setView(i, view) {
    const arr = p.images.map((x) => ({ ...x }));
    arr[i] = { view };
    set({ images: arr }, `Change image view of ${p.name}`);
  }
  function addView() {
    const used = p.images.filter((x) => x.view).map((x) => x.view);
    const view = IMAGE_VIEWS.find((v) => !used.includes(v)) || 'hero';
    set({ images: [...p.images, { view }] }, `Add image to ${p.name}`);
  }
  async function upload(e) {
    const f = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!f) return;
    try {
      const src = await imageFileToDataURL(f);
      set({ images: [{ src, name: f.name }, ...p.images] }, `Upload image for ${p.name}`);
      toast(`Added “${f.name}” as the first image (stored inside the catalogue).`, { kind: 'ok' });
    } catch (err) {
      toastError(err.message);
    }
  }
  function setBg(i, v) {
    const bg = p.bg ? [...p.bg] : [...store.theme.bg];
    bg[i] = v;
    set({ bg }, `Change backdrop of ${p.name}`);
  }
  function del() {
    if (!confirm(`Delete “${p.name}”? You can undo this with Ctrl+Z.`)) return;
    close();
    deleteProduct(p.id);
    toast(`Deleted ${p.name}. Press Ctrl+Z to undo.`);
    go(`/s/${store.id}/admin`);
  }
  function dup() {
    const id = duplicateProduct(p.id);
    app.ui.editor = id;
    toast('Duplicated. You are now editing the copy.', { kind: 'ok' });
  }
</script>

{#if p}
  <Modal title="Edit product" onclose={close} wide>
    <div class="ed">
      <div class="prev">
        <div class="card"><ProductImage product={p} {store} image={p.images[0]} lazy={false} priority /></div>
        <p class="small muted">Live preview. Every change is applied immediately and can be undone with Ctrl+Z.</p>
        <div class="row wrap">
          <a class="btn sm" href={'#' + productPath(store.id, p.id)} onclick={close}>View page</a>
          <button class="btn sm" onclick={dup}><Icon name="copy" size={14} /> Duplicate</button>
          <button class="btn sm danger" onclick={del}><Icon name="trash" size={14} /> Delete</button>
        </div>
      </div>

      <div class="form">
        <fieldset>
          <legend>Basics</legend>
          <div class="g2">
            <div class="field"><label for="e-name">Name</label><input id="e-name" type="text" value={p.name} onchange={text('name')} /></div>
            <div class="field"><label for="e-brand">Brand</label><input id="e-brand" type="text" value={p.brand} onchange={text('brand')} /></div>
            <div class="field"><label for="e-cat">Category</label><input id="e-cat" type="text" list="cats" value={p.category} onchange={text('category')} /><datalist id="cats">{#each categories as c}<option value={c}></option>{/each}</datalist></div>
            <div class="field"><label for="e-tags">Tags (comma separated)</label><input id="e-tags" type="text" value={p.tags.join(', ')} onchange={(e) => set({ tags: e.currentTarget.value.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean) }, `Edit tags of ${p.name}`)} /></div>
          </div>
          <div class="field"><label for="e-desc">Description</label><textarea id="e-desc" value={p.description} onchange={text('description', 'description')}></textarea></div>
          <div class="g2">
            <div class="field"><label for="e-det">Highlights (one per line)</label><textarea id="e-det" rows="5" value={lines(p.details)} onchange={(e) => set({ details: e.currentTarget.value.split('\n').map((x) => x.trim()).filter(Boolean) }, `Edit highlights of ${p.name}`)}></textarea></div>
            <div class="field"><label for="e-spec">Specifications (Name: value per line)</label><textarea id="e-spec" rows="5" value={Object.entries(p.specs).map(([k, v]) => k + ': ' + v).join('\n')} onchange={setSpecs}></textarea></div>
          </div>
        </fieldset>

        <fieldset>
          <legend>Price &amp; listing</legend>
          <div class="g4">
            <div class="field"><label for="e-price">Price ($)</label><input id="e-price" type="number" min="0" step="0.01" value={p.price} onchange={setPrice} /></div>
            <div class="field"><label for="e-was">“Was” price ($, optional)</label><input id="e-was" type="number" min="0" step="0.01" value={p.compareAt ?? ''} onchange={setCompare} /></div>
            <div class="field"><label for="e-w">Weight (kg)</label><input id="e-w" type="number" min="0.01" step="0.01" value={p.weightKg} onchange={numf('weightKg', 'weight', 0.01)} /></div>
            <div class="field"><label for="e-f">Popularity (0–100)</label><input id="e-f" type="number" min="0" max="100" value={p.featured} onchange={numf('featured', 'popularity')} /></div>
          </div>
        </fieldset>

        <fieldset>
          <legend>Variants &amp; stock</legend>
          <div class="cols">
            {#each p.colours as c, i (i)}
              <div class="colr">
                <input type="color" value={c.hex} aria-label="Colour swatch for {c.name}" onchange={(e) => setColour(i, { hex: e.currentTarget.value })} />
                <input type="text" value={c.name} aria-label="Colour name" onchange={(e) => setColour(i, { name: e.currentTarget.value.trim() })} />
                <button class="iconbtn" onclick={() => removeColour(i)} aria-label="Remove colour {c.name}"><Icon name="trash" size={16} /></button>
              </div>
            {/each}
            <button class="btn sm" onclick={addColour}><Icon name="plus" size={14} /> Add colour</button>
          </div>
          <div class="field"><label for="e-sizes">Sizes (comma separated; empty for none)</label><input id="e-sizes" type="text" value={p.sizes.join(', ')} onchange={setSizes} placeholder="e.g. S, M, L" /></div>
          {#if p.sizes.length}
            <div class="mult small">Price multiplier per size:
              {#each p.sizes as s}<label>{s} ×<input type="number" min="0.1" step="0.05" value={p.sizeMult[s] ?? 1} onchange={(e) => setMult(s, e)} /></label>{/each}
            </div>
          {/if}
          <table class="stock">
            <thead><tr><th>Colour</th>{#if p.sizes.length}<th>Size</th>{/if}<th>In stock</th></tr></thead>
            <tbody>
              {#each p.colours as c}{#each p.sizes.length ? p.sizes : [''] as s}
                {const k = $derived(vkey(c.name, s))}
                <tr><td><i style:background={c.hex}></i>{c.name}</td>{#if p.sizes.length}<td>{s}</td>{/if}<td><input type="number" min="0" value={p.stock[k] ?? 0} onchange={(e) => setStock(k, e)} aria-label="Stock for {c.name} {s}" /></td></tr>
              {/each}{/each}
            </tbody>
          </table>
        </fieldset>

        <fieldset>
          <legend>3D model &amp; images</legend>
          <div class="g2">
            <div class="field"><label for="e-kind">3D model shape</label>
              <select id="e-kind" value={p.model.kind} onchange={(e) => set({ model: { ...p.model, kind: e.currentTarget.value } }, `Change 3D model of ${p.name}`)}>
                {#each MODEL_KINDS as k}<option value={k}>{k}</option>{/each}
              </select>
            </div>
            <div class="field"><span>Backdrop gradient (top / bottom)</span>
              <div class="row"><input type="color" value={(p.bg || store.theme.bg)[0]} onchange={(e) => setBg(0, e.currentTarget.value)} aria-label="Backdrop top colour" /><input type="color" value={(p.bg || store.theme.bg)[1]} onchange={(e) => setBg(1, e.currentTarget.value)} aria-label="Backdrop bottom colour" />
                {#if p.bg}<button class="btn sm ghost" onclick={() => set({ bg: null }, 'Reset backdrop')}>Reset</button>{/if}</div>
            </div>
          </div>
          <div class="imgs">
            {#each p.images as im, i (i + (im.view || im.name || ''))}
              <div class="im card">
                <div class="imt"><ProductImage product={p} {store} image={im} lazy={false} /></div>
                <div class="imc">
                  {#if im.src}
                    <span class="small" title={im.name}>Uploaded<br />{(im.name || 'image').slice(0, 14)}</span>
                  {:else}
                    <select value={im.view} onchange={(e) => setView(i, e.currentTarget.value)} aria-label="Rendered view for image {i + 1}">
                      {#each IMAGE_VIEWS as v}<option value={v}>{v}</option>{/each}
                    </select>
                  {/if}
                  <div class="row">
                    <button class="iconbtn" onclick={() => moveImg(i, -1)} disabled={i === 0} aria-label="Move image earlier"><Icon name="left" size={16} /></button>
                    <button class="iconbtn" onclick={() => moveImg(i, 1)} disabled={i === p.images.length - 1} aria-label="Move image later"><Icon name="right" size={16} /></button>
                    <button class="iconbtn" onclick={() => removeImg(i)} aria-label="Remove image"><Icon name="trash" size={16} /></button>
                  </div>
                </div>
              </div>
            {/each}
          </div>
          <div class="row wrap">
            <button class="btn sm" onclick={addView}><Icon name="plus" size={14} /> Add rendered view</button>
            <label class="btn sm upl"><Icon name="upload" size={14} /> Upload image…<input type="file" accept="image/*" onchange={upload} hidden /></label>
            <span class="small muted">Uploads are resized and stored inside the catalogue file.</span>
          </div>
        </fieldset>
      </div>
    </div>
    {#snippet footer()}
      <span class="muted small grow">Changes save to this browser automatically. Use “Save catalogue” in the admin panel to write a file.</span>
      <button class="btn primary" onclick={close}>Done</button>
    {/snippet}
  </Modal>
{/if}

<style>
  .ed {
    display: grid;
    grid-template-columns: 220px 1fr;
    gap: 22px;
  }
  .prev {
    position: sticky;
    top: 0;
    align-self: start;
  }
  .prev .card {
    overflow: hidden;
    margin-bottom: 8px;
  }
  fieldset {
    border: 1px solid var(--line);
    border-radius: 12px;
    margin: 0 0 14px;
    padding: 6px 14px 8px;
  }
  legend {
    font-weight: 800;
    padding: 0 6px;
  }
  .g2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 14px;
  }
  .g4 {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0 12px;
  }
  .cols {
    display: grid;
    gap: 8px;
    margin: 8px 0 12px;
    justify-items: start;
  }
  .colr {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .colr input[type='color'] {
    width: 42px;
    height: 36px;
    padding: 2px;
    border: 1.5px solid var(--line);
    border-radius: 8px;
    background: var(--card);
  }
  .mult {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 10px;
  }
  .mult input {
    width: 70px;
    padding: 0.3em 0.5em;
    margin-left: 4px;
  }
  .stock {
    border-collapse: collapse;
    width: 100%;
    font-size: 0.9rem;
    margin-bottom: 6px;
  }
  .stock th, .stock td {
    text-align: left;
    padding: 4px 8px;
    border-bottom: 1px solid var(--line);
  }
  .stock td input {
    width: 90px;
    padding: 0.25em 0.5em;
  }
  .stock i {
    display: inline-block;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    margin-right: 6px;
    box-shadow: 0 0 0 1.5px var(--line);
  }
  .imgs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
    gap: 10px;
    margin: 10px 0;
  }
  .im {
    overflow: hidden;
  }
  .imc {
    padding: 6px;
    display: grid;
    gap: 4px;
  }
  .imc select {
    padding: 0.25em 0.4em;
  }
  .imc .iconbtn {
    width: 30px;
    height: 30px;
  }
  .upl {
    cursor: pointer;
  }
  @media (max-width: 760px) {
    .ed { grid-template-columns: 1fr; }
    .prev { position: static; }
    .g2, .g4 { grid-template-columns: 1fr 1fr; }
  }
</style>
