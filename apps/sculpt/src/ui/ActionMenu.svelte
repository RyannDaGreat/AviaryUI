<!--
  ActionMenu: a bar menu of commands (File, Demos). Looks like a dropdown, but picking a row runs `onpick(value)` and the
  button keeps its own label. Built on the kit Dropdown, so it closes one way and attaches to its button.
  <ActionMenu label="File" items={[{value: "save", label: "Save session"}]} onpick={value => ...} />
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";

  let {label, items, onpick, ariaLabel = label} = $props();
  let picked = $state(undefined);  // reset after each pick so no row stays highlighted as selected
  let open = $state(false);
</script>

<Dropdown {items} bind:value={picked} bind:open {ariaLabel} onchange={value => { picked = undefined; onpick(value); }}>
  {#snippet trigger()}
    <span class="menu-label">{label}</span>
    <iconify-icon class="menu-caret" icon="mdi:chevron-down"></iconify-icon>
  {/snippet}
</Dropdown>

<style>
  .menu-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .menu-caret { margin-left: auto; flex: none; }
</style>
