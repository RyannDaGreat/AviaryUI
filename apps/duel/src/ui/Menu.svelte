<!--
  Menu: a bar menu of commands. The shared Dropdown with its label as the placeholder; choosing a row runs `onpick(value)`, and the
  trigger goes back to the label.
  Usage: <Menu label="Files" items={[{value: 'save', label: 'Save match'}]} onpick={value => ...} />
-->
<script>
  import Dropdown from '../aviary/svelte/Dropdown.svelte';

  let {label, items, onpick, ariaLabel = label} = $props();
  let value = $state(undefined);
</script>

<Dropdown {items} bind:value placeholder={label} {ariaLabel} onchange={(v) => { value = undefined; onpick(v); }} />
