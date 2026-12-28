<script>
  /**
   * Edits one product: text, prices, category, lists, attributes, options with their stock, and its pictures (drawn art
   * parameters, uploaded images, 3D model kind). Each field commits on change (blur or Enter) as one undoable step.
   */
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import ProductImage from "../ProductImage.svelte";
  import OptionsEditor from "./OptionsEditor.svelte";
  import {editProduct, parseSpecs, splitList, splitLines} from "../../lib/admin.svelte.js";
  import {artOf, VIEWS} from "../../art/render.js";
  import {firstAvailableChoice} from "../../lib/model.js";
  import {openImages} from "../../lib/files.js";
  import {addImageFile} from "../../lib/images.svelte.js";
  import {notify} from "../../lib/state.svelte.js";
  let {shop, product, modelKinds} = $props();

  let view = $state(0);
  const kinds = $derived(artOf(shop.id).kinds);
  const kind = $derived(kinds[product.art.kind]);
  const params = $derived({...kind?.defaults, ...product.art.params});
  const choice = $derived(firstAvailableChoice(product));
  const hasColourOption = $derived(product.options.some(option => option.name === "Colour"));

  /** Command. One undoable change to this product. */
  const edit = (label, fn) => editProduct(product.id, label, fn);
  /** Pure function. A number from a field, or null when blank or not a number. */
  const num = text => text.trim() === "" || Number.isNaN(Number(text)) ? null : Number(text);
  /** Pure function. The editor for one art param: colour, number, true/false or text, from its default's type. */
  const paramType = (key, value) => typeof value === "boolean" ? "bool" : typeof value === "number" ? "number" : /^#[0-9a-f]{3,8}$/i.test(String(value)) ? "colour" : "text";

  /** Command. Upload images from the computer and add them to this product. */
  async function upload() {
    const files = await openImages();
    if (!files.length) return;
    const ids = [];
    for (const file of files) ids.push(await addImageFile(file));
    edit(`Add ${ids.length} image${ids.length === 1 ? "" : "s"}`, p => { p.images.push(...ids); });
    notify(`Added ${ids.length} image${ids.length === 1 ? "" : "s"} to ${product.name}`);
  }
</script>

