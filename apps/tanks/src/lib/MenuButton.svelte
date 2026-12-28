<!--
  MenuButton: a bar button that opens a menu of actions (the kit's Dropdown with a fixed label). Picking a row runs onpick(value);
  the button never shows the pick, so it keeps its label and width.
  <MenuButton label="Match" items={[{value: "new", label: "New match"}]} onpick={(value) => ...} />
-->
<script>
  import {ChevronDown} from "lucide-svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";

  let {label, items, onpick, ariaLabel = label} = $props();
  let picked = $state(null);
  /** Command. Runs the pick and clears the selection so no row stays highlighted. */
  function choose(value) { picked = null; onpick(value); }
</script>

<Dropdown {items} bind:value={picked} {ariaLabel} onchange={choose}>
  {#snippet trigger()}<span class="dd-trigger-label">{label}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
</Dropdown>
