<!--
  BbTray: the parts tray. Search box and a grouped list of every part that fits a breadboard. Clicking a row puts the part in the hand;
  the next click on the board places it. A card under the list shows the part under the pointer, with how it sits on the board.
-->
<script>
  import {trayParts, catalogueEntry} from "./bbCatalogue.js";
  import {renderSchematicSvg} from "../core/schematicSvg.js";
  import {symbolById} from "../core/symbols.js";

  let {onarm, armed = null} = $props();
  let query = $state("");
  let hovered = $state(null);

  const PARTS = trayParts();
  const PREVIEW_PAD = 6;  // schematic units of room around the symbol in the preview

  /**
   * Pure function. Parts whose name, id, group or description contain every word of the query, grouped in library order.
   * @param {{id: string, name: string, group: string, desc: string}[]} parts
   * @param {string} text
   * @returns {[string, object[]][]}
   * @example groupParts([{id: 'R', name: 'Resistor', group: 'Passive', desc: 'limits current'}], 'res')[0][0] // 'Passive'
   * @example groupParts([{id: 'R', name: 'Resistor', group: 'Passive', desc: 'limits current'}], 'zzz') // []
   */
  export function groupParts(parts, text) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = p => words.every(w => `${p.name} ${p.id} ${p.group} ${p.desc}`.toLowerCase().includes(w));
    const groups = new Map();
    for (const p of parts.filter(hit)) groups.set(p.group, [...(groups.get(p.group) ?? []), p]);
    return [...groups];
  }

  /**
   * Pure function. How a part sits on the breadboard, in plain words.
   * @param {string} symbolId
   * @returns {string}
   * @example howItSits('TIMER_555') // 'Straddles the middle channel: one row of legs on each side, so no two legs share a strip.'
   * @example howItSits('R') // 'Two legs that bend: it can lie along a row or stand across strips. Set the leg spacing in the inspector.'
   * @example howItSits('Battery') // 'Two leads that go in any two holes. The body rests beside the board.'
   */
  export function howItSits(symbolId) {
    const entry = catalogueEntry(symbolId);
    if (entry.free) return "Two leads that go in any two holes. The body rests beside the board.";
    if (entry.dip || entry.kind === "button") return "Straddles the middle channel: one row of legs on each side, so no two legs share a strip.";
    if (entry.flex) return "Two legs that bend: it can lie along a row or stand across strips. Set the leg spacing in the inspector.";
    return `A row of ${entry.row.length} leg${entry.row.length === 1 ? "" : "s"} that plug into neighbouring holes.`;
  }

  /** Pure function. Preview SVG of one symbol alone. @example preview({id: 'R'}).includes('<svg') // true */
  function preview(part) {
    const symbol = symbolById(part.id), b = symbol.bounds, w = b.x2 - b.x1 + 2 * PREVIEW_PAD, h = b.y2 - b.y1 + 2 * PREVIEW_PAD;
    const placed = {uid: "pv", symbol: part.id, ref: "", value: "", x: 0, y: 0, rot: 0, mirror: false};
    return `<svg viewBox="${b.x1 - PREVIEW_PAD} ${b.y1 - PREVIEW_PAD} ${w} ${h}" class="sch-sheet preview-svg">${renderSchematicSvg({parts: [placed], wires: [], labels: [], powers: [], noconnects: [], texts: []}).body}</svg>`;
  }

  const groups = $derived(groupParts(PARTS, query));
  const shown = $derived(hovered ?? PARTS.find(p => p.id === armed) ?? null);
</script>

<div class="theme-toolbar" aria-label="Search parts">
  <label class="bar-input bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input type="search" placeholder="Search parts" aria-label="Search parts" bind:value={query} /></label>
</div>
<div class="scroll" role="listbox" aria-label="Parts tray">
  {#each groups as [group, parts] (group)}
    <div class="list-group">{group}</div>
    {#each parts as part (part.id)}
      <button class="list-row tray-row" type="button" role="option" aria-selected={armed === part.id} onmouseenter={() => { hovered = part; }} onmouseleave={() => { hovered = null; }} onclick={() => onarm(part.id)}>
        <span class="grow">{part.name}</span><span class="code">{part.ref}</span>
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
    <p class="muted">{howItSits(shown.id)}</p>
  </div>
{:else}
  <div class="card preview"><p class="muted">Pick a part, then click a hole on the board to place it. R turns it, Esc puts it back.</p></div>
{/if}

<style>
  .scroll { flex: 1; min-height: var(--zero); overflow-y: auto; }
  .tray-row { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
  .tray-row[aria-selected='true'] { background: var(--selection); color: var(--accent); }
  .preview { flex: none; border-top: var(--line-width) solid var(--line); border-bottom: var(--zero); }
  .preview-box { height: calc(3 * var(--toolbar-height)); display: flex; align-items: center; justify-content: center; background: var(--canvas); border: var(--line-width) solid var(--line); margin-bottom: var(--space-small); }
  .preview-box :global(svg) { max-width: var(--full); max-height: var(--full); }
  .preview p { margin-bottom: var(--space-small); }
</style>
