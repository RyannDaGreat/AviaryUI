<!--
  A menu of commands in a bar: the shared Dropdown with a label for its trigger, each row showing the command's name
  and shortcut. Picking a row runs the command; the menu never keeps a "selected" row, since commands are not values.
  Props: label (trigger text), ids (command ids, see lib/commands.js).
-->
<script>
  import {ChevronDown} from "lucide-svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {command, isEnabled, run, shortcut} from "../lib/commands.js";
  import {showKeys} from "../lib/keys.js";

  let {label, ids, open = $bindable(false)} = $props();
  let chosen = $state(undefined);
  const items = $derived(ids.map(id => ({value: id, label: command(id).label, disabled: !isEnabled(id)})));
</script>

<Dropdown {items} bind:value={chosen} bind:open ariaLabel={label} menuWidth="var(--menu-width)" onchange={id => { chosen = undefined; run(id); }}>
  {#snippet trigger()}<span class="dd-trigger-label">{label}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
  {#snippet item(it)}<span class="row"><span class="name">{it.label}</span><kbd>{showKeys(shortcut(it.value))}</kbd></span>{/snippet}
</Dropdown>

<style>
  .row { display: flex; justify-content: space-between; gap: var(--space-medium); }
  .name { overflow: hidden; text-overflow: ellipsis; }
</style>
