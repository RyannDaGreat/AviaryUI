<!--
  MenuDropdown: a bar menu of commands (File, Edit ...). Each row is a registered command: its label, a check when it is
  switched on, and its shortcut as key caps. A row that cannot run now is dimmed. Picking a row runs the command.
  entries: command ids, or {header: 'Text'} for a muted group label row.
-->
<script>
  import {ChevronDown} from 'lucide-svelte';
  import Dropdown from './aviary/svelte/Dropdown.svelte';
  import KeyCombo from './aviary/svelte/KeyCombo.svelte';
  import {commands} from './commands.js';
  import {stateLabel} from './aviary/javascript/commands.js';

  let {label, entries, menuSquares = 6} = $props();
  let value = $state(undefined);
  let open = $state(false);

  /** Query. The rows, re-read whenever a command's availability or state changes (the registry is reactive). */
  const items = $derived(entries.map((entry, i) => {
    if (entry.header) return {value: `header-${i}`, label: entry.header, disabled: true, header: true};
    const command = commands.get(entry);
    return {value: entry, label: command.label, disabled: !commands.available(entry), keys: command.keys, on: stateLabel(command.state?.()) === 'On' || command.state?.() === true};
  }));
</script>

<Dropdown {items} bind:value bind:open ariaLabel="{label} menu" {menuSquares} onchange={id => { value = undefined; commands.run(id); }}>
  {#snippet trigger()}<span class="menu-label">{label}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
  {#snippet item(row)}
    <span class="row" class:header={row.header}>
      <span class="check">{#if row.on}<iconify-icon icon="mdi:check"></iconify-icon>{/if}</span>
      <span class="name">{row.label}</span>
      {#if row.keys}<KeyCombo keys={row.keys} />{/if}
    </span>
  {/snippet}
</Dropdown>

<style>
  .menu-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row { display: flex; align-items: center; gap: var(--space-small); height: var(--full); }
  .check { flex: none; width: var(--icon-size); display: grid; place-items: center; color: var(--accent); }
  .name { flex: 1; overflow: hidden; text-overflow: ellipsis; }
  .row.header { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .row.header .check { visibility: hidden; }
</style>
