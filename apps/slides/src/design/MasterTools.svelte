<!--
  MasterTools — the slide master controls the Design and View tabs show first while master view is open: Close master
  (the accent button, so the mode is plain to see) and hide the master's graphics on the layout being edited. Inserting,
  renaming and deleting layouts live in the master rail's own bar, next to the layouts they act on.
-->
<script>
  import {squares} from "../aviary/bar/squares.js";
  import {app} from "../lib/state/app.svelte.js";
  import {titleOf} from "../commands/registry.svelte.js";
  import {closeMasterView, setHideGraphics, viewedMaster} from "./design-commands.svelte.js";

  const layout = $derived(viewedMaster()?.layouts.find(l => l.id === app.masterTarget?.layoutId) ?? null);
</script>

<button class="theme-control bar-primary labelled" type="button" use:squares={{min: 4}} title={titleOf("close-master", "Close master")} onclick={closeMasterView}><iconify-icon icon="mdi:close-box-outline"></iconify-icon>Close master</button>
<button class="icon-button theme-control" class:active={layout?.hideMaster} type="button" aria-label="Hide master graphics" aria-pressed={Boolean(layout?.hideMaster)} disabled={!layout}
  onclick={() => setHideGraphics(!layout.hideMaster)}><iconify-icon icon="mdi:layers-off-outline"></iconify-icon></button>

<style>
  .labelled { gap: var(--space-small); }
</style>
