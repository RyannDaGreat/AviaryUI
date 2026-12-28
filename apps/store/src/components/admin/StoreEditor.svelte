<script>
  /** Edits the store itself: names, banner text, look, categories, free-shipping threshold and promo codes. */
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {editStore, splitLines} from "../../lib/admin.svelte.js";
  import {FAMILIES} from "../../lib/theme.js";
  import {logoSvg, heroSvg, svgUrl} from "../../art/render.js";
  let {shop} = $props();
  const TYPES = [{value: "percent", label: "Percent off"}, {value: "fixed", label: "Dollars off"}, {value: "shipping", label: "Free shipping"}];
  /** Command. One undoable change to the store. */
  const edit = editStore;
</script>

{#snippet text(label, value, apply, hint = "")}
  <label class="field"><span>{label}</span><input {value} onchange={event => apply(event.currentTarget.value)} /><span class="hint">{hint}</span></label>
{/snippet}

<div class="editor">
  <div class="col">
    <section>
      <h2 class="section-label">Shop</h2>
      <div class="grid2">
        {@render text("Name", shop.name, value => edit("Rename store", s => { s.name = value.trim() || s.name; }))}
        {@render text("Short name", shop.short, value => edit("Edit short name", s => { s.short = value.trim() || s.short; }), "Top bar and search")}
      </div>
      {@render text("Tagline", shop.tagline, value => edit("Edit tagline", s => { s.tagline = value; }))}
      <label class="field"><span>About</span><textarea rows="4" value={shop.about} onchange={event => edit("Edit about", s => { s.about = event.currentTarget.value; })}></textarea><span class="hint"></span></label>
      <div class="grid2">
        <div class="field"><span>Colour family</span><div class="theme-toolbar framed"><div class="bar-slot bar-fill"><Dropdown items={FAMILIES} value={shop.family} ariaLabel="Store colour family" onchange={value => edit("Change look", s => { s.family = value; })} /></div></div><span class="hint">Applied when shoppers open this store</span></div>
        <label class="field"><span>Free standard shipping over (USD)</span><input type="number" min="0" step="1" value={shop.freeShippingOver} onchange={event => { const v = Number(event.currentTarget.value); if (Number.isFinite(v) && v >= 0) edit("Change free shipping", s => { s.freeShippingOver = v; }); }} /><span class="hint">US destinations</span></label>
      </div>
    </section>
    <section>
      <h2 class="section-label">Banner</h2>
      {@render text("Title", shop.hero.title, value => edit("Edit banner title", s => { s.hero.title = value; }))}
      {@render text("Subtitle", shop.hero.subtitle, value => edit("Edit banner subtitle", s => { s.hero.subtitle = value; }))}
      <div class="grid2">
        {@render text("Button", shop.hero.cta, value => edit("Edit banner button", s => { s.hero.cta = value; }))}
        <div class="field"><span>Button opens</span><div class="theme-toolbar framed"><div class="bar-slot bar-fill"><Dropdown items={shop.categories.map(c => ({value: c, label: c}))} value={shop.hero.category} ariaLabel="Banner category" onchange={value => edit("Change banner category", s => { s.hero.category = value; })} /></div></div><span class="hint"></span></div>
      </div>
    </section>
    <section>
      <h2 class="section-label">Categories</h2>
      <label class="field"><span>One per line, in menu order</span><textarea rows="6" value={shop.categories.join("\n")} onchange={event => { const text = event.currentTarget.value; if (!edit("Edit categories", s => { s.categories = splitLines(text); if (!s.categories.includes(s.hero.category)) s.hero.category = s.categories[0]; })) event.currentTarget.value = shop.categories.join("\n"); }}></textarea>
        <span class="hint">A category that still has products cannot be removed; move them first.</span></label>
    </section>
  </div>
  <div class="col">
    <section>
      <h2 class="section-label">Look</h2>
      <div class="art"><img class="logo" src={svgUrl(logoSvg(shop.id))} alt="Logo" /><img class="hero" src={svgUrl(heroSvg(shop.id))} alt="Banner art" /></div>
      <p class="hint">Logo and banner art are drawn by the store's art set.</p>
    </section>
    <section>
      <h2 class="section-label">Promo codes</h2>
      <table>
        <thead><tr><th>Code</th><th>Type</th><th>Value</th><th>Min. order</th><th></th></tr></thead>
        <tbody>
          {#each shop.promos as promo, i (i)}
            <tr>
              <td><input class="mono" value={promo.code} aria-label="Code" onchange={event => { const code = event.currentTarget.value.trim().toUpperCase(); if (code) edit("Edit promo code", s => { s.promos[i].code = code; }); }} /></td>
              <td class="type"><Dropdown items={TYPES} value={promo.type} ariaLabel="Promo type" onchange={value => edit("Change promo type", s => { s.promos[i].type = value; })} /></td>
              <td><input type="number" step="0.01" value={promo.value} aria-label="Value" disabled={promo.type === "shipping"} onchange={event => { const v = Number(event.currentTarget.value); if (Number.isFinite(v) && v >= 0) edit("Change promo value", s => { s.promos[i].value = v; }); }} /></td>
              <td><input type="number" step="1" value={promo.minSubtotal} aria-label="Minimum order" onchange={event => { const v = Number(event.currentTarget.value); if (Number.isFinite(v) && v >= 0) edit("Change promo minimum", s => { s.promos[i].minSubtotal = v; }); }} /></td>
              <td class="tool"><button class="icon" type="button" aria-label="Remove {promo.code}" onclick={() => edit("Remove promo", s => { s.promos.splice(i, 1); })}><iconify-icon icon="mdi:close"></iconify-icon></button></td>
            </tr>
            <tr class="desc"><td colspan="5"><input value={promo.description} aria-label="Description of {promo.code}" placeholder="Description shown to shoppers" onchange={event => edit("Edit promo text", s => { s.promos[i].description = event.currentTarget.value; })} /></td></tr>
          {/each}
        </tbody>
      </table>
      <div class="theme-toolbar framed">
        <button class="theme-control" use:squares={{min: 4}} type="button" onclick={() => edit("Add promo", s => { s.promos.push({code: `NEW${s.promos.length + 1}`, type: "percent", value: 10, minSubtotal: 0, description: "10% off"}); })}><iconify-icon icon="mdi:plus"></iconify-icon>Add code</button>
        <span class="bar-text">{shop.promos.length} codes</span>
      </div>
    </section>
  </div>
</div>

<style>
  .editor { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: calc(2 * var(--pane-gutter)); padding: var(--pane-gutter); }
  .col { display: flex; flex-direction: column; gap: calc(2 * var(--pane-gutter)); min-width: var(--zero); }
  section { display: flex; flex-direction: column; gap: var(--space-medium); }
  h2 { margin: var(--zero); font-weight: 400; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-medium); }
  .art { display: flex; gap: var(--space-medium); align-items: flex-start; }
  .art img { border: var(--line-width) solid var(--line); display: block; }
  .logo { width: calc(3 * var(--toolbar-step)); }
  .hero { flex: 1; min-width: var(--zero); }
  .hint { margin: var(--zero); font-size: var(--font-size-small); color: var(--muted); }
  table { width: var(--full); border-collapse: collapse; background: var(--panel); border: var(--line-width) solid var(--line); }
  th { text-align: left; font-family: var(--font-label); font-weight: 400; font-size: var(--font-size-small); color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); padding: var(--space-small) var(--text-inset); border-bottom: var(--line-width) solid var(--line); }
  td { padding: var(--zero); height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); }
  tr:not(.desc) td { border-bottom-style: dashed; }
  td:not(:last-child) { border-right: var(--line-width) solid var(--line); }
  .desc td { border-right: var(--zero); }
  td input { width: var(--full); height: var(--toolbar-height); border: var(--zero); background: transparent; color: var(--text); padding: var(--zero) var(--text-inset); outline: none; }
  td input:focus { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--zero) var(--accent); }
  td input:disabled { color: var(--muted); }
  .type { width: calc(4 * var(--toolbar-step)); }
  .type :global(.dd), .type :global(.dd-trigger) { width: var(--full); height: var(--toolbar-height); border: var(--zero); }
  .tool { width: var(--toolbar-height); }
  .icon { border: var(--zero); background: none; color: var(--muted); cursor: pointer; width: var(--full); height: var(--toolbar-height); }
  .icon:hover { color: var(--sale); background: var(--hover); }
  @media (max-width: 1300px) { .editor { grid-template-columns: 1fr; } }
</style>