{#snippet text(label, value, apply, hint = "")}
  <label class="field"><span>{label}</span><input {value} onchange={event => apply(event.currentTarget.value)} /><span class="hint">{hint}</span></label>
{/snippet}
{#snippet number(label, value, apply, step = "0.01", hint = "")}
  <label class="field"><span>{label}</span><input type="number" {step} value={value ?? ""} onchange={event => apply(num(event.currentTarget.value), event.currentTarget)} /><span class="hint">{hint}</span></label>
{/snippet}
{#snippet area(label, value, apply, hint = "", rows = 4)}
  <label class="field"><span>{label}</span><textarea {rows} {value} onchange={event => apply(event.currentTarget.value)}></textarea><span class="hint">{hint}</span></label>
{/snippet}

<div class="editor">
  <div class="col">
    <section>
      <h2 class="section-label">Basics</h2>
      <div class="grid2">
        {@render text("Name", product.name, value => edit("Rename product", p => { p.name = value.trim() || p.name; }))}
        {@render text("Brand", product.brand, value => edit("Edit brand", p => { p.brand = value.trim(); }))}
        <div class="field"><span>Category</span><div class="theme-toolbar framed"><div class="bar-slot bar-fill"><Dropdown items={shop.categories.map(c => ({value: c, label: c}))} value={product.category} ariaLabel="Category" onchange={value => edit("Change category", p => { p.category = value; })} /></div></div><span class="hint"></span></div>
        <label class="field"><span>Product id</span><input value={product.id} readonly /><span class="hint">Fixed: carts, orders and links use it</span></label>
        {@render number("Price (USD)", product.price, (value, input) => { if (value === null || value < 0) { input.value = product.price; notify("A price is a number of dollars, 0 or more", "error"); return; } edit("Change price", p => { p.price = value; }); })}
        {@render number("Was (USD, for a sale)", product.compareAt, value => edit("Change sale price", p => { p.compareAt = value; }), "0.01", "Blank: not on sale")}
        {@render number("Shipping weight (kg)", product.weight, (value, input) => { if (value === null || value < 0) { input.value = product.weight; return; } edit("Change weight", p => { p.weight = value; }); })}
        <label class="field"><span>Added</span><input type="date" value={product.added} onchange={event => edit("Change date", p => { p.added = event.currentTarget.value || p.added; })} /><span class="hint">Sorts "Newest"</span></label>
      </div>
      {@render text("Summary", product.summary, value => edit("Edit summary", p => { p.summary = value; }), "One sentence for cards and search")}
      {@render area("Description", product.description, value => edit("Edit description", p => { p.description = value; }), "A blank line starts a new paragraph", 6)}
      <div class="grid2">
        {@render text("Tags", product.tags.join(", "), value => edit("Edit tags", p => { p.tags = splitList(value); }), "Comma separated; searched")}
        {@render text("Badges", product.badges.join(", "), value => edit("Edit badges", p => { p.badges = splitList(value); }), "Shown on the card: New, Staff pick…")}
      </div>
    </section>
    <section>
      <h2 class="section-label">Details</h2>
      {@render area("Features", product.features.join("\n"), value => edit("Edit features", p => { p.features = splitLines(value); }), "One per line")}
      {@render area("Specifications", product.specs.map(([l, v]) => `${l}: ${v}`).join("\n"), value => edit("Edit specs", p => { p.specs = parseSpecs(value); }), "One \"Label: value\" per line", 6)}
      {@render area("Filter attributes", Object.entries(product.attrs).map(([k, v]) => `${k}: ${v}`).join("\n"), value => edit("Edit attributes", p => { p.attrs = Object.fromEntries(parseSpecs(value)); }), "One \"Name: value\" per line; the store's filters read them", 4)}
    </section>
    <section>
      <h2 class="section-label">Options and stock</h2>
      <OptionsEditor {product} {edit} />
    </section>
  </div>

  <div class="col">
    <section>
      <h2 class="section-label">Pictures</h2>
      <div class="preview"><ProductImage {product} {choice} media={{view}} storeId={shop.id} alt="Preview, {VIEWS[view]}" eager /></div>
      <div class="theme-toolbar framed views" aria-label="Preview view">
        {#each VIEWS as name, i}<button class="theme-control theme-tab" use:squares={{min: 2}} class:active={view === i} aria-pressed={view === i} type="button" onclick={() => { view = i; }}>{name}</button>{/each}
      </div>
      <div class="grid2">
        <div class="field"><span>Drawing</span><div class="theme-toolbar framed"><div class="bar-slot bar-fill"><Dropdown items={Object.entries(kinds).map(([value, k]) => ({value, label: k.label}))} value={product.art.kind} ariaLabel="Drawing kind" onchange={value => edit("Change drawing", p => { p.art = {kind: value, params: {}}; })} /></div></div><span class="hint"></span></div>
        <div class="field"><span>3D model</span><div class="theme-toolbar framed"><div class="bar-slot bar-fill"><Dropdown items={modelKinds} value={product.model.kind} ariaLabel="3D model kind" onchange={value => edit("Change 3D model", p => { p.model = {kind: value, params: {}}; })} /></div></div><span class="hint"></span></div>
      </div>
      {#if kind}
        <div class="params">
          {#each Object.entries(params) as [key, value] (key)}
            {@const type = paramType(key, kind.defaults[key] ?? value)}
            {@const spec = kind.spec?.[key]}
            {#if key === "colour" && hasColourOption}
              <p class="hint wide">colour: set by the Colour option below</p>
            {:else if type === "colour"}
              <label class="param"><span>{key}</span><input type="color" value={String(value).slice(0, 7)} onchange={event => edit(`Change ${key}`, p => { p.art.params[key] = event.currentTarget.value; })} /></label>
            {:else if type === "number"}
              <label class="param"><span>{key}</span>
                {#if spec}<input type="range" min={spec.min} max={spec.max} step={spec.step ?? "any"} {value} onchange={event => edit(`Change ${key}`, p => { p.art.params[key] = Number(event.currentTarget.value); })} /><span class="mono">{value}</span>
                {:else}<input type="number" step="any" {value} onchange={event => { const v = num(event.currentTarget.value); if (v !== null) edit(`Change ${key}`, p => { p.art.params[key] = v; }); }} />{/if}
              </label>
            {:else if type === "bool"}
              <label class="param"><span>{key}</span><input type="checkbox" checked={value} onchange={event => edit(`Change ${key}`, p => { p.art.params[key] = event.currentTarget.checked; })} /></label>
            {:else}
              <label class="param"><span>{key}</span><input value={String(value)} onchange={event => edit(`Change ${key}`, p => { p.art.params[key] = event.currentTarget.value; })} /></label>
            {/if}
          {/each}
        </div>
        <div class="theme-toolbar framed">
          <button class="theme-control" use:squares={{min: 4}} type="button" disabled={!Object.keys(product.art.params).length} onclick={() => edit("Reset drawing", p => { p.art.params = {}; })}>Reset drawing</button>
          <span class="bar-text">Uses the drawing's defaults</span>
        </div>
      {/if}
    </section>
    <section>
      <h2 class="section-label">Uploaded images</h2>
      <p class="hint">Shown before the drawn views, in this order. Kept in this browser and saved inside catalogue files.</p>
      {#if product.images.length}
        <ul class="uploads">
          {#each product.images as image, i (image + i)}
            <li>
              <ProductImage {product} media={{image}} storeId={shop.id} alt="Upload {i + 1}" />
              <div class="joined-controls tools">
                <button class="theme-control icon-button" type="button" aria-label="Move earlier" disabled={i === 0} onclick={() => edit("Reorder images", p => { [p.images[i - 1], p.images[i]] = [p.images[i], p.images[i - 1]]; })}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
                <button class="theme-control icon-button" type="button" aria-label="Remove image" onclick={() => edit("Remove image", p => { p.images.splice(i, 1); })}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
      <div class="theme-toolbar framed">
        <button class="theme-control" use:squares={{min: 4}} type="button" onclick={upload}><iconify-icon icon="mdi:image-plus"></iconify-icon>Upload images</button>
        <span class="bar-text">{product.images.length} uploaded</span>
      </div>
    </section>
  </div>
</div>

<style>
  .editor { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: calc(2 * var(--pane-gutter)); padding: var(--pane-gutter); }
  .col { display: flex; flex-direction: column; gap: calc(2 * var(--pane-gutter)); min-width: var(--zero); }
  section { display: flex; flex-direction: column; gap: var(--space-medium); }
  h2 { margin: var(--zero); font-weight: 400; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-medium); }
  .preview { aspect-ratio: 1; border: var(--line-width) solid var(--line); background: var(--raised); max-width: calc(14 * var(--toolbar-step)); }
  .views { max-width: calc(14 * var(--toolbar-step)); margin-top: calc(-1 * var(--space-medium) - var(--line-width)); }  /* attached under the preview: one shared line */
  .params { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(6 * var(--toolbar-step)), 1fr)); gap: var(--space-small) var(--space-medium); }
  .param { display: flex; align-items: center; gap: var(--space-small); min-height: var(--facet-row); }
  .param > span:first-child { flex: none; width: calc(3 * var(--toolbar-step)); font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); overflow: hidden; text-overflow: ellipsis; letter-spacing: normal; }
  .param input:not([type="checkbox"]) { flex: 1; min-width: var(--zero); }
  .param input[type="color"] { height: var(--facet-row); padding: var(--zero); border: var(--line-width) solid var(--line); background: none; }
  .param input:is([type="number"], :not([type])) { height: var(--facet-row); padding: var(--zero) var(--space-small); border: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); }
  .param .mono { font-size: var(--font-size-small); min-width: calc(var(--toolbar-height)); text-align: right; letter-spacing: normal; }
  .wide { grid-column: 1 / -1; margin: var(--zero); }
  .hint { margin: var(--zero); font-size: var(--font-size-small); color: var(--muted); }
  .uploads { list-style: none; margin: var(--zero); padding: var(--zero); display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(4 * var(--toolbar-step)), 1fr)); gap: var(--space-medium); }
  .uploads li { position: relative; aspect-ratio: 1; border: var(--line-width) solid var(--line); }
  .tools { position: absolute; right: var(--zero); bottom: var(--zero); display: flex; height: var(--toolbar-height); background: var(--panel); }
  .tools > :global(button) { height: var(--full); }
  .tools > :global(button:first-child) { margin-left: var(--zero); }
  @media (max-width: 1300px) { .editor { grid-template-columns: 1fr; } }
</style>
