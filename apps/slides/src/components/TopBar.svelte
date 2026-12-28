<!--
  TopBar — first bar: back to the hub, the app's name, the File menu, undo/redo, the ribbon tabs, Demos and Present.
  Ribbon tabs are listed in components/ribbon-tabs.js.
-->
<script>
  import {squares} from "../aviary/bar/squares.js";
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {app, undo, redo, canUndoRedo} from "../lib/state/app.svelte.js";
  import {RIBBON_TABS} from "./ribbon-tabs.js";
  import {commands, shortcutText, titleOf, runCommand} from "../commands/registry.svelte.js";
  import {DEMOS} from "../lib/demos/index.js";
  import {openDemo, startShow} from "./actions.js";

  const history = $derived(canUndoRedo());
  const FILE_ROWS = [["file-new"], ["file-open"], ["file-save"], ["file-save-as"], ["file-images", true], ["file-pptx", true], ["file-pdf"], ["shortcuts", true]];  // [command id, line above]
  const fileItems = FILE_ROWS.map(([id, separator]) => ({value: id, label: commands.get(id).label, hint: shortcutText(id), separator}));
  const demoItems = DEMOS.map(demo => ({value: demo.id, label: demo.name}));
</script>

<div class="theme-toolbar top-bar" aria-label="App bar">
  <button class="icon-button theme-control" type="button" aria-label="Penguin Suite" onclick={() => location.href = "../"}><iconify-icon icon="mdi:penguin"></iconify-icon></button>
  <span class="joined-control bar-label brand" use:squares={{min: 4}}>Penguin Slides</span>
  <div class="bar-slot file-slot sq-2">
    <Dropdown items={fileItems} action menuSquares={7} triggerClass="menu-label" ariaLabel="File" onchange={runCommand}>
      {#snippet trigger()}<span class="dd-trigger-label">File</span>{/snippet}
      {#snippet item(it)}<span class="menu-row"><span>{it.label}</span>{#if it.hint}<span class="hint">{it.hint}</span>{/if}</span>{/snippet}
    </Dropdown>
  </div>
  <button class="icon-button theme-control" type="button" aria-label="Undo" title={titleOf("undo")} disabled={!history.undo} onclick={undo}><iconify-icon icon="mdi:undo"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Redo" title={titleOf("redo")} disabled={!history.redo} onclick={redo}><iconify-icon icon="mdi:redo"></iconify-icon></button>
  <div class="tabs scroll-edges" use:scrollEdges role="tablist" aria-label="Ribbon">
    {#each RIBBON_TABS as tab}
      <button class="theme-control theme-tab" class:active={app.ribbon === tab.id} type="button" role="tab" aria-selected={app.ribbon === tab.id}
        use:squares={{min: 2}} onclick={() => app.ribbon = tab.id}>{tab.label}</button>
    {/each}
  </div>
  <div class="bar-fill"></div>
  <div class="bar-slot sq-3">
    <Dropdown items={demoItems} action menuSquares={8} alignRight triggerClass="menu-label" ariaLabel="Demos" onchange={openDemo}>
      {#snippet trigger()}<iconify-icon icon="mdi:star-four-points-outline"></iconify-icon><span class="dd-trigger-label">Demos</span>{/snippet}
    </Dropdown>
  </div>
  <button class="theme-control bar-primary sq-3" type="button" title={titleOf("show-start", "From start")} onclick={() => startShow(0)}><iconify-icon icon="mdi:presentation-play"></iconify-icon>Present</button>
</div>

<style>
  .tabs { display: flex; min-width: var(--zero); flex: 0 1 auto; margin-left: calc(-1 * var(--line-width)); }
  :global(:root body) .tabs > button.theme-control:first-child { margin-left: var(--zero); }  /* outranks the theme join rule: the scroller would clip a first tab pulled one line left, losing its hover edge */
  .brand { color: var(--text); font-family: var(--brand-family); }
  .menu-row { display: flex; justify-content: space-between; gap: var(--space-medium); }
  .hint { color: var(--muted); }
</style>
