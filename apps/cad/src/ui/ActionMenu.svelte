<!--
  ActionMenu: a bar dropdown whose rows are commands, not a choice (File, Export, Demos, View). It shows its own
  label, never the picked row, and nothing stays selected. Items: {value, label, hint?, disabled?}; a hint is a
  shortcut or note shown at the row's right edge.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import ChevronDown from "lucide-svelte/icons/chevron-down";

  let {label, items, onselect, icon = undefined, menuSquares = undefined} = $props();  // menuSquares: the menu's width in whole squares when wider than its trigger
  let picked = $state(null);
</script>

<div class="action" style:--menu-squares={menuSquares}>
<Dropdown {items} bind:value={picked} ariaLabel={label} onchange={value => { picked = null; onselect(value); }}>
  {#snippet trigger()}
    {#if icon}<iconify-icon {icon}></iconify-icon>{/if}
    <span class="dd-trigger-label">{label}</span>
    <ChevronDown class="dd-caret" size={14} aria-hidden="true" />
  {/snippet}
  {#snippet item(entry)}
    <span class="row"><span class="label">{entry.label}</span>{#if entry.hint}<span class="hint">{entry.hint}</span>{/if}</span>
  {/snippet}
</Dropdown>
</div>

<style>
  .action { display: contents; }
  .action :global(.dd-menu) { width: calc(var(--menu-squares, 0) * var(--toolbar-step) + var(--line-width)); min-width: var(--full); }  /* wider than the trigger by whole squares, same left edge */
  .row { display: flex; align-items: center; gap: var(--space-medium); }
  .label { flex: 1; overflow: hidden; text-overflow: ellipsis; }
  .hint { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
</style>
