<!--
  ActionMenu: a bar dropdown whose rows are actions, not a choice. The trigger always shows its icon and label; no row stays selected after one is picked.
  Usage: <ActionMenu label="Saves" icon="mdi:content-save-outline" items={[{value, label, disabled?}]} onpick={value => ...} />  (put it in a .bar-slot of N squares)
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import ChevronDown from "lucide-svelte/icons/chevron-down";

  let {label, icon, items, onpick} = $props();
  let value = $state();

  /** Command. Runs the action, then clears the selection so the next open shows no chosen row. */
  function pick(choice) {
    onpick(choice);
    value = undefined;
  }
</script>

<Dropdown bind:value {items} ariaLabel={label} onchange={pick}>
  {#snippet trigger()}<iconify-icon {icon}></iconify-icon><span class="dd-trigger-label">{label}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
</Dropdown>
