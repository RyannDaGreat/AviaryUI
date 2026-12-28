<!--
  Drawer: the side panels (Layers, Properties, History, Navigator) slide over the photo from the right edge instead of
  splitting the window. One is open at a time; the top bar's four buttons switch between them. It is opaque and ten squares wide.
-->
<script>
  import LayersPanel from "./LayersPanel.svelte";
  import PropertiesPanel from "./PropertiesPanel.svelte";
  import HistoryPanel from "./HistoryPanel.svelte";
  import NavigatorPanel from "./NavigatorPanel.svelte";
  import {app} from "../state/app.svelte.js";

  const PANELS = {
    layers: {label: "Layers", icon: "mdi:layers-outline", component: LayersPanel},
    adjust: {label: "Properties", icon: "mdi:tune-variant", component: PropertiesPanel},
    history: {label: "History", icon: "mdi:history", component: HistoryPanel},
    navigator: {label: "Navigator", icon: "mdi:map-outline", component: NavigatorPanel},
  };
  let panel = $derived(PANELS[app.panel]);
  let Body = $derived(panel?.component);
</script>

{#if panel}
  <aside class="drawer" aria-label={panel.label}>
    <div class="theme-toolbar head">
      <span class="bar-label joined-control bar-fill title"><iconify-icon icon={panel.icon}></iconify-icon>{panel.label}</span>
      <button class="icon-button theme-control" type="button" aria-label="Close {panel.label}" title="Close" onclick={() => { app.panel = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
    </div>
    <div class="content"><Body /></div>
  </aside>
{/if}

<style>
  .drawer { position: absolute; top: var(--zero); right: var(--zero); bottom: var(--drawer-bottom, var(--zero)); width: var(--drawer-width); display: flex; flex-direction: column; background: var(--panel); z-index: var(--cluster-layer); }
  .title { justify-content: flex-start; color: var(--text); }
  .content { flex: 1 1 var(--zero); min-height: var(--zero); }
</style>
