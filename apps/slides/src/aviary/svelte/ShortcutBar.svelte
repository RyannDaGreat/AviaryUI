<!--
  ShortcutBar: one bar at the bottom of the window that names the shortcuts that work now ("Space Play  S Split  ⌘K
  Commands"), from the command registry (javascript/commands.js). It changes with the context: a command that is disabled
  or does not apply has no hint. It is a normal stacked bar, so it shares one line with the bar or pane above it.
  <ShortcutBar {commands} {context} />
-->
<script>
  import KeyCombo from './KeyCombo.svelte';
  import {scrollEdges} from '../javascript/scroll-edges.js';
  let {commands, context = {}, first = []} = $props();  // (Penguin Motion) first: ids of hints that go before the others ("Commands"), so a narrow window that scrolls the row still shows them
  let hints = $derived(commands.hints(context).sort((a, b) => first.includes(b.id) - first.includes(a.id)));
</script>

<footer class="theme-toolbar shortcut-bar" aria-label="Shortcuts">
  <div class="shortcut-row scroll-edges" use:scrollEdges>
    <span class="shortcut-edge"></span>
    {#each hints as hint (hint.id)}<span class="shortcut-hint" data-command={hint.id}><KeyCombo keys={hint.keys} /><span>{hint.label}</span></span>{/each}
    <span class="shortcut-edge"></span>  <!-- also keeps new hints before the scroll shadows that scrollEdges appends -->
  </div>
</footer>

<style>
  .shortcut-row { flex: 1; min-width: var(--zero); display: flex; align-items: center; }  /* a narrow window scrolls the hints sideways */
  .shortcut-edge { flex: none; width: var(--text-inset); align-self: stretch; }  /* text keeps off the bar's ends, like bar text (scroll-edges clears the row's padding) */
  .shortcut-hint { display: inline-flex; align-items: center; flex: none; gap: var(--space-small); color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }  /* the cap reads as the key, the muted word as what it does */
  .shortcut-hint + .shortcut-hint { margin-left: var(--space-large); }  /* separates one hint from the next more than a cap from its word */
</style>
