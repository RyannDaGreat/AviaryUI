<!--
  MenuButton: a bar button that opens a menu of commands, built on the kit's Dropdown. The menu opens attached to the button,
  its left edge on the button's. Rows show the command's shortcut as key caps.
  <MenuButton label="File" squares={3} items={[{value: 'file.save', label: 'Save', keys: ['Mod', 'S'], disabled: false}]} onpick={id => ...} />
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";

  let {label, squares = 3, items, onpick, wide = false, icon = null} = $props();
  let picked = $state(undefined);
</script>

<div class="bar-slot menu-button sq-{squares}" class:wide>
  <Dropdown {items} bind:value={picked} ariaLabel={label} onchange={value => { picked = undefined; onpick(value); }}>
    {#snippet trigger()}
      <span class="dd-trigger-label menu-title">{#if icon}<iconify-icon icon={icon}></iconify-icon>{/if}{label}</span>
    {/snippet}
    {#snippet item(it)}
      <span class="menu-row"><span class="grow">{it.label}</span>{#if it.keys}<KeyCombo keys={it.keys} />{/if}</span>
    {/snippet}
  </Dropdown>
</div>
