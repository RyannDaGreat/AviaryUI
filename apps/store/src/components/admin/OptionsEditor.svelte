<script>
  /**
   * Edits a product's options (Colour, Size…), their values (label, swatch, price change) and the stock of every
   * variant. Adding an option keeps the old counts on its first value; removing one adds its variants' counts together.
   */
  import {squares} from "../../aviary/bar/squares.js";
  import {allVariantKeys} from "../../lib/model.js";
  import {restock} from "../../lib/admin.svelte.js";
  import {uniqueId} from "../../lib/catalogue-file.js";
  let {product, edit} = $props();

  const variants = $derived(allVariantKeys(product).map(key => ({key, label: key === "" ? "Only variant" : key.split("/").map((id, i) => product.options[i].values.find(v => v.id === id)?.label ?? id).join(" · ")})));

  /** Command. Add an option; existing stock moves to its first value. */
  function addOption() {
    edit("Add option", p => {
      const name = uniqueId("Option", p.options.map(o => o.name.toLowerCase())).replace(/^./, c => c.toUpperCase());
      const old = p.stock;
      p.options.push({name, values: [{id: "one", label: "One"}]});
      p.stock = Object.fromEntries(Object.entries(old).map(([key, units]) => [key === "" ? "one" : `${key}/one`, units]));
    });
  }
  /** Command. Remove an option; variants that only differed by it add their stock together. */
  function removeOption(index) {
    edit("Remove option", p => {
      const merged = {};
      for (const [key, units] of Object.entries(p.stock)) { const ids = key === "" ? [] : key.split("/"); ids.splice(index, 1); const next = ids.join("/"); merged[next] = (merged[next] ?? 0) + units; }
      p.options.splice(index, 1);
      p.stock = merged;
    });
  }
  /** Command. Add a value to an option (its variants start with 0 in stock). */
  function addValue(index) {
    edit("Add value", p => {
      const option = p.options[index], id = uniqueId("new", option.values.map(v => v.id));
      option.values.push(option.name === "Colour" ? {id, label: "New colour", swatch: "#888888"} : {id, label: "New"});
      p.stock = restock(p);
    });
  }
  /** Command. Remove a value (its variants and their stock go). An option keeps at least one value. */
  function removeValue(index, valueIndex) {
    edit("Remove value", p => { p.options[index].values.splice(valueIndex, 1); p.stock = restock(p); });
  }
</script>

<div class="options">
  {#each product.options as option, oi (oi)}
    <div class="option">
      <div class="theme-toolbar framed attached">
        <label class="bar-field"><input value={option.name} aria-label="Option name" onchange={event => { const name = event.currentTarget.value.trim(); if (name) edit("Rename option", p => { p.options[oi].name = name; }); }} /></label>
        <button class="theme-control" use:squares={{min: 3}} type="button" onclick={() => addValue(oi)}><iconify-icon icon="mdi:plus"></iconify-icon>Value</button>
        <button class="theme-control icon-button" type="button" aria-label="Remove option {option.name}" onclick={() => removeOption(oi)}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
      </div>
      <table>
        <thead><tr><th>Label</th>{#if option.name === "Colour"}<th>Swatch</th>{/if}<th>Price change</th><th></th></tr></thead>
        <tbody>
          {#each option.values as value, vi (value.id)}
            <tr>
              <td><input value={value.label} aria-label="Value label" onchange={event => { const label = event.currentTarget.value.trim(); if (label) edit("Rename value", p => { p.options[oi].values[vi].label = label; }); }} /></td>
              {#if option.name === "Colour"}<td><input type="color" value={value.swatch ?? "#888888"} aria-label="Swatch of {value.label}" onchange={event => edit("Change swatch", p => { p.options[oi].values[vi].swatch = event.currentTarget.value; })} /></td>{/if}
              <td><input type="number" step="0.01" value={value.priceDelta ?? 0} aria-label="Price change of {value.label}" onchange={event => { const delta = Number(event.currentTarget.value); if (Number.isFinite(delta)) edit("Change price step", p => { p.options[oi].values[vi].priceDelta = delta || undefined; }); }} /></td>
              <td class="tool"><button class="icon" type="button" aria-label="Remove {value.label}" disabled={option.values.length === 1} onclick={() => removeValue(oi, vi)}><iconify-icon icon="mdi:close"></iconify-icon></button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/each}
  <div class="theme-toolbar framed">
    <button class="theme-control" use:squares={{min: 4}} type="button" onclick={addOption}><iconify-icon icon="mdi:plus"></iconify-icon>Add option</button>
    <span class="bar-text">{variants.length} {variants.length === 1 ? "variant" : "variants"}</span>
  </div>
  <table class="stock">
    <thead><tr><th>Variant</th><th>In stock</th></tr></thead>
    <tbody>
      {#each variants as variant (variant.key)}
        <tr><td>{variant.label}</td><td><input type="number" min="0" step="1" value={product.stock[variant.key]} aria-label="Stock of {variant.label}"
          onchange={event => { const units = Math.round(Number(event.currentTarget.value)); if (Number.isFinite(units) && units >= 0) edit("Change stock", p => { p.stock[variant.key] = units; }); else event.currentTarget.value = product.stock[variant.key]; }} /></td></tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .options { display: flex; flex-direction: column; gap: var(--space-medium); }
  table { width: var(--full); border-collapse: collapse; background: var(--panel); border: var(--line-width) solid var(--line); }
  th { text-align: left; font-family: var(--font-label); font-weight: 400; font-size: var(--font-size-small); color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); padding: var(--space-small) var(--text-inset); border-bottom: var(--line-width) solid var(--line); }
  td { padding: var(--zero); border-bottom: var(--line-width) solid var(--line); height: var(--facet-row); }
  td:not(:last-child) { border-right: var(--line-width) solid var(--line); }
  td:first-child { padding-left: var(--text-inset); }
  td input { width: var(--full); height: var(--facet-row); border: var(--zero); background: transparent; color: var(--text); padding: var(--zero) var(--text-inset); outline: none; }
  td:first-child input { padding-left: var(--zero); }
  td input:focus { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--zero) var(--accent); }
  td input[type="color"] { padding: var(--space-small); }
  .tool { width: var(--facet-row); text-align: center; }
  .icon { border: var(--zero); background: none; color: var(--muted); cursor: pointer; width: var(--full); height: var(--facet-row); }
  .icon:hover:not(:disabled) { color: var(--sale); background: var(--hover); }
  .icon:disabled { opacity: var(--disabled-ink); cursor: default; }
  .stock td:last-child { width: calc(4 * var(--toolbar-step)); }
  .stock input { font-family: var(--font-code); text-align: right; }
</style>
