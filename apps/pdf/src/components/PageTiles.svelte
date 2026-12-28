<!--
  PageTiles: the pages as thumbnails in a wrapping grid, for the margin (small tiles beside the reader) and for Organize
  (large tiles that take over the desk). Click selects (Ctrl adds, Shift extends); dragging moves the selected pages.
  Thumbnails come from the shared cache (lib/thumbs.svelte.js), so both views and the start screen reuse them.
-->
<script>
  import {thumbOf} from "../lib/thumbs.svelte.js";
  import {dragOrder} from "../lib/dragOrder.js";
  import {movePages, rotatePages, removePages, clickSelection, positionsOf} from "../lib/pageOps.js";
  import {displayedSize} from "../lib/layout.js";
  import {CSS_UNITS} from "../lib/pdfjs.js";

  let {doc, large = false, onopen = () => {}} = $props();
  let box = $state();

  const pages = $derived(doc.state.pages);
  const selected = $derived(new Set(doc.selection.pages));
  const aspect = page => {
    const size = doc.sources.get(page.src).sizes[page.index];
    const shown = displayedSize(size, (size.rotate + page.rotate) % 360, CSS_UNITS);
    return `${shown.w} / ${shown.h}`;
  };

  /** Command. A click on a tile: select it, and in the margin go to it. @param {MouseEvent} event @param {object} page @param {number} index */
  function click(event, page, index) {
    if (box.dataset.justDragged) return;
    const next = clickSelection(doc.selection.pages, doc.selection.anchor, pages.map(p => p.key), page.key, {ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey});
    doc.selection.pages = next;
    if (!event.shiftKey) doc.selection.anchor = page.key;
    if (!large) onopen(index);
  }

  /** Command. Move the dragged pages: the whole selection when the dragged page is in it. */
  function dropped(keys, before) {
    doc.setPages(movePages(pages, keys, before));
    doc.selection.pages = keys;
  }

  /** Command. Arrow keys move the focus between tiles; Enter opens the page. @param {KeyboardEvent} event @param {number} index */
  function key(event, index) {
    const columns = Math.max(1, Math.round(box.clientWidth / event.currentTarget.parentElement.offsetWidth));
    const step = {ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns}[event.key];
    if (step === undefined) return;
    event.preventDefault();
    box.children[Math.min(Math.max(index + step, 0), pages.length - 1)]?.querySelector("button.face").focus();
  }
</script>

<div class="tiles" class:large bind:this={box} data-scroll
  use:dragOrder={{keysFor: key => selected.has(key) ? doc.selection.pages : [key], onmove: dropped}} role="listbox" aria-label="Pages" aria-multiselectable="true">
  {#each pages as page, i (page.key)}
    {@const url = thumbOf(doc, page)}
    <div class="tile" data-key={page.key} class:selected={selected.has(page.key)} class:current={i === doc.view.page} role="option" aria-selected={selected.has(page.key)}>
      <button class="face" type="button" tabindex="0" aria-label={`Page ${i + 1}`} onclick={event => click(event, page, i)} ondblclick={() => onopen(i, true)} onkeydown={event => key(event, i)}>
        <span class="sheet" style:aspect-ratio={aspect(page)}>{#if url}<img src={url} alt="" draggable="false" />{/if}</span>
        <span class="num">{i + 1}</span>
        {#if page.annots.length}<span class="count" title="Annotations"><iconify-icon icon="mdi:message-text-outline"></iconify-icon>{page.annots.length}</span>{/if}
      </button>
      {#if large}
        <span class="tools">
          <button class="icon-button theme-control" type="button" aria-label="Rotate" onclick={() => doc.setPages(rotatePages(pages, [page.key], 90))}><iconify-icon icon="mdi:rotate-right"></iconify-icon></button>
          <button class="icon-button theme-control" type="button" aria-label="Delete" disabled={pages.length === 1} onclick={() => doc.setPages(removePages(pages, [page.key]))}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
        </span>
      {/if}
    </div>
  {/each}
</div>

<style>
  .tiles { --tile: var(--sidebar-thumb); display: grid; grid-template-columns: repeat(auto-fill, var(--tile)); justify-content: center; gap: var(--tile-gap); padding: var(--tile-gap); align-content: start; }
  .tiles.large { --tile: var(--organize-thumb); }
  .tile { position: relative; background: var(--panel); border: var(--line-width) solid var(--line); }
  .tile:hover { border-color: var(--strong-line); }
  .tile.selected { background: var(--selection); border-color: var(--accent); }
  .tile.current:not(.selected) { border-color: var(--accent); }
  .tile:global(.lifted) { opacity: var(--lifted-opacity); }
  .face { all: unset; display: flex; flex-direction: column; align-items: center; gap: var(--space-small); width: var(--full); padding: var(--space-small); box-sizing: border-box; cursor: pointer; }
  .face:focus { outline: var(--line-width) solid var(--accent); outline-offset: calc(-1 * var(--line-width)); }
  .sheet { display: flex; width: var(--full); background: var(--paper); box-shadow: var(--page-shadow); overflow: hidden; }  /* white: a sheet of paper in every theme */
  .sheet img { width: var(--full); height: var(--full); object-fit: contain; display: block; }
  .num { font-size: var(--font-size-small); color: var(--muted); }
  .tile.selected .num, .tile.current .num { color: var(--accent); }
  .count { position: absolute; top: var(--space-small); left: var(--space-small); display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--space-small); background: var(--panel); border: var(--line-width) solid var(--line); color: var(--muted); font-size: var(--font-size-small); }
  .count iconify-icon { transform: none; width: 1em; height: 1em; }
  .tools { position: absolute; top: var(--zero); right: var(--zero); display: none; }
  .tile:hover .tools, .tile:focus-within .tools { display: flex; }
  .tools button { margin-left: calc(-1 * var(--line-width)); }
</style>
