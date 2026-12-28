<!--
  Tool bar: one square per build tool, then (at the far end) what to do with the selection. Tools lock while a run is
  live; the selection buttons stay in place and are only disabled when nothing is selected.
-->
<script>
  import {studio} from "../studio-instance.js";
  import {TOOLS} from "../app/tools.js";

  const editing = $derived(studio.phase === "edit" && studio.mode === "build");
  const hasSelection = $derived(editing && studio.selection.size > 0);
  const label = tool => `${tool.label} (${tool.key.toUpperCase()})`;
</script>

<div class="theme-toolbar" aria-label="Tool bar">
  {#each TOOLS as tool}
    <button class="icon-button theme-control" class:active={studio.tool === tool.id} type="button" aria-label={label(tool)} aria-pressed={studio.tool === tool.id} disabled={!editing}
      onclick={() => studio.setTool(tool.id)}><iconify-icon icon={tool.icon}></iconify-icon></button>
  {/each}
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Turn left (Q)" disabled={!hasSelection} onclick={() => studio.turnStep(1)}><iconify-icon icon="mdi:rotate-left"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Turn right (E)" disabled={!hasSelection} onclick={() => studio.turnStep(-1)}><iconify-icon icon="mdi:rotate-right"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Duplicate (Ctrl+D)" disabled={!hasSelection} onclick={() => studio.duplicate()}><iconify-icon icon="mdi:content-copy"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete (Del)" disabled={!hasSelection} onclick={() => studio.deleteSelected()}><iconify-icon icon="mdi:delete"></iconify-icon></button>
</div>
