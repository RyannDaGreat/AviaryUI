<!--
  MenuButton: a bar dropdown that runs a command when a row is chosen (no selected value). It floats above everything
  and keeps the kit's rules: attached to its trigger, flips instead of sliding, closes on Escape or an outside press.
  Items: {value, label, icon?, keys?, disabled?, note?}. `wide` is the menu width in whole squares.
  `afterselect` runs once the menu has closed and given the focus back to its trigger: a command menu should hand the focus to
  the work area, or the next Space would reopen the menu instead of reaching the app's shortcuts.
  <MenuButton label="Files" items={[...]} onselect={value => ...} afterselect={() => view.focus()} wide={7} />
-->
<script>
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";

  let {label, items, onselect, afterselect = () => {}, wide = 7, icon = ""} = $props();

  /** Command. Runs the chosen command, then (after the menu has put the focus back on its trigger) lets the owner move it. */
  function choose(value) {
    onselect(value);
    queueMicrotask(afterselect);
  }
</script>

<SearchableDropdown {label} {items} value="" searchable={false} {wide} onchange={choose}>
  {#snippet trigger()}
    {#if icon}<iconify-icon icon={icon}></iconify-icon>{/if}<span class="dropdown-value">{label}</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>
  {/snippet}
  {#snippet item(option)}
    <span class="menu-item"><span class="menu-label">{option.label}</span>{#if option.note}<span class="menu-note">{option.note}</span>{/if}{#if option.keys}<KeyCombo keys={option.keys} />{/if}</span>
  {/snippet}
</SearchableDropdown>
