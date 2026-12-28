<!--
  SymbolLibrary: search box and grouped list of schematic symbols. Clicking a row arms the symbol; the next click on the sheet places it.
  A preview card under the list shows the symbol under the pointer with its plain-words description.
-->
<script>
  import {allSymbols} from "../core/symbols.js";
  import {renderSchematicSvg} from "../core/schematicSvg.js";

  let {onarm, armed = null} = $props();
  let query = $state("");
  let hovered = $state(null);

  const SYMBOLS = allSymbols();
  const PREVIEW_PAD = 6;  // schematic units of room around the symbol in the preview

  /**
   * Pure function. Symbols whose name, id or group contain every word of the query, grouped in library order.
   * @param {object[]} symbols
   * @param {string} text
   * @returns {[string, object[]][]}
   * @example groupSymbols([{id: 'R', name: 'Resistor', group: 'Passive'}], 'res')[0][0] // 'Passive'
   */
  export function groupSymbols(symbols, text) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = s => words.every(w => `${s.name} ${s.id} ${s.group} ${s.desc}`.toLowerCase().includes(w));
    const groups = new Map();
    for (const s of symbols.filter(hit)) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
    return [...groups];
  }

  /** Pure function. Preview SVG of one symbol alone. @example preview(SYMBOLS[0]).includes('<svg') // true */
  function preview(symbol) {
    const part = {uid: "pv", symbol: symbol.id, ref: "", value: "", x: 0, y: 0, rot: 0, mirror: false};
    const b = symbol.bounds, w = b.x2 - b.x1 + 2 * PREVIEW_PAD, h = b.y2 - b.y1 + 2 * PREVIEW_PAD;
    return `<svg viewBox="${b.x1 - PREVIEW_PAD} ${b.y1 - PREVIEW_PAD} ${w} ${h}" class="sch-sheet preview-svg">${renderSchematicSvg({parts: [part], wires: [], labels: [], powers: [], noconnects: [], texts: []}).body}</svg>`;
  }

  const groups = $derived(groupSymbols(SYMBOLS, query));
  const shown = $derived(hovered ?? SYMBOLS.find(s => s.id === armed) ?? null);
</script>

<div class="theme-toolbar" aria-label="Search parts">
  <label class="bar-input bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input type="search" placeholder="Search parts" aria-label="Search parts" bind:value={query} /></label>
</div>
<div class="scroll" role="listbox" aria-label="Parts">
  {#each groups as [group, symbols] (group)}
    <div class="list-group">{group}</div>
    {#each symbols as symbol (symbol.id)}
      <button class="list-row sym-row" type="button" role="option" aria-selected={armed === symbol.id} onmouseenter={() => { hovered = symbol; }} onmouseleave={() => { hovered = null; }} onclick={() => onarm(symbol.id)}>
        <span class="grow" title={symbol.desc}>{symbol.name}</span><span class="code">{symbol.ref}</span>
      </button>
    {/each}
  {/each}
  {#if !groups.length}<div class="list-row muted">No part matches "{query}".</div>{/if}
</div>
{#if shown}
  <div class="card preview">
    <h4>{shown.name}</h4>
    <div class="preview-box">{@html preview(shown)}</div>
    <p>{shown.desc}</p>
    <p class="muted">{shown.pins.length} pin{shown.pins.length === 1 ? "" : "s"}{shown.footprint ? `, default footprint ${shown.footprint}` : ""}</p>
  </div>
{:else}
  <div class="card preview"><p class="muted">Pick a part, then click on the sheet to place it. R turns it, X mirrors it, Esc stops.</p></div>
{/if}

<style>
  .scroll { flex: 1; min-height: var(--zero); overflow-y: auto; }
  .sym-row { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
  .sym-row[aria-selected='true'] { background: var(--selection); color: var(--accent); }
  .preview { flex: none; border-top: var(--line-width) solid var(--line); border-bottom: var(--zero); }
  .preview-box { height: calc(3 * var(--toolbar-height)); display: flex; align-items: center; justify-content: center; background: var(--canvas); border: var(--line-width) solid var(--line); margin-bottom: var(--space-small); }
  .preview-box :global(svg) { max-width: var(--full); max-height: var(--full); }
  .preview p { margin-bottom: var(--space-small); }
</style>
