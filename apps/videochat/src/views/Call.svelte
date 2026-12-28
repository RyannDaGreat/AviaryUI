<!--
  Call: the stage (tiles on the left, the side panel on the right, a movable divider between) and the controls bar.
  The grid stays mounted when the panel opens or closes, so no video restarts: the divider just moves.
-->
<script>
  import SplitPane from '../aviary/svelte/SplitPane.svelte';
  import Grid from '../components/Grid.svelte';
  import SidePanel from '../components/SidePanel.svelte';
  import Controls from '../components/Controls.svelte';
  import {ui} from '../lib/ui.svelte.js';
  import {isNarrow, viewport} from '../lib/viewport.svelte.js';

  const PANEL_SPLIT = 0.68;  // where the divider rests when the panel opens (the left part is the tiles)
  const PANEL_ONLY = 0;  // a phone-wide window shows the panel alone while it is open
  const PANEL_CLOSED = 1;
  const PANEL_SQUARES = 8;  // the panel's tab bar (two tabs, three file buttons, close) needs this many squares
  let splits = $state([PANEL_CLOSED]), openSplit = PANEL_SPLIT;  // a phone-wide window shows the panel in place of the stage
  const narrow = $derived(isNarrow());

  /**
   * Query. Reads a plain length token from the page in pixels (a token built with calc() reads back unresolved, so only plain ones work).
   * @param {string} name - custom property name
   * @returns {number}
   * @example tokenPx('--toolbar-height') // 40
   */
  const tokenPx = name => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  /** Query. The divider position that leaves the panel its full tab bar (N squares sharing their lines): the usual split, or less in a small window. */
  const panelSplit = () => {
    const height = tokenPx('--toolbar-height'), line = tokenPx('--line-width');
    return Math.min(PANEL_SPLIT, 1 - (PANEL_SQUARES * height - (PANEL_SQUARES - 1) * line) / viewport.width);
  };

  $effect(() => { splits = [ui.panelOpen ? (narrow ? PANEL_ONLY : Math.min(openSplit, panelSplit())) : PANEL_CLOSED]; });
</script>

<div class="stage" class:closed={!ui.panelOpen}>
  <SplitPane orientation="horizontal" bind:splits snapFrom="end" onchange={moved => { if (!narrow && ui.panelOpen) openSplit = moved[0]; }}>
    {#snippet children(index)}
      {#if index === 0}<Grid />{:else}<div class="side" inert={!ui.panelOpen}><SidePanel /></div>{/if}
    {/snippet}
  </SplitPane>
</div>
<Controls />

<style>
  .side { height: var(--full); }
  .stage.closed .side { visibility: hidden; }
  .stage.closed :global(.sp-handle) { display: none; }  /* nothing to divide while the panel is closed */
</style>
