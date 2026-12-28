<!--
  Sidebar — the left pane: a bar with the view's name and its actions, the view (Explorer, Search, Changes, Demos) and a
  divider on its right edge. Its width is a whole number of squares. It stays mounted while hidden (its tree, search
  and scroll positions survive).
-->
<script>
  import Explorer from "./Explorer.svelte";
  import SearchView from "./SearchView.svelte";
  import ChangesView from "./ChangesView.svelte";
  import DemosView from "./DemosView.svelte";
  import ResizeHandle from "./ResizeHandle.svelte";
  import {layout} from "../lib/layout.svelte.js";
  import {runCommand} from "../lib/commands.svelte.js";
  import {ui} from "../lib/ui.svelte.js";
  import {stepPx, squaresFor} from "../lib/units.js";
  import {dirty} from "../lib/editor/buffers.svelte.js";
  import {workspace} from "../lib/workspace.svelte.js";

  const TITLES = {explorer: "Explorer", search: "Search", changes: "Changes", demos: "Demos"};
  const DEFAULT_SQUARES = 8;  // the side bar opens eight squares wide
  const MIN_SQUARES = 1;  // a hidden side bar is the Side bar button's job; one square keeps the divider reachable

  const squaresNow = $derived(layout.sidebar.size || DEFAULT_SQUARES);
  let startSquares = 0, step = 0;

  /** Command. A drag began: remember the width and the unit. */
  function begin() { startSquares = squaresNow; step = stepPx(); }
  /** Command. Follow a drag by whole squares. */
  function resize(distance) { layout.sidebar.size = Math.max(MIN_SQUARES, startSquares + squaresFor(distance, step)); }
</script>

<aside class="sidebar" style:--squares={squaresNow} hidden={!layout.sidebar.visible || layout.zen} aria-label={TITLES[layout.sidebar.view]}>
  <div class="theme-toolbar head">
    <span class="bar-label bar-fill">{TITLES[layout.sidebar.view]}</span>
    {#if layout.sidebar.view === "explorer"}
      <button type="button" class="theme-control icon-button" aria-label="New file" title="New file" onclick={() => runCommand("file.newFile")}><iconify-icon icon="mdi:file-plus-outline"></iconify-icon></button>
      <button type="button" class="theme-control icon-button" aria-label="New folder" title="New folder" onclick={() => runCommand("file.newFolder")}><iconify-icon icon="mdi:folder-plus-outline"></iconify-icon></button>
      <button type="button" class="theme-control icon-button" aria-label="Add files from computer" title="Add files" onclick={() => runCommand("file.addFiles")}><iconify-icon icon="mdi:upload-outline"></iconify-icon></button>
      <button type="button" class="theme-control icon-button" aria-label="Collapse folders" title="Collapse all" onclick={() => ui.expanded.clear()}><iconify-icon icon="mdi:unfold-less-horizontal"></iconify-icon></button>
    {:else if layout.sidebar.view === "changes"}
      <button type="button" class="theme-control icon-button" aria-label="Save all" title="Save all" disabled={!Object.keys(dirty).length} onclick={() => runCommand("file.saveAll")}><iconify-icon icon="mdi:content-save-all-outline"></iconify-icon></button>
    {:else if layout.sidebar.view === "demos" && workspace.demo}
      <button type="button" class="theme-control icon-button" aria-label="Reset this demo" title="Start over" onclick={() => runCommand("demo.reset")}><iconify-icon icon="mdi:restore"></iconify-icon></button>
    {/if}
  </div>
  <div class="view" hidden={layout.sidebar.view !== "explorer"}><Explorer /></div>
  <div class="view" hidden={layout.sidebar.view !== "search"}><SearchView /></div>
  <div class="view" hidden={layout.sidebar.view !== "changes"}><ChangesView /></div>
  <div class="view" hidden={layout.sidebar.view !== "demos"}><DemosView /></div>
  <ResizeHandle axis="x" label="Resize side bar" onstart={begin} onresize={resize} />
</aside>

<style>
  .sidebar { position: relative; flex: none; display: flex; flex-direction: column; width: calc(var(--squares) * var(--toolbar-step) + var(--line-width)); background: var(--panel); box-shadow: inset calc(-1 * var(--line-width)) var(--zero) var(--zero) var(--line); }
  .sidebar[hidden] { display: none; }
  .view { flex: 1; min-height: var(--zero); }
  .view[hidden] { display: none; }
  .head { margin-bottom: calc(-1 * var(--line-width)); }
</style>
