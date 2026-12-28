<!--
  MenuButton: a bar dropdown that runs an action instead of holding a value (Game, Demos). The trigger shows `label`; choosing a row calls `onpick(value)`.
  Put it in a `.bar-slot sq-N` of a bar.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {ChevronDown} from "lucide-svelte";

  let {label, items, onpick} = $props();
  let value = $state(undefined);  // never set: the menu has no selected row
</script>

<Dropdown {items} bind:value ariaLabel={label} onchange={v => { value = undefined; onpick(v); }}>
  {#snippet trigger()}
    <span class="dd-trigger-label">{label}</span>
    <ChevronDown class="dd-caret" size={14} aria-hidden="true" />
  {/snippet}
</Dropdown>
