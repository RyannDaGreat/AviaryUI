<!--
  The "Tiles" tab of the palette pane (tilemap mode). Two bars and a grid of the tileset's tiles as sharp thumbnails.
  Click a tile: primary tile; right-click: secondary tile; the first cell is the empty tile (0), which clears map cells.
  Bars: new blank tile, duplicate, delete, tile from selection, the tileset dialog; Map or Pixels mode (the tools place
  tiles, or draw inside tiles), new tilemap layer. Props: ed. It renders bars and a panel body (no section): the
  palette pane around it is the panel.
-->
<script module>
  const THUMB_SQUARES = 1.5;  // a tile cell is about this many squares wide: big enough to read, small enough to show several per row

  /**
   * Pure function. The whole-number enlargement for a tile's thumbnail: the one that gets the cell closest to `target` pixels.
   *
   * @param {number} tileWidth @param {number} tileHeight @param {number} target - wanted cell size in pixels
   * @returns {number} >= 1
   *
   * @example thumbScale(16, 16, 58) // 4
   * @example thumbScale(64, 32, 58) // 1
   * @example thumbScale(8, 8, 58) // 7
   */
  export const thumbScale = (tileWidth, tileHeight, target) => Math.max(1, Math.round(target / Math.max(tileWidth, tileHeight)));
</script>

<script>
  import {onMount} from "svelte";
  import TileThumb from "./TileThumb.svelte";
  import {refs} from "../lib/app.svelte.js";
  import {run} from "../lib/commands.js";
  import {addTilemapLayer, deletePrimaryTile, tileFromSelection} from "../lib/tileset_ops.js";

  let {ed} = $props();
  let stepPx = $state(0);  // --toolbar-step in pixels, measured (CSS cannot give a unitless number from a token)
  const doc = $derived(ed.doc);
  const tileset = $derived(doc.tileset);
  const count = $derived(tileset?.tiles.length ?? 0);
  const scale = $derived(tileset ? thumbScale(tileset.tileWidth, tileset.tileHeight, THUMB_SQUARES * stepPx) : 1);
  const side = $derived(tileset ? Math.max(tileset.tileWidth, tileset.tileHeight) : 1);  // the cell is square: the longer side
  const hasPrimary = $derived(ed.primaryTile >= 1 && ed.primaryTile <= count);
  const onTiles = $derived(ed.layer.kind === "tiles");

  /** Command. Measure the square step; again when the window changes (the unit follows the theme and zoom). */
  function measure() {
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;width:var(--toolbar-step);height:var(--line-width)";
    document.body.append(probe);
    stepPx = probe.getBoundingClientRect().width;
    probe.remove();
  }
  onMount(() => { measure(); addEventListener("resize", measure); return () => removeEventListener("resize", measure); });

  /** Command (undoable). Add a blank tile and select it. */
  function newTile() {
    ed.primaryTile = doc.addTiles([new Uint32Array(tileset.tileWidth * tileset.tileHeight)], "New tile");
  }

  /** Command (undoable). Copy the primary tile and select the copy. */
  function duplicateTile() {
    ed.primaryTile = doc.addTiles([tileset.tiles[ed.primaryTile - 1].slice()], "Duplicate tile");
  }

  /** Command. Left button: primary tile, right button: secondary tile. */
  function pick(event, number) {
    event.preventDefault();
    if (event.button === 2) ed.secondaryTile = number;
    else ed.primaryTile = number;
  }
</script>

<div class="theme-toolbar" aria-label="Tile tools">
  <button class="icon-button theme-control" type="button" aria-label="New blank tile" title="New tile" disabled={!tileset} onclick={newTile}><iconify-icon icon="mdi:plus-box-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Duplicate tile" title="Duplicate" disabled={!hasPrimary} onclick={duplicateTile}><iconify-icon icon="mdi:content-duplicate"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete tile" title="Delete" disabled={!hasPrimary} onclick={() => deletePrimaryTile(ed)}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Tile from selection" title="From selection" disabled={!tileset || !ed.selection} onclick={() => tileFromSelection(ed)}><iconify-icon icon="mdi:vector-selection"></iconify-icon></button>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Tileset settings" title="Tileset" onclick={() => refs.dialogs.tileset.open()}><iconify-icon icon="mdi:cog-outline"></iconify-icon></button>
