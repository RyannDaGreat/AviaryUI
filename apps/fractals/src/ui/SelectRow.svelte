<!--
  SelectRow: a label and a dropdown in one bar row. The menu floats above scrolling panes (fixed position).
  <SelectRow label="Formula" items={[{value: "a", label: "A"}]} bind:value={scene.a} onchange={...} />
  An `item` snippet draws custom rows (a colour strip, for example); `current` draws the closed trigger.
-->
<script>
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {commit} from "../history.svelte.js";

  let {label, items, value = $bindable(), onchange = () => {}, searchable = false, item, current} = $props();

  /** Command. A choice was made: store it, tell the owner, record one undo step. */
  function choose(next) {
    value = next;
    onchange(next);
    commit();
  }
</script>

<div class="theme-toolbar select-row">
  <span class="bar-label joined-control sq-4">{label}</span>
  <div class="bar-slot bar-fill">
    <SearchableDropdown {label} {items} {value} {searchable} searchPlaceholder="Find" onchange={choose} {item}>
      {#snippet trigger(chosen)}
        {#if current}{@render current(chosen)}{:else}<span class="dropdown-value">{items.find(entry => entry.value === value)?.label ?? ""}</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/if}
      {/snippet}
    </SearchableDropdown>
  </div>
</div>
