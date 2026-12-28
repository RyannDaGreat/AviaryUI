<!--
  EffectGallery — a bar dropdown (the kit Dropdown) whose menu is a grid of square tiles, each an icon over a word:
  the animation effects of one kind, or the slide transitions. The tiles share one-pixel lines (each tile's line fills
  the one-pixel gaps) and the menu's frame is their outer edge. Picking a tile calls onpick and closes the menu.
  Props: items [{id, label, icon}], value (marks a tile), label and icon (the trigger), columns (tiles per row; each
  tile is two squares, so the menu is 2 x columns squares), disabled, alignRight, title.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";

  let {items, value = null, label, icon, columns = 4, onpick, disabled = false, alignRight = false, title = undefined} = $props();
  let open = $state(false);
  const TILE_SQUARES = 2;  // a tile is two squares wide and tall: room for an icon over a two-word name

  /** Command. Pick a tile and close the menu. @param {string} id */
  function pick(id) {
    open = false;
    onpick(id);
  }
</script>

<div class="effect-gallery" class:disabled inert={disabled} style:--tiles={columns}>
  <Dropdown items={[]} bind:open action menuSquares={columns * TILE_SQUARES} {alignRight} ariaLabel={label} {title}>
    {#snippet trigger()}
      <span class="face"><iconify-icon {icon}></iconify-icon><span class="dd-trigger-label">{label}</span></span>
    {/snippet}
    {#snippet header()}
      <div class="tiles" role="group" aria-label={label}>
        {#each items as item (item.id)}
          <button type="button" class="tile" class:on={item.id === value} aria-pressed={item.id === value} onclick={() => pick(item.id)}>
            <iconify-icon icon={item.icon}></iconify-icon><span>{item.label}</span>
          </button>
        {/each}
      </div>
    {/snippet}
  </Dropdown>
</div>

<style>
  .effect-gallery { display: flex; height: var(--full); width: var(--full); }
  .effect-gallery :global(.dd) { width: var(--full); height: var(--full); }
  .disabled { pointer-events: none; }
  .disabled .face { opacity: var(--disabled-ink); }
  .face { display: flex; align-items: center; gap: var(--space-small); min-width: var(--zero); }
  .face iconify-icon { flex: none; width: var(--icon-size); height: var(--icon-size); }
  .effect-gallery :global(.dd .dd-header) { padding: var(--zero); border-bottom: var(--zero); }  /* the tiles reach the menu's frame: it is their outer line */
  .tiles { display: grid; grid-template-columns: repeat(var(--tiles), 1fr); gap: var(--line-width); background: var(--raised); }
  .tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-small); aspect-ratio: 1;
    padding: var(--space-small); border: var(--zero); background: var(--raised); color: var(--text); font: inherit; font-size: var(--font-size-small); cursor: pointer; text-align: center; line-height: 1.2;
    box-shadow: 0 0 0 var(--line-width) var(--line); }  /* each tile's lines fill the one-pixel gaps round it, so a short last row leaves no grey holes */
  .tile iconify-icon { width: calc(var(--icon-size) * var(--button-icon-scale)); height: calc(var(--icon-size) * var(--button-icon-scale)); }
  .tile:hover { position: relative; z-index: var(--sticky-layer); background: var(--hover); outline: var(--line-width) solid var(--strong-line); }  /* the outline lies on the shared lines: all four edges */
  .tile.on { background: var(--selection); }
  .tile.on iconify-icon { color: var(--accent); }
</style>
