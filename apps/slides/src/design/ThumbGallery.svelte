<!--
  ThumbGallery — a bar dropdown (the kit Dropdown) whose menu is a grid of slide thumbnails with a name under each:
  the theme gallery and the colour variants. The tiles share one-pixel lines and the menu's frame is their outer edge.
  Picking a tile calls onpick(id) and closes the menu. Decks are built only while the menu is open.
  Props: items () => [{id, label, deck}], value (marks a tile), columns, menuSquares, ariaLabel, title, onpick,
  face (snippet: the closed trigger's content), alignRight.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import SlideThumb from "./SlideThumb.svelte";

  let {items, value = null, columns = 3, menuSquares = 12, ariaLabel, title = undefined, onpick, face, alignRight = false} = $props();
  let open = $state(false);

  /** Command. Pick a tile and close the menu. @param {string} id */
  function pick(id) {
    open = false;
    onpick(id);
  }
</script>

<div class="thumb-gallery" style:--columns={columns}>
  <Dropdown items={[]} bind:open action {menuSquares} {alignRight} {ariaLabel} {title}>
    {#snippet trigger()}{@render face()}{/snippet}
    {#snippet header()}
      {#if open}
        <div class="tiles" role="group" aria-label={ariaLabel}>
          {#each items() as item (item.id)}
            <button type="button" class="tile" class:on={item.id === value} aria-pressed={item.id === value} aria-label={item.label} onclick={() => pick(item.id)}>
              <SlideThumb deck={item.deck} />
              <span class="name">{item.label}</span>
            </button>
          {/each}
        </div>
      {/if}
    {/snippet}
  </Dropdown>
</div>

<style>
  .thumb-gallery { display: flex; width: var(--full); height: var(--full); }
  .thumb-gallery :global(.dd) { width: var(--full); height: var(--full); }
  .thumb-gallery :global(.dd .dd-header) { padding: var(--zero); border-bottom: var(--zero); }  /* the tiles reach the menu's frame: it is their outer line */
  .tiles { display: grid; grid-template-columns: repeat(var(--columns), 1fr); gap: var(--line-width); background: var(--raised); max-height: var(--gallery-height); overflow-y: auto; }
  .tile { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-small); min-width: var(--zero); border: var(--zero); background: var(--raised); color: var(--text);
    font: inherit; font-size: var(--font-size-small); cursor: pointer; text-align: left; box-shadow: 0 0 0 var(--line-width) var(--line); }  /* each tile's lines fill the one-pixel gaps round it */
  .tile :global(.slide-thumb) { box-shadow: 0 0 0 var(--line-width) var(--line); }
  .tile:hover { position: relative; z-index: var(--sticky-layer); background: var(--hover); outline: var(--line-width) solid var(--strong-line); }  /* the outline lies on the shared lines: all four edges */
  .tile.on { background: var(--selection); }
  .tile.on .name { color: var(--accent); }
  .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
