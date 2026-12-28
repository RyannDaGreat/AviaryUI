<!--
  ShortcutsDialog — every keyboard shortcut of every command, grouped (read from the command registry, src/commands/).
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {commands, shortcutOf} from "../commands/registry.svelte.js";
  import {bindings} from "../aviary/javascript/commands.js";
  import {dialogs} from "./dialogs.svelte.js";

  let modal = $state();

  /**
   * Query. The shortcut rows of each group: commands that share a label (the ten slide-number digits, a font-size key and its
   * alias command) make one row listing all their keys.
   *
   * @returns {[string, {label: string, keys: string[]}[]][]} e.g. [["Edit", [{label: "Undo", keys: ["Ctrl+Z"]}, …]], …]
   */
  function shortcutGroups() {
    const keyed = commands.all().filter(command => !command.native && bindings(command).length);
    return Object.entries(Object.groupBy(keyed, command => command.group)).map(([group, items]) => [group,
      Object.entries(Object.groupBy(items, command => command.label)).map(([label, same]) => ({label, keys: same.flatMap(command => bindings(command).map(shortcutOf))}))]);
  }
  const groups = $derived(shortcutGroups());
  $effect(() => { if (dialogs.shortcuts) tick().then(() => modal.open()); });
</script>

<Modal bind:this={modal} title="Keyboard shortcuts" class="wide" cancel="Close" onclose={() => dialogs.shortcuts = false}>
  <div class="list"><div class="columns">
    {#each groups as [group, items]}
      <section>
        <h3>{group}</h3>
        {#each items as item}
          <div class="row"><span>{item.label}</span><span class="keys">{item.keys.join(" / ")}</span></div>
        {/each}
      </section>
    {/each}
  </div></div>
</Modal>

<style>
  .list { max-height: var(--dialog-tall); overflow-y: auto; }  /* (agent-audit) the list scrolls, not the dialog: a dialog taller than the window scrolled its top and footer away */
  .columns { columns: 3 calc(8 * var(--toolbar-height)); column-gap: var(--space-large); }
  section { break-inside: avoid; margin-bottom: var(--space-large); }
  h3 { margin: var(--zero) var(--zero) var(--space-small); font-size: var(--font-size-small); font-weight: normal; letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--text); }  /* (agent-audit) a section heading: the same treatment as a pane section heading (.pane-title .bar-label) */
  .row { display: flex; justify-content: space-between; gap: var(--space-medium); height: var(--row-height); align-items: center; border-bottom: var(--line-width) solid var(--line); }
  .keys { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); white-space: nowrap; }
</style>
