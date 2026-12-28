<!--
  ColorSwatch: a coloured cell that opens the palette (searchable by colour name). It fills its parent, so the parent sets
  the size in squares. Props: value (hex), label (accessible name), onchange(hex).
-->
<script>
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {PALETTE} from "../model/project.js";

  /** Names of the PALETTE colours in order, for the search and the menu. */
  const COLOR_NAMES = ["Red", "Orange", "Yellow", "Green", "Teal", "Blue", "Indigo", "Violet", "Pink", "Grey"];
  const ITEMS = PALETTE.map((hex, index) => ({value: hex, label: COLOR_NAMES[index]}));

  let {value, label, onchange, widen = 4} = $props();
</script>

<div class="swatch">
  <SearchableDropdown {label} items={ITEMS} {value} {onchange} {widen} searchPlaceholder="Find colour">
    {#snippet trigger()}<span class="chip" style:--chip={value}></span>{/snippet}
    {#snippet item(option)}<span class="row"><span class="chip small" style:--chip={option.value}></span>{option.label}</span>{/snippet}
  </SearchableDropdown>
</div>

<style>
  .swatch { width: var(--full); height: var(--full); }
  .swatch :global(.searchable-dropdown), .swatch :global(.dd) { height: var(--full); }
  .swatch :global(.dd-trigger) { height: var(--full); min-height: var(--zero); padding: var(--space-small); }
  .chip { flex: 1; align-self: stretch; background: var(--chip); }
  .row { display: flex; align-items: center; gap: var(--space-small); }
  .chip.small { flex: none; align-self: auto; width: var(--space-medium); height: var(--space-medium); }
</style>
