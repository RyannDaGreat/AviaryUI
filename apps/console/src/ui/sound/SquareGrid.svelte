<!--
  SquareGrid: a block of one-square buttons with shared one-pixel lines (like the sprite editor's palette and flags), for
  picking one of a few things: a wave, an effect, an instrument, an SFX slot, a generator. `cell` draws a square's content.
  The selected square has the selection fill; `marked` squares (e.g. non-empty slots) draw their content in full ink.
-->
<script>
  let {items, columns = 4, selected = -1, label, onpick, cell, title = item => item.title} = $props();
  // items: any[]; selected: index or -1 (a grid of actions has none); onpick(index, event); cell: snippet(item, index)
  const rows = $derived(Math.ceil(items.length / columns));
</script>

<div class="square-grid" role="group" aria-label={label} style:--columns={columns} style:--rows={rows}>
  {#each items as item, index}
    <button type="button" class={["square", {selected: index === selected}]} aria-pressed={selected >= 0 ? index === selected : undefined} title={title(item, index)}
      onclick={event => onpick(index, event)}>{@render cell(item, index)}</button>
  {/each}
</div>

<style>
  /* Squares on a grid of steps: each square is one line wider than its cell, so neighbours share one line. */
  .square-grid { display: grid; flex: none; grid-template-columns: repeat(var(--columns), var(--toolbar-step)); grid-auto-rows: var(--toolbar-step);
    width: calc(var(--columns) * var(--toolbar-step) + var(--line-width)); height: calc(var(--rows) * var(--toolbar-step) + var(--line-width)); }
  .square { position: relative; width: var(--toolbar-height); height: var(--toolbar-height); padding: var(--zero); border: var(--line-width) solid var(--line); border-radius: var(--zero);
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--square-gap); background: var(--panel); color: var(--muted);
    font-family: var(--font-code); font-size: var(--font-size-small); line-height: 1; cursor: pointer; }
  .square:hover, .square:focus { z-index: var(--sticky-layer); border-color: var(--strong-line); background: var(--hover); outline: none; }
  .square.selected { background: var(--selection); color: var(--text); }
  .square-grid:has(.square:is(:hover, :focus)) { position: relative; z-index: var(--raised-bar-layer); }  /* over a pane's split line, so a hovered square on the edge shows all four sides */
  :global(:root) { --square-gap: calc(var(--toolbar-height) / 16); }  /* between a square's picture and its short name */
</style>
