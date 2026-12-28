<!--
  Pick: one value chosen from a list, as a bar dropdown (a kit SearchableDropdown in a bar slot).
  The closed button shows the current value (code font on request) or a muted placeholder when the value is empty.
  A value that is not in the list (a pattern typed by hand, a part that was deleted) still shows as it is.
  Props: label (accessible name), items [{value, label}], value, placeholder, code, search (false: a plain list), decorate(query, found),
  onchange(value), icon (a literal "mdi:..." string shown before the value), title, squares (its width: whole squares, never shrunk) or fill (takes the free space of the bar).
-->
<script>
  import {ChevronDown} from "lucide-svelte";
  import SearchableDropdown from "../../aviary/svelte/SearchableDropdown.svelte";

  let {label, items, value, placeholder = "", code = false, search = true, decorate, emptyMessage, icon, title, squares, fill = false, onchange} = $props();
  const shown = $derived(value ? (items.find(item => item.value === value)?.label ?? value) : placeholder);
</script>

<div class="bar-slot pick" class:fill style:--n={squares} {title}>
  <SearchableDropdown {label} {items} {value} {search} {decorate} {emptyMessage} {onchange}>
    {#snippet trigger()}
      {#if icon}<iconify-icon {icon}></iconify-icon>{/if}
      <span class="dropdown-value" class:code class:empty={!value}>{shown}</span>
      <ChevronDown size={14} aria-hidden="true" />
    {/snippet}
  </SearchableDropdown>
</div>

<style>
  .pick { flex: none; width: calc(var(--n) * var(--toolbar-step) + var(--line-width)); }  /* whole squares at every bar width */
  .pick.fill { flex: 1 1 var(--zero); width: auto; min-width: var(--zero); }
  .code { font-family: var(--font-code); font-size: var(--font-size-small); text-transform: none; font-variant-ligatures: none; }  /* ids are case sensitive: show them as they are, not in the button's capitals */
  .empty { color: var(--muted); }
</style>
