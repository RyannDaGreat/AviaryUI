<!--
  ShortcutBar: one bar at the bottom of the window that names the shortcuts that work now ("Space Play  S Split  ⌘K
  Commands"), from the command registry (javascript/commands.js). It changes with the context: a command that is disabled
  or does not apply has no hint. It is a normal stacked bar, so it shares one line with the bar or pane above it.
  <ShortcutBar {commands} {context} />
-->
<script>
  import KeyCombo from './KeyCombo.svelte';
  let {commands, context = {}} = $props();
  /** The command whose hint stays at the right end of the one row: it opens the list of every key. */
  const MORE_ID = "help";
  let all = $derived(commands.hints(context));
  let hints = $derived(all.filter(h => h.id !== MORE_ID)), more = $derived(all.find(h => h.id === MORE_ID));

  /**
   * Command (Svelte action). Keeps the bar one row: hints in registry order, and every hint from the first one that does not fit on is hidden (the full list is behind the key at the right end and in the palette).
   * Runs when the hints change and when the row is resized. Only changes the display of the hint elements.
   * @param {HTMLElement} node @param {unknown} hintsNow - the hints on show (a change re-fits)
   */
  function fitRow(node, hintsNow) {
    const fit = () => {
      const kids = [...node.querySelectorAll('.shortcut-hint')];
      kids.forEach(k => { k.style.display = ''; });
      const right = node.getBoundingClientRect().right;
      const first = kids.findIndex(k => k.getBoundingClientRect().right > right);
      if (first >= 0) kids.slice(first).forEach(k => { k.style.display = 'none'; });
    };
    const resized = new ResizeObserver(fit);
    resized.observe(node);
    fit();
    return {update: fit, destroy() { resized.disconnect(); }};
  }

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
  <div class="shortcut-row" use:fitRow={hints}>
    {#each hints as hint (hint.id)}<span class="shortcut-hint" data-command={hint.id}><KeyCombo keys={hint.keys} /><span>{hint.label}</span></span>{/each}
  </div>
  {#if more}<span class="shortcut-hint shortcut-more" data-command={more.id}><KeyCombo keys={more.keys} /><span>More</span></span>{/if}
</footer>

<style>
  :global(:root body) .shortcut-bar { height: var(--toolbar-height); }  /* one square tall at every width and in every context: the play field does not jump when the hints change */
  .shortcut-row { flex: 1; min-width: var(--zero); display: flex; flex-wrap: nowrap; overflow: hidden; align-items: center; column-gap: var(--space-large); padding-inline: var(--text-inset); }  /* one row always: the bar never changes height */
  .shortcut-more { padding-inline: var(--text-inset); }  /* text keeps off the bar's ends, like bar text */
  .shortcut-hint { display: inline-flex; align-items: center; flex: none; min-height: calc(var(--toolbar-height) - 2 * var(--line-width)); gap: var(--space-small); color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }  /* the cap reads as the key, the muted word as what it does */
</style>
