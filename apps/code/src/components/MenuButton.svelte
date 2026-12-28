<!--
  MenuButton — a bar menu (File, Edit...) built on the shared Dropdown. Its rows are commands from the registry: the
  title, the shortcut, a check for toggles, greyed out while the command is disabled.

  Props: label {string}; ids {string[]} command ids ("-" draws a group line before the next row); squares {number} the
  trigger's width in squares; menuSquares {number} the menu's width in squares.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {command, runCommand, hintOf} from "../lib/commands.svelte.js";

  let {label, ids, squares = 2, menuSquares = 9} = $props();
  let picked = $state(undefined);  // the Dropdown highlights its selected value; a menu has none, so it is reset after each pick

  const items = $derived.by(() => {
    const commands = ids.filter(id => id !== "-").map(id => command(id));
    const hasChecks = commands.some(item => item.checked);
    const rows = [];
    let divide = false;
    for (const id of ids) {
      if (id === "-") { divide = true; continue; }
      const item = command(id);
      rows.push({value: id, label: item.title, hint: hintOf(id), disabled: item.enabled ? !item.enabled() : false, divider: divide && rows.length > 0, checked: hasChecks ? Boolean(item.checked?.()) : undefined});
      divide = false;
    }
    return rows;
  });

  /** Command. Run the picked command after the menu has closed, then forget the pick. */
  function pick(id) {
    picked = undefined;
    queueMicrotask(() => runCommand(id));
  }
</script>

<div class="bar-slot menu sq-{squares}">
  <Dropdown {items} bind:value={picked} ariaLabel={label} {menuSquares} onchange={pick}>
    {#snippet trigger()}<span class="menu-label">{label}</span>{/snippet}
  </Dropdown>
</div>

<style>
  .menu :global(.dd-trigger) { justify-content: center; }
  .menu-label { text-transform: uppercase; font-size: var(--font-size-small); font-family: var(--font-label); }
</style>
