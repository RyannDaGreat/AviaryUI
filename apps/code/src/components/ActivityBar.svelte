<!--
  ActivityBar — one column of square buttons that switch the side bar's view (Explorer, Search, Changes, Demos), with
  Settings at the bottom. Pressing the button of the view already shown hides the side bar.
-->
<script>
  import {layout} from "../lib/layout.svelte.js";
  import {runCommand, hintOf} from "../lib/commands.svelte.js";
  import {dirty} from "../lib/editor/buffers.svelte.js";

  const VIEWS = [
    {id: "explorer", label: "Explorer", icon: "mdi:file-multiple-outline", command: "view.explorer"},
    {id: "search", label: "Search", icon: "mdi:magnify", command: "view.search", hintFrom: "edit.findInFiles"},
    {id: "changes", label: "Changes", icon: "mdi:source-branch", command: "view.changes"},
    {id: "demos", label: "Demos", icon: "mdi:shape-outline", command: "view.demos"},
  ];
  const changeCount = $derived(Object.keys(dirty).length);

</script>

<nav class="activity joined-controls" aria-label="Views">
  {#each VIEWS as view}
    {@const shown = layout.sidebar.visible && layout.sidebar.view === view.id}
    <button type="button" class="theme-control icon-button" class:active={shown} aria-pressed={shown} aria-label={view.label} title="{view.label}  {hintOf(view.hintFrom ?? view.command)}" onclick={() => runCommand(view.command)}>
      <iconify-icon icon={view.icon}></iconify-icon>
      {#if view.id === "changes" && changeCount}<span class="badge">{changeCount}</span>{/if}
    </button>
  {/each}
  <span class="spacer"></span>
  <button type="button" class="theme-control icon-button" aria-label="Settings" title="Settings  {hintOf('view.settings')}" onclick={() => runCommand("view.settings")}><iconify-icon icon="mdi:cog-outline"></iconify-icon></button>
</nav>

<style>
  .activity { width: var(--toolbar-height); flex: none; display: flex; flex-direction: column; background: var(--panel); box-shadow: inset calc(-1 * var(--line-width)) var(--zero) var(--zero) var(--line); position: relative; }
  /* The theme joins controls sideways; in a column they overlap upward, and the first button starts at the top edge. */
  :global(:root body) .activity.joined-controls button.theme-control { margin-left: var(--zero); margin-top: calc(-1 * var(--line-width)); width: var(--toolbar-height); height: var(--toolbar-height); flex: none; }
  :global(:root body) .activity.joined-controls button.theme-control:first-child { margin-top: var(--zero); }
  .spacer { flex: 1; }
  :global(:root body) .activity.joined-controls > button.active::before { content: ""; position: absolute; top: var(--zero); bottom: var(--zero); right: var(--zero); width: var(--line-width); background: var(--accent); pointer-events: none; }  /* the open view's mark, on the line it shares with the side bar */
  .badge { position: absolute; right: var(--space-small); bottom: var(--space-small); min-width: var(--icon-size); height: var(--icon-size); padding: var(--zero) var(--kbd-pad); display: grid; place-items: center; background: var(--accent); color: var(--accent-contrast); font-size: var(--font-size-small); font-family: var(--font-code); line-height: 1; }
</style>
