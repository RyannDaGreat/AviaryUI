<!--
  Palette: the 16 colours as a 4x4 block of squares with shared one-pixel lines. Left click picks colour A, right click
  colour B; the swatches holding A and B show the letter. Tooltip: index and name.
-->
<script>
  import {PALETTE, paletteHex} from "../../machine/spec.js";
  import {colourLabel} from "./render.js";

  let {a, b, onpick} = $props();  // a, b: colour indices; onpick(index, which: "a"|"b")
  const HEX = paletteHex();
  const LIGHT_INK_BELOW = 0.5;  // relative luminance under which a swatch's letter is light

  /**
   * Pure function. Relative luminance (0-1) of an sRGB colour, by the Rec. 709 weights on linearised channels.
   *
   * @param {number[]} rgb - [r, g, b] 0-255
   * @returns {number}
   *
   * @example luminance([255, 255, 255]) // 1
   * @example luminance([0, 0, 0]) // 0
   */
  function luminance(rgb) {
    const [r, g, bl] = rgb.map(value => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  }
</script>

<div class="palette" role="group" aria-label="Palette">
  {#each PALETTE as colour, index}
    <button type="button" class={["swatch", {"light-ink": luminance(colour.rgb) < LIGHT_INK_BELOW}]} style:background={HEX[index]}
      title={colourLabel(index)} aria-pressed={index === a || index === b}
      onclick={() => onpick(index, "a")} oncontextmenu={event => { event.preventDefault(); onpick(index, "b"); }}>
      {#if index === a}<span class="mark">A</span>{/if}{#if index === b}<span class="mark">B</span>{/if}
    </button>
  {/each}
</div>

<style>
  :global(:root) { --swatch-dark-ink: #0b0d17; --swatch-light-ink: #f4f1e8; }  /* palette colours 0 and 7: the swatches are game colours, the same in every theme */
  /* Squares on a grid of steps: each swatch is one square, one line wider than its cell, so neighbours share one line. */
  .palette { display: grid; grid-template-columns: repeat(4, var(--toolbar-step)); grid-auto-rows: var(--toolbar-step); width: var(--side-width); height: calc(4 * var(--toolbar-step) + var(--line-width)); flex: none; }
  .swatch { position: relative; width: var(--toolbar-height); height: var(--toolbar-height); padding: var(--zero); border: var(--line-width) solid var(--line); border-radius: var(--zero);
    display: flex; align-items: center; justify-content: center; gap: var(--zero); color: var(--swatch-dark-ink); font-family: var(--font-label); font-size: var(--font-size-small); cursor: pointer; }
  .swatch.light-ink { color: var(--swatch-light-ink); }
  .swatch:hover, .swatch:focus { z-index: var(--sticky-layer); border-color: var(--strong-line); outline: none; }
  .mark { min-width: var(--zero); }
  .palette:has(.swatch:is(:hover, :focus)) { position: relative; z-index: var(--raised-bar-layer); }  /* over the pane's split line, so a hovered swatch on the edge shows all four sides */
</style>
