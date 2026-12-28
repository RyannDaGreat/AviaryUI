<!--
  MenuButton: a labelled button that opens the kit's Dropdown and runs an action for the chosen row. The kit's Dropdown is
  a single-select; this keeps its label fixed and its rows unmarked (a menu of actions never shows the last choice).
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";

  let {label, items, onpick, ariaLabel = label, item = undefined} = $props();
  let chosen = $state();
</script>

<Dropdown {items} {ariaLabel} {item} bind:value={chosen} onchange={value => { chosen = undefined; onpick(value); }}>
  {#snippet trigger()}
    <span class="menu-label">{label}</span>
    <iconify-icon class="menu-caret" icon="mdi:chevron-down"></iconify-icon>
  {/snippet}
</Dropdown>

<style>
  .menu-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-transform: uppercase; font-size: var(--font-size-small); font-family: var(--font-label); }
  .menu-caret { margin-left: auto; flex: none; }
</style>
