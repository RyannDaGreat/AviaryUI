<!-- ChoiceField: one inspector row with a label and a dropdown of choices ({value, label}). -->
<script>
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  let {label, value, items, onchange, title = undefined} = $props();
</script>

<div class="theme-toolbar framed field-row">
  <span class="bar-label joined-control sq-4" {title}>{label}</span>
  <div class="bar-slot bar-fill"><Dropdown {items} {value} ariaLabel={label} {onchange} /></div>
</div>
