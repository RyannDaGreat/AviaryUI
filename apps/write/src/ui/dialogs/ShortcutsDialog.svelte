<!-- ShortcutsDialog — every command that has a key, grouped, read from the command registry. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../../aviary/svelte/Modal.svelte";
  import KeyCombo from "../../aviary/svelte/KeyCombo.svelte";
  import {commands} from "../../lib/commands.js";
  import {closeDialog} from "./dialog.js";

  let {context} = $props();
  let modal;
  const groups = $derived.by(() => {
    const byGroup = new Map();
    for (const command of commands.palette(context).filter(entry => entry.keys)) byGroup.set(command.group, [...(byGroup.get(command.group) ?? []), command]);
    return [...byGroup];
  });

  onMount(() => modal.open());
</script>

<Modal bind:this={modal} title="Keyboard shortcuts" class="wide" onclose={closeDialog}>
  <div class="columns">
    {#each groups as [group, entries]}
      <section>
        <h2>{group}</h2>
        {#each entries as command}
          <div class="row"><span>{command.label}</span><KeyCombo keys={command.keys} aliases={command.aliases ?? []} /></div>
        {/each}
      </section>
    {/each}
  </div>
</Modal>

<style>
  .columns { columns: 2 calc(12 * var(--toolbar-step)); column-gap: var(--space-large); max-height: 60vh; overflow-y: auto; }
  section { break-inside: avoid-column; margin-bottom: var(--space-large); }
  h2 { margin: var(--zero); height: var(--row-height); display: flex; align-items: center; color: var(--muted); font-size: var(--font-size-small); font-weight: normal; text-transform: uppercase; letter-spacing: var(--letter-spacing); border-bottom: var(--line-width) solid var(--line); }
  .row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-medium); height: var(--menu-row-height); }
</style>
