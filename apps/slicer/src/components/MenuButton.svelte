<!--
  MenuButton: a bar button that opens a menu of commands (File, Demos, View). It is the kit's Dropdown with a fixed label and
  no remembered choice. The trigger spans `size` squares; the menu spans `menuSquares`, sharing the trigger's left edge.
  Usage: <MenuButton label="File" size={2} menuSquares={7} items={[{value: "open", label: "Open model", hint: "Ctrl+O"}]} onchoose={value => ...} />
-->
<script>
  import ChevronDown from "lucide-svelte/icons/chevron-down";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";

  let {label, items, onchoose, size = 2, menuSquares = size} = $props();
  const ICON_PX = 14;  // the same caret size as the kit Dropdown, so a menu button matches the other dropdowns
  let choice = $state();
</script>

<div class="bar-slot menu-button sq-{size}" style:--menu-squares={menuSquares}>
  <Dropdown {items} bind:value={choice} ariaLabel={label} onchange={value => { choice = undefined; onchoose(value); }}>
    {#snippet trigger()}<span class="dd-trigger-label">{label}</span><ChevronDown class="dd-caret" size={ICON_PX} aria-hidden="true" />{/snippet}
    {#snippet item(entry)}<span class="entry-label">{entry.label}</span>{#if entry.hint}<span class="entry-hint">{entry.hint}</span>{/if}{/snippet}
  </Dropdown>
</div>

<style>
  .menu-button :global(.dd-menu) { width: calc(var(--menu-squares) * var(--toolbar-step) + var(--line-width)); right: auto; }
  .menu-button :global(.dd-item) { display: flex; align-items: center; gap: var(--space-medium); }
  .entry-label { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .entry-hint { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
  :global(.dd-selected) .entry-hint { color: inherit; }
</style>
