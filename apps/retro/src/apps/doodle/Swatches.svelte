<!--
  The current-colours indicator: the foreground swatch over the background swatch, as the period colour box showed
  them. Clicking it swaps the two colours.
  Props: fg, bg ("#rrggbb"), onswap()
-->
<script>
  let {fg, bg, onswap} = $props();
</script>

<button type="button" class="swatches r-sunken" aria-label="Swap foreground and background colors" data-tip="Foreground and background (click to swap)" onclick={onswap}>
  <span class="back" style="background:{bg}"></span>
  <span class="fore" style="background:{fg}"></span>
</button>

<style>
  .swatches {
    --size: 30px; --swatch: 14px; --fore-at: 5px; --back-at: 12px; --bevel: inset -1px -1px var(--r-light), inset 1px 1px var(--r-shadow);
    position: relative; width: var(--size); height: var(--size); flex: none; border: 0; padding: 0;
    background: repeating-conic-gradient(var(--r-face) 0 25%, var(--r-light) 0 50%) 0 0 / 2px 2px;  /* the period dithered well */
  }
  .fore, .back { position: absolute; width: var(--swatch); height: var(--swatch); box-shadow: 0 0 0 1px var(--r-window), var(--bevel); }
  .fore { left: var(--fore-at); top: var(--fore-at); }
  .back { left: var(--back-at); top: var(--back-at); }
</style>
