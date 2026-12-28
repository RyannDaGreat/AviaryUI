<!-- Menu: a bar dropdown that runs commands from the command registry. The row shows the command, its shortcut or a check mark. -->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {commands, context, keysText} from "../editor/registry.svelte.js";

  let {label, ids, maxRows = 16} = $props();
  let sink = $state(null);  // the Dropdown marks its chosen row; a command menu has no chosen row, so it is cleared at once
  const items = $derived(ids.map(id => ({value: id, label: commands.get(id).label, disabled: !commands.available(id, context)})));
</script>

<Dropdown {items} bind:value={sink} placeholder={label} ariaLabel={label} wide {maxRows} onchange={id => { sink = null; commands.run(id, context); }}>
  {#snippet item(it)}
    <span class="row"><span class="check">{commands.get(it.value).state?.(context) === true ? "✓" : ""}</span><span class="name">{it.label}</span><kbd>{keysText(commands.get(it.value).keys)}</kbd></span>
  {/snippet}
</Dropdown>

<style>
  .row { display: flex; align-items: center; gap: var(--space-medium); }
  .check { width: var(--space-medium); color: var(--accent); }
  .name { flex: 1; }
  kbd { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); padding-left: var(--space-large); }
</style>
