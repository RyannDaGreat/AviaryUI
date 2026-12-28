<!--
  ShortcutBar: one bar at the bottom of the window that names the shortcuts that work now ("Space Play  S Split  ⌘K
  Commands"), from the command registry (javascript/commands.js). It changes with the context: a command that is disabled
  or does not apply has no hint. It is a normal stacked bar, so it shares one line with the bar or pane above it.
  <ShortcutBar {commands} {context} />
-->
<script>
  import KeyCombo from './KeyCombo.svelte';
  let {commands, context = {}} = $props();
  let hints = $derived(commands.hints(context));

  /**
   * Command (Svelte action). Publishes the bar's height as `--shortcut-bar-height` on the page, so a dialog can keep clear of a bar that grew to a second line of hints.
   * Removes the property when the bar goes.
   * @param {HTMLElement} node
   */
  function publishHeight(node) {
    const set = () => document.documentElement.style.setProperty('--shortcut-bar-height', `${node.offsetHeight}px`);
    const resized = new ResizeObserver(set);
    resized.observe(node);
    set();
    return {destroy() { resized.disconnect(); document.documentElement.style.removeProperty('--shortcut-bar-height'); }};
  }
</script>

<footer class="theme-toolbar shortcut-bar" aria-label="Shortcuts" use:publishHeight>
  <div class="shortcut-row">
    {#each hints as hint (hint.id)}<span class="shortcut-hint" data-command={hint.id}><KeyCombo keys={hint.keys} /><span>{hint.label}</span></span>{/each}
  </div>
</footer>

<style>
  :global(:root body) .shortcut-bar { height: auto; min-height: var(--toolbar-height); }  /* a narrow window gets a second line of hints: the bar grows by whole squares, no hint is cut */
  .shortcut-row { flex: 1; min-width: var(--zero); display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--space-large); padding-inline: var(--text-inset); }  /* text keeps off the bar's ends, like bar text */
  .shortcut-hint { display: inline-flex; align-items: center; flex: none; min-height: calc(var(--toolbar-height) - 2 * var(--line-width)); gap: var(--space-small); color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }  /* the cap reads as the key, the muted word as what it does */
</style>
