<!--
  Tileset: make the sprite's tileset (tile size, then empty, cut from the current frame, or cut from an image) together
  with a tilemap layer, or, when it has one, add more tiles to it from the frame or an image. Registers as
  refs.dialogs.tileset. The rows are the same in both cases: with a tileset the size rows are dimmed and inert.
-->
<script module>
  const SIZE_PRESETS = [8, 16, 24, 32];
  const DEFAULT_TILE = 16;
  const IMAGE_TYPES = {"image/*": [".png", ".gif", ".jpg", ".jpeg", ".webp", ".bmp"]};
  const SOURCES = [
    {id: "empty", label: "Empty", aria: "Start with no tiles"},
    {id: "frame", label: "Frame", aria: "Cut tiles from the current frame"},
    {id: "image", label: "Image", aria: "Cut tiles from an image"},
  ];

  /**
   * Pure function. What cutting an image into tiles gives, as a sentence for the Result row.
   *
   * @param {{width: number, height: number}} source - the pixels cut up
   * @param {number} tileWidth @param {number} tileHeight
   * @param {number} added - new tiles @param {number} skipped - cells whose tile was already there
   * @returns {string}
   *
   * @example cutSummary({width: 64, height: 32}, 16, 16, 7, 1) // "8 cells (4 x 2): 7 new tiles, 1 already there"
   * @example cutSummary({width: 8, height: 8}, 16, 16, 0, 0) // "The image is smaller than one tile"
   */
  export function cutSummary({width, height}, tileWidth, tileHeight, added, skipped) {
    const [cols, rows] = [Math.floor(width / tileWidth), Math.floor(height / tileHeight)];
    if (!cols || !rows) return "The image is smaller than one tile";
    return `${cols * rows} cells (${cols} x ${rows}): ${added} new ${added === 1 ? "tile" : "tiles"}${skipped ? `, ${skipped} already there` : ""}`;
  }
</script>

<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import FormRow from "./FormRow.svelte";
  import {ed, refs} from "../lib/app.svelte.js";
  import {guarded} from "../lib/project_io.js";
  import {openFile, pixelsFromImageFile} from "../lib/io/files.js";
  import {cutTiles, dedupeTiles, createTilesetWithTiles, addTilemapLayer} from "../lib/tileset_ops.js";
  import {canvasFits, CANVAS_LIMIT_TEXT} from "../lib/limits.js";

  let modal;
  let width = $state(DEFAULT_TILE), height = $state(DEFAULT_TILE), source = $state("empty"), image = $state(null), stamp = $state(0);
  const doc = $derived(ed.doc);
  const existing = $derived(doc.tileset);
  const tileWidth = $derived(existing ? existing.tileWidth : width), tileHeight = $derived(existing ? existing.tileHeight : height);
  const sizeOk = $derived(canvasFits(tileWidth, tileHeight));  // the canvas limit: a tile is drawn on one
  const presetItems = SIZE_PRESETS.map(size => ({value: size, label: `${size} x ${size}`}));
  const preset = $derived(tileWidth === tileHeight && SIZE_PRESETS.includes(tileWidth) ? tileWidth : undefined);
  const pixels = $derived.by(() => {  // what is cut up: the current frame (read again each time the dialog opens) or the chosen image
    void stamp;
    return source === "frame" ? {width: doc.width, height: doc.height, pixels: ed.flatten()} : source === "image" ? image : null;
  });
  const cut = $derived(sizeOk && pixels ? dedupeTiles(cutTiles(pixels.pixels, pixels.width, pixels.height, tileWidth, tileHeight), existing?.tiles) : {tiles: [], skipped: 0});
  const problem = $derived(sizeOk ? "" : `Tile ${CANVAS_LIMIT_TEXT.toLowerCase()}`);
  const result = $derived(problem
    || (source === "empty" ? "No tiles yet: add them in the Tiles tab" : pixels ? cutSummary(pixels, tileWidth, tileHeight, cut.tiles.length, cut.skipped) : "Choose an image to cut into tiles"));
  const canApply = $derived(sizeOk && (source === "empty" ? !existing : cut.tiles.length > 0));

  refs.dialogs.tileset = {
    /** Command. Show the dialog, starting from a fresh choice (the image is forgotten). */
    open() {
      source = ed.doc.tileset ? "image" : "empty";
      image = null;
      stamp++;
      modal.open();
    },
  };

  /** Command. Choose a source: tiles from an empty set, the frame or an image. */
  const choose = id => { source = id; };

  /** Command. Pick an image file and keep its pixels. */
  const loadImage = guarded("load the image", async () => {
    const picked = await openFile({description: "Image", accept: IMAGE_TYPES});
    if (!picked) return;
    const {width: imageWidth, height: imageHeight, pixels: imagePixels} = await pixelsFromImageFile(picked.file);
    image = {name: picked.file.name, width: imageWidth, height: imageHeight, pixels: imagePixels};
  });

  /** Command (undoable). Make the tileset and a tilemap layer for it, or add the tiles to the existing tileset. */
  function apply() {
    if (!canApply) return;
    const tiles = cut.tiles;  // read first: once the tileset has them, `cut` (which leaves out tiles already there) is empty
    modal.close();
    if (existing) {
      ed.primaryTile = doc.addTiles(tiles, "Add tiles");
      ed.say(`Added ${tiles.length} tiles`);
      return;
    }
    createTilesetWithTiles(doc, tileWidth, tileHeight, tiles);
    addTilemapLayer(ed);
    ed.primaryTile = tiles.length ? 1 : 0;
    ed.say(`Made a ${tileWidth} x ${tileHeight} tileset with ${tiles.length} tiles`);
  }
