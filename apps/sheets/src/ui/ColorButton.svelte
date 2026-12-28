<!--
  ColorButton: a one-square bar button that opens a palette (theme colours in tints, standard colours, none, or a hex code)
  and hands the chosen colour to onpick. The current colour shows as a stripe under the icon.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {SWATCH_COLUMNS, STANDARD_COLORS} from "../lib/styles.js";

  /** label: accessible name. icon: the glyph. color: the colour shown under it ("" for none). onpick(color|null): null clears. noneLabel: the word for no colour. */
  let {label, icon, color = "", onpick, noneLabel = "No colour"} = $props();
  let open = $state(false);
  let hex = $state("");
  const rows = Array.from({length: SWATCH_COLUMNS[0].length}, (_, i) => SWATCH_COLUMNS.map(column => column[i]));  // tints run down each column

  /** Command. Choose a colour and close. */
  function pick(value) { onpick(value); open = false; }

  /** Command. Take a typed hex code ("#1f6feb" or "1f6feb"); anything else is left in the field. */
  function submit(event) {
    event.preventDefault();
    const text = hex.trim().replace(/^#/, "");
    if (/^[0-9a-f]{6}$/i.test(text)) { pick("#" + text.toLowerCase()); hex = ""; }
  }
</script>

<div class="color-button bar-slot sq-1">
  <Dropdown items={[]} bind:open ariaLabel={label}>
    {#snippet trigger()}<iconify-icon {icon}></iconify-icon><span class="stripe" style:background={color || "transparent"}></span>{/snippet}
    {#snippet footer()}
      <div class="palette">
        <div class="swatches">
          {#each rows as row, i (i)}{#each row as value (value)}<button class="swatch" type="button" style:background={value} aria-label={value} onclick={() => pick(value)}></button>{/each}{/each}
        </div>
        <div class="standard">
          {#each STANDARD_COLORS as value (value)}<button class="swatch" type="button" style:background={value} aria-label={value} onclick={() => pick(value)}></button>{/each}
        </div>
        <div class="theme-toolbar actions">
          <button class="theme-control sq-3" type="button" onclick={() => pick(null)}>{noneLabel}</button>
          <label class="joined-control bar-input sq-2"><input bind:value={hex} placeholder="#hex" aria-label="Hex colour" spellcheck="false" autocomplete="off" onkeydown={event => event.key === "Enter" && submit(event)} /></label>
        </div>
      </div>
    {/snippet}
  </Dropdown>
</div>

<style>
  .color-button :global(.dd-trigger) { position: relative; justify-content: center; }
  .color-button :global(.dd-menu) { width: calc(5 * var(--toolbar-step) + var(--line-width)); right: auto; z-index: var(--overlay-z-index); }
  .color-button :global(.dd-footer) { padding: var(--zero); }  /* the swatches and the bar below run edge to edge, whole squares wide */
  .stripe { position: absolute; left: var(--space-small); right: var(--space-small); bottom: var(--space-small); height: var(--space-small); }  /* the current colour; the icon above it */
  .palette { display: flex; flex-direction: column; }
  .swatches, .standard { display: grid; grid-template-columns: repeat(10, 1fr); }
  .swatch { aspect-ratio: 1; padding: var(--zero); border: var(--line-width) solid var(--line); margin: calc(-1 * var(--line-width)) var(--zero) var(--zero) calc(-1 * var(--line-width)); cursor: pointer; position: relative; }  /* neighbours share their edge */
  .swatch:hover { z-index: var(--sticky-layer); border-color: var(--text); }
  .actions { margin-top: calc(-1 * var(--line-width)); }  /* shares its top line with the swatches' last row */
  .actions input { font-family: var(--font-code); font-size: var(--font-size-small); text-align: left; }
</style>
