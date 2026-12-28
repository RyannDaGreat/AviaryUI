<!--
  FontGrid: a virtualised grid of FontCards. Only the rows in view (plus a few) exist. Every card has the same height (whole squares), so the row
  a scroll position shows is plain arithmetic. Cards share one-pixel lines (each card draws its right and bottom line in the 1px gap).
  Props: items (catalogue entries), layout ("grid" | "list"), presetText(entry) -> the specimen text.
-->
<script>
  import FontCard from "./FontCard.svelte";
  import {preview} from "../state.svelte.js";
  import {measureLength} from "../lib/units.js";

  let {items, layout = "grid", presetText} = $props();
  const MIN_CARD_SQUARES = 8;  // narrowest card, in squares: room for a name, three icon buttons and a designer
  const GRID_LINES = 2, LIST_LINES = 1;  // lines of specimen text a card has room for
  const OVERSCAN_ROWS = 2;     // rows built above and below the window, so scrolling never shows a gap
  const FOOT_SQUARES = 0.5;    // the foot line is half a square (matches --card-foot)

  let scroller = $state(), width = $state(0), height = $state(0), scrollTop = $state(0);
  let step = $state(0), line = $state(1);

  $effect(() => {  // re-measure the unit when the scroller resizes (zoom or unit token change)
    void [width, height];
    if (!scroller) return;
    step = measureLength(scroller, "var(--toolbar-step)");
    line = measureLength(scroller, "var(--line-width)");
  });

  const columns = $derived(layout === "list" || !step ? 1 : Math.max(1, Math.floor((width + line) / (MIN_CARD_SQUARES * step + line))));
  const lines = $derived(layout === "list" ? LIST_LINES : GRID_LINES);
  const specimenSquares = $derived(Math.max(2, Math.ceil(preview.size * preview.lineHeight * lines / (step || 1))));
  const rowStride = $derived((1 + specimenSquares + FOOT_SQUARES) * step + 2 * line);  // card height (head square, specimen squares, foot) plus its one-pixel line
  const rowCount = $derived(Math.ceil(items.length / columns));
  const firstRow = $derived(rowStride ? Math.max(0, Math.floor(scrollTop / rowStride) - OVERSCAN_ROWS) : 0);
  const lastRow = $derived(rowStride ? Math.min(rowCount, Math.ceil((scrollTop + height) / rowStride) + OVERSCAN_ROWS) : 0);
  const visible = $derived(items.slice(firstRow * columns, lastRow * columns));

  $effect(() => { void [items, columns]; if (scroller) scroller.scrollTop = Math.min(scroller.scrollTop, Math.max(0, rowCount * rowStride - height)); });
  /** Command. Jumps back to the top (a new search or filter). */
  export const toTop = () => { if (scroller) scroller.scrollTop = 0; };
</script>

<div class="scroller" bind:this={scroller} bind:clientWidth={width} bind:clientHeight={height} onscroll={() => { scrollTop = scroller.scrollTop; }} role="list" aria-label="Font families">
  <div class="space" style:height="{rowCount * rowStride}px">
    <div class="rows" style:grid-template-columns="repeat({columns}, minmax(0, 1fr))" style:transform="translateY({firstRow * rowStride}px)">
      {#each visible as entry (entry.id)}
        <div class="cell" role="listitem"><FontCard {entry} text={presetText(entry)} squares={specimenSquares} {lines} /></div>
      {/each}
    </div>
  </div>
  {#if !items.length}<p class="empty">No family matches these filters.</p>{/if}
</div>

<style>
  .scroller { position: relative; overflow: auto; height: var(--full); background: var(--background); }
  .space { position: relative; padding-top: var(--zero); }
  .rows { display: grid; gap: var(--line-width); padding-top: var(--zero); will-change: transform; }
  .cell { min-width: var(--zero); }
  .empty { position: absolute; inset: var(--zero); margin: var(--space-large); color: var(--muted); }
</style>