</div>
<div class="theme-toolbar" aria-label="Tilemap mode">
  <button class="theme-control sq-2" class:active={ed.tileMode === "map"} type="button" aria-pressed={ed.tileMode === "map"} aria-label="Place tiles on the map" disabled={!onTiles} onclick={() => (ed.tileMode = "map")}>Map</button>
  <button class="theme-control sq-2" class:active={ed.tileMode === "pixels"} type="button" aria-pressed={ed.tileMode === "pixels"} aria-label="Draw pixels inside tiles" disabled={!onTiles} onclick={() => (ed.tileMode = "pixels")}>Pixels</button>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="New tilemap layer" title="New tilemap layer" disabled={!tileset} onclick={() => run("newTilemapLayer")}><iconify-icon icon="mdi:table-plus"></iconify-icon></button>
</div>
<div class="panel-body pad">
  {#if tileset}
    <div class="tiles" role="listbox" aria-label="Tiles" style:--cell={side * scale}>
      <button class="cell empty" class:primary={ed.primaryTile === 0} class:secondary={ed.secondaryTile === 0 && ed.primaryTile !== 0} type="button" role="option" aria-selected={ed.primaryTile === 0} aria-label="Empty tile" title="Empty"
        onpointerdown={event => event.button === 2 && pick(event, 0)} onclick={event => pick(event, 0)} oncontextmenu={event => event.preventDefault()}><iconify-icon icon="mdi:cancel"></iconify-icon></button>
      {#each tileset.tiles as pixels, index (index)}
        {@const number = index + 1}
        <button class="cell" class:primary={ed.primaryTile === number} class:secondary={ed.secondaryTile === number && ed.primaryTile !== number} type="button" role="option" aria-selected={ed.primaryTile === number} aria-label={`Tile ${number}`} title={`Tile ${number}`}
          onpointerdown={event => event.button === 2 && pick(event, number)} onclick={event => pick(event, number)} oncontextmenu={event => event.preventDefault()}>
          <TileThumb {pixels} width={tileset.tileWidth} height={tileset.tileHeight} {scale} rev={doc.rev} />
        </button>
      {/each}
    </div>
    <p class="hint">{count} {count === 1 ? "tile" : "tiles"}, {tileset.tileWidth} x {tileset.tileHeight} px. Right-click sets the secondary tile.</p>
  {:else}
    <p class="hint">This sprite has no tileset. Use the tileset settings to make one.</p>
  {/if}
</div>

<style>
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, calc(var(--cell) * var(--line-width) + 2 * var(--line-width))); gap: var(--space-small); justify-content: start; }
  .cell { display: flex; align-items: center; justify-content: center; padding: var(--zero); border: var(--line-width) solid var(--line); cursor: pointer; position: relative; color: var(--muted); background: conic-gradient(var(--checker-a) 25%, var(--checker-b) 0 50%, var(--checker-a) 0 75%, var(--checker-b) 0) 0 0 / var(--swatch-size) var(--swatch-size); }  /* checkerboard: transparent pixels show */
  .cell.empty { width: calc(var(--cell) * var(--line-width) + 2 * var(--line-width)); height: calc(var(--cell) * var(--line-width) + 2 * var(--line-width)); background: var(--panel); }
  .cell:hover { z-index: var(--sticky-layer); outline: var(--line-width) solid var(--text); outline-offset: calc(-1 * var(--line-width)); }
  /* The primary tile is framed twice (text colour, then the background's colour inside it) so the frame reads on any art; the secondary is dashed. */
  .cell.primary { z-index: var(--sticky-layer); outline: var(--inset-width) solid var(--text); outline-offset: calc(-1 * var(--inset-width)); box-shadow: inset 0 0 0 var(--inset-width) var(--background); }
  .cell.secondary { outline: var(--line-width) dashed var(--text); outline-offset: calc(-1 * var(--line-width)); }
  .hint { padding-inline: var(--zero); padding-bottom: var(--zero); }
</style>
