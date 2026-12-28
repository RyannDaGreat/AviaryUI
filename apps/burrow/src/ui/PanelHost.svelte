<!-- PanelHost: docks the open panel on the right edge of the game view (ten squares wide); the map fills the view. -->
<script>
  import {app} from "./app.svelte.js";
  import InventoryPanel from "./InventoryPanel.svelte";
  import CraftingPanel from "./CraftingPanel.svelte";
  import ChestPanel from "./ChestPanel.svelte";
  import MapPanel from "./MapPanel.svelte";
  import TalkPanel from "./TalkPanel.svelte";
  import CreativePanel from "./CreativePanel.svelte";
</script>

{#if app.panel}
  <aside class="panel" class:full={app.panel === "map"} aria-label={app.panel}>
    {#if app.panel === "inventory"}<InventoryPanel />
    {:else if app.panel === "crafting"}<CraftingPanel />
    {:else if app.panel === "chest"}<ChestPanel />
    {:else if app.panel === "map"}<MapPanel />
    {:else if app.panel === "talk"}<TalkPanel />
    {:else if app.panel === "creative"}<CreativePanel />
    {/if}
  </aside>
{/if}

<style>
  .panel { position: absolute; top: var(--line-width); right: var(--zero); bottom: var(--zero); width: var(--panel-width); display: flex; flex-direction: column; background: var(--panel); border-left: var(--line-width) solid var(--strong-line); z-index: var(--panel-layer, 20); overflow: hidden; }
  .panel.full { left: var(--zero); width: auto; border-left: 0; }
</style>
