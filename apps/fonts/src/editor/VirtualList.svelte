<!--
  A vertical list that renders only the rows in view. Rows are one fixed height (a whole step), so a list of 2000 families
  or 5000 kerning pairs costs the same as one of 20. `row` is a snippet (item, index).
-->
<script>
  import {tick} from "svelte";

  let {items, rowHeight, row, key = (item, index) => index, label} = $props();
  const OVERSCAN_ROWS = 4;  // rows rendered beyond the edge, so a fast scroll never shows a gap
  let box = $state(), scrollTop = $state(0), height = $state(0);
  const first = $derived(Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN_ROWS));
  const last = $derived(Math.min(items.length, Math.ceil((scrollTop + height) / rowHeight) + OVERSCAN_ROWS));

  /** Command. Scrolls so row `index` is fully in view. */
  export async function reveal(index) {
    await tick();
    const top = index * rowHeight, bottom = top + rowHeight;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  }
</script>

<div class="vlist" bind:this={box} bind:clientHeight={height} onscroll={() => scrollTop = box.scrollTop} role="list" aria-label={label}>
  <div class="spacer" style:height="{items.length * rowHeight}px">
    <div class="window" style:top="{first * rowHeight}px">
      {#each items.slice(first, last) as item, offset (key(item, first + offset))}{@render row(item, first + offset)}{/each}
    </div>
  </div>
</div>

<style>
  .vlist { overflow-y: auto; flex: 1; min-height: var(--zero); position: relative; }
  .spacer { position: relative; }
  .window { position: absolute; left: var(--zero); right: var(--zero); }  /* placed with `top`, not a transform: a transform would make a stacking context and hide a hovered control's outline under the seam beside the list */
</style>
