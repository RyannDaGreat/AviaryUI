<!--
  ShortcutBar: one bar at the bottom of the window that names the shortcuts that work now ("Space Play  S Split  ⌘K
  Commands"), from the command registry (javascript/commands.js). It changes with the context: a command that is disabled
  or does not apply has no hint. It is a normal stacked bar, so it shares one line with the bar or pane above it.
  <ShortcutBar {commands} {context} />
-->
<script>
  import KeyCombo from './KeyCombo.svelte';
  import {scrollEdges} from '../javascript/scroll-edges.js';
  let {commands, context = {}} = $props();
  let hints = $derived(commands.hints(context));
</script>

<footer class="theme-toolbar shortcut-bar" aria-label="Shortcuts">
  <div class="shortcut-row scroll-edges" use:scrollEdges>
    {#each hints as hint (hint.id)}<span class="shortcut-hint" data-command={hint.id}><KeyCombo keys={hint.keys} aliases={hint.aliases} /><span>{hint.label}</span></span>{/each}
  </div>
</footer>

<style>
  .shortcut-row { flex: 1; min-width: var(--zero); display: flex; align-items: center; gap: var(--space-large); }  /* a narrow window scrolls the hints sideways */
  .shortcut-hint { display: inline-flex; align-items: center; flex: none; gap: var(--space-small); color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }  /* the cap reads as the key, the muted word as what it does */
  .shortcut-hint:first-child { margin-left: var(--text-inset); }  /* text keeps off the bar's edge, like bar text (scroll-edges clears the row's padding) */
  .shortcut-hint:nth-last-child(3) { margin-right: var(--text-inset); }  /* the last hint: scrollEdges appends its two shadows after it */
</style>