</script>

<Modal bind:this={modal} title="Tileset" class="fit">
  <form onsubmit={event => { event.preventDefault(); apply(); }}>
    <button type="submit" hidden aria-hidden="true" tabindex="-1">Apply</button>  <!-- Enter in a field submits the form -->
    <FormRow label="Tile size">
      <div class="bar-slot sq-3" class:slot-off={!!existing} inert={!!existing}>
        <Dropdown items={presetItems} value={preset} placeholder="Custom" ariaLabel="Tile size preset" onchange={size => { width = size; height = size; }} />
      </div>
      <label class="joined-control bar-input sq-3" class:off={!!existing} inert={!!existing}><span>Width</span><input type="number" min="1" aria-label="Tile width in pixels" value={tileWidth} oninput={event => (width = event.currentTarget.valueAsNumber)} disabled={!!existing} /></label>
      <label class="joined-control bar-input sq-3" class:off={!!existing} inert={!!existing}><span>Height</span><input type="number" min="1" aria-label="Tile height in pixels" value={tileHeight} oninput={event => (height = event.currentTarget.valueAsNumber)} disabled={!!existing} /></label>
    </FormRow>
    <FormRow label={existing ? "Add from" : "Start with"}>
      {#each SOURCES as option (option.id)}
        <button class="theme-control sq-3" class:active={source === option.id} type="button" aria-pressed={source === option.id} aria-label={option.aria} disabled={option.id === "empty" && !!existing} onclick={() => choose(option.id)}>{option.label}</button>
      {/each}
    </FormRow>
    <FormRow label="Image">
      <button class="theme-control sq-3" type="button" disabled={source !== "image"} onclick={loadImage}>Open image</button>
      <span class="joined-control bar-readout fill" class:text-off={source !== "image"}>{image ? `${image.name}, ${image.width} x ${image.height}` : "no image chosen"}</span>
    </FormRow>
    <FormRow label="Result"><span class="joined-control bar-readout fill" class:problem={!!problem} role="status" aria-live="polite">{result}</span></FormRow>
  </form>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!canApply} onclick={apply}>{existing ? "Add tiles" : "Create"}</button>{/snippet}
</Modal>

<style>
  form { width: calc(12 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }  /* 12 squares: a 3-square label and 9 squares of controls */
  .fill { flex: 1; min-width: var(--zero); }  /* the row's last control takes what is left of the 12 squares: a whole number of squares by construction */
  .fill + :global(.bar-fill) { display: none; }
  .off > :global(*), .slot-off :global(.dd-trigger-label), .slot-off :global(.dd-caret) { opacity: var(--disabled-ink); }  /* dims text and icons, never the borders */
  .text-off { color: color-mix(in srgb, currentColor calc(var(--disabled-ink) * 100%), transparent); }
  .problem { color: var(--color-error); }
</style>
