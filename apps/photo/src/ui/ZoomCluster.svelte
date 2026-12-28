<!-- ZoomCluster: zoom out, the zoom (a menu of presets), zoom in, fit. A small framed bar at the photo's bottom-left corner. -->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {activeEditor} from "../state/app.svelte.js";
  import {fitView, zoomTo} from "../commands/view.js";
  import {runCommand} from "../commands/registry.js";

  const PRESETS = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 32];  // zoom steps offered; any zoom works by wheel, pinch or the commands
  const FIT = "fit";
  let editor = $derived(activeEditor());
  let items = [{value: FIT, label: "Fit on screen"}, ...PRESETS.map(zoom => ({value: zoom, label: `${zoom * 100}%`}))];
  let value = $state();

  /** Command. Apply a menu choice. */
  function choose(choice) {
    value = undefined;
    if (choice === FIT) fitView(editor); else zoomTo(editor, choice);
  }
</script>

<div class="theme-toolbar framed zoom" role="toolbar" aria-label="Zoom">
  <button class="icon-button theme-control" type="button" aria-label="Zoom out" title="Zoom out (Ctrl+-)" disabled={!editor} onclick={() => runCommand("view.zoomOut")}><iconify-icon icon="mdi:minus"></iconify-icon></button>
  <div class="bar-slot sq-3"><Dropdown {items} bind:value ariaLabel="Zoom" onchange={choose}>
    {#snippet trigger()}<span class="readout">{editor ? `${Math.round(editor.view.zoom * 100)}%` : "—"}</span>{/snippet}
  </Dropdown></div>
  <button class="icon-button theme-control" type="button" aria-label="Zoom in" title="Zoom in (Ctrl+=)" disabled={!editor} onclick={() => runCommand("view.zoomIn")}><iconify-icon icon="mdi:plus"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Fit on screen" title="Fit (Ctrl+0)" disabled={!editor} onclick={() => runCommand("view.fit")}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
</div>

<style>
  .readout { flex: 1; text-align: center; font-family: var(--font-code); font-size: var(--font-size-small); }
  .zoom :global(.dd-trigger) { justify-content: center; }
</style>
