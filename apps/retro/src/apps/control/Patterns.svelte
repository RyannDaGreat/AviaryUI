<!--
  Desktop Pattern (Pebble): an 8x8 one-bit pattern editor. Click or drag over the big grid to flip bits; pick a
  starting pattern and its two colours; the preview tiles the pattern as the desktop will.
-->
<script>
  import {PEBBLE_PATTERNS} from "../../os/wallpapers.js";

  let {os, win, draft = $bindable(), onchange} = $props();

  const start = PEBBLE_PATTERNS[draft.wallpaper.id] ?? PEBBLE_PATTERNS["pebble-dither"];
  let bits = $state(draft.wallpaper.bits ?? start.bits);
  let fg = $state(draft.wallpaper.fg ?? start.fg);
  let bg = $state(draft.wallpaper.bg ?? start.bg);
  let painting = null;  // the bit value a drag paints, or null when not dragging

  /** Command. Writes the edited pattern into the draft. */
  function commit() {
    draft.wallpaper = {id: "pebble-custom", mode: "tile", bits, fg, bg};
    onchange?.();
  }

  /** Pure function. Bits with bit i set to value. Example: setBit("0000", 2, "1") // "0010" */
  function setBit(all, i, value) {
    return all.slice(0, i) + value + all.slice(i + 1);
  }

  /** Command. Starts a drag on bit i: it flips, and the drag paints that new value. */
  function press(i) {
    painting = bits[i] === "1" ? "0" : "1";
    bits = setBit(bits, i, painting);
    commit();
  }

  /** Command. Drag over bit i paints it. */
  function over(i) {
    if (painting === null || bits[i] === painting) return;
    bits = setBit(bits, i, painting);
    commit();
  }

  /** Command. Loads a preset pattern. */
  function preset(id) {
    ({bits, fg, bg} = PEBBLE_PATTERNS[id]);
    commit();
  }

  /** Pure function. CSS for the tiled preview: each bit 2x2 px. */
  function tileStyle(pattern, ink, paper) {
    const cells = [...pattern].map((bit, i) => bit === "1" ? `<rect x="${i % 8}" y="${Math.floor(i / 8)}" width="1" height="1"/>` : "").join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 8 8" shape-rendering="crispEdges"><rect width="8" height="8" fill="${paper}"/><g fill="${ink}">${cells}</g></svg>`;
    return `background: url("data:image/svg+xml,${encodeURIComponent(svg)}") 0 0 / 16px 16px;`;
  }
</script>

<svelte:window onpointerup={() => painting = null} />

<div class="patterns">
  <div class="top">
    <div class="grid r-sunken" role="grid" tabindex="-1" aria-label="Pattern bits" onpointerleave={() => painting = null}>
      {#each bits as bit, i}
        <div class={["bit", {on: bit === "1"}]} role="gridcell" aria-selected={bit === "1"} tabindex="-1" style="--ink:{fg};--paper:{bg}"
          onpointerdown={event => { event.preventDefault(); press(i); }} onpointerenter={() => over(i)}></div>
      {/each}
    </div>
    <div class="side">
      <div class="preview r-sunken" style={tileStyle(bits, fg, bg)} aria-label="Preview"></div>
      <label class="row"><input type="color" class="swatch" bind:value={fg} oninput={commit} aria-label="Ink color" />Ink</label>
      <label class="row"><input type="color" class="swatch" bind:value={bg} oninput={commit} aria-label="Paper color" />Paper</label>
      <button type="button" class="r-btn" onclick={() => { bits = [...bits].map(b => b === "1" ? "0" : "1").join(""); commit(); }}>Invert</button>
    </div>
  </div>
  <div class="presets">
    {#each Object.entries(PEBBLE_PATTERNS) as [id, pattern]}
      <button type="button" class="r-btn swatchbtn" data-tip={pattern.name} aria-label={pattern.name} onclick={() => preset(id)}>
        <span class="mini" style={tileStyle(pattern.bits, pattern.fg, pattern.bg)}></span>
      </button>
    {/each}
  </div>
</div>

<style>
  .patterns { --cell: 16px; --gap: 8px; --preview: 96px; --swatch: 22px; --mini: 24px; display: flex; flex-direction: column; gap: var(--gap); }
  .top { display: flex; gap: var(--gap); }
  .grid { display: grid; grid-template-columns: repeat(8, var(--cell)); grid-auto-rows: var(--cell); align-self: flex-start; gap: 1px; padding: 1px; background: #888; touch-action: none; }
  .bit { width: var(--cell); height: var(--cell); background: var(--paper); cursor: crosshair; }
  .bit.on { background: var(--ink); }
  .side { display: flex; flex-direction: column; gap: var(--gap); flex: 1; }
  .preview { height: var(--preview); }
  .row { display: flex; align-items: center; gap: var(--gap); }
  .swatch { width: var(--swatch); height: var(--swatch); padding: 0; border: 1px solid #000; }
  .presets { display: flex; flex-wrap: wrap; gap: var(--gap); }
  .swatchbtn { padding: 3px; min-width: 0; }
  .mini { display: block; width: var(--mini); height: var(--mini); }
</style>
