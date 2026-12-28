<!--
  The palette pane: swatches of the document's palette (click: primary colour, right-click: secondary, double-click:
  edit), with add, remove and the palette dialog (import, export, sort, ramps). With a tileset, a second tab shows the tiles.
-->
<script>
  import TilesetPanel from "./TilesetPanel.svelte";
  import {hexToPixel, pixelToHex} from "../lib/color.js";
  import {refs} from "../lib/app.svelte.js";
  import {run} from "../lib/commands.js";

  let {ed} = $props();
  let tab = $state("palette");
  const palette = $derived(ed.doc.palette);
  const showTiles = $derived(tab === "tiles" && !!ed.doc.tileset);
  const primaryHex = $derived(pixelToHex(ed.primary));
  const secondaryHex = $derived(pixelToHex(ed.secondary));
  const inPalette = $derived(palette.some(hex => hex.toLowerCase() === primaryHex));

  /** Command. Add the primary colour to the end of the palette (undoable). */
  function addColor() {
    if (ed.primary >>> 24 !== 255) return ed.say("Only opaque colours go in the palette");
    if (inPalette) return ed.say("That colour is already in the palette");
    ed.doc.setPalette([...palette, primaryHex], "Add colour");
  }

  /** Command. Remove the swatch that is the primary colour (undoable). */
  function removeColor() {
    const index = palette.findIndex(hex => hex.toLowerCase() === primaryHex);
    if (index < 0) return ed.say("The primary colour is not in the palette");
    ed.doc.setPalette(palette.filter((_, i) => i !== index), "Remove colour");
  }

  /** Command. Pick a swatch: left button primary, right button secondary. */
  function pick(event, hex) {
    event.preventDefault();
    (event.button === 2 ? (ed.secondary = hexToPixel(hex)) : (ed.primary = hexToPixel(hex)));
  }
</script>

<section class="panel" aria-label="Palette">
  <div class="theme-toolbar">
    <button class="theme-control theme-tab sq-3" class:active={!showTiles} type="button" aria-pressed={!showTiles} onclick={() => (tab = "palette")}>Palette</button>
    {#if ed.doc.tileset}
      <button class="theme-control theme-tab sq-3" class:active={showTiles} type="button" aria-pressed={showTiles} onclick={() => (tab = "tiles")}>Tiles</button>
    {/if}
    <div class="bar-fill"></div>
    {#if !showTiles}
      <button class="icon-button theme-control" type="button" aria-label="Add primary colour" title="Add colour" onclick={addColor}><iconify-icon icon="mdi:plus"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Remove primary colour" title="Remove colour" onclick={removeColor}><iconify-icon icon="mdi:minus"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Colour ramp" title="Ramp (Ctrl+R)" onclick={() => run("ramp")}><iconify-icon icon="mdi:gradient-horizontal"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Palette files" title="Import or export" onclick={() => refs.dialogs.palette.open()}><iconify-icon icon="mdi:palette-outline"></iconify-icon></button>
    {/if}
  </div>
  {#if showTiles}
    <TilesetPanel {ed} />
  {:else}
    <div class="panel-body pad">
      <div class="swatches" role="listbox" aria-label="Palette colours">
        {#each palette as hex, index (index)}
          <button class="swatch" class:primary={hex.toLowerCase() === primaryHex} class:secondary={hex.toLowerCase() === secondaryHex} type="button" role="option" aria-selected={hex.toLowerCase() === primaryHex}
            style:background={hex} aria-label={hex} title={hex}
            onpointerdown={event => event.button === 2 && pick(event, hex)} onclick={event => pick(event, hex)} oncontextmenu={event => event.preventDefault()}
            ondblclick={() => refs.dialogs.color.open({palette: index})}></button>
        {/each}
      </div>
      <p class="hint">{palette.length} colours. Right-click sets the secondary colour; double-click edits.</p>
    </div>
  {/if}
</section>

<style>
  .swatches { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--swatch-size), 1fr)); }
  .swatch { aspect-ratio: 1; border: var(--zero); padding: var(--zero); cursor: pointer; position: relative; }
  .swatch:hover { z-index: var(--sticky-layer); outline: var(--line-width) solid var(--text); outline-offset: calc(-1 * var(--line-width)); }
  /* The primary swatch is framed twice (text colour inside the colour's own edge) so the frame reads on any colour; the secondary is framed once. */
  .swatch.primary { z-index: var(--sticky-layer); outline: var(--inset-width) solid var(--text); outline-offset: calc(-1 * var(--inset-width)); box-shadow: inset 0 0 0 var(--inset-width) var(--background); }
  .swatch.secondary:not(.primary) { outline: var(--line-width) dashed var(--text); outline-offset: calc(-1 * var(--line-width)); }
  .hint { padding-inline: var(--zero); padding-bottom: var(--zero); }
</style>
