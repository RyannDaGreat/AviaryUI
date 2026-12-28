<!--
  RibbonBar — the open ribbon tab's controls, one bar tall. Scrolls sideways when the window is too narrow.
-->
<script>
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";
  import {app} from "../lib/state/app.svelte.js";
  import {RIBBON_TABS} from "./ribbon-tabs.js";

  const Tab = $derived(RIBBON_TABS.find(tab => tab.id === app.ribbon)?.component ?? RIBBON_TABS[0].component);
</script>

<div class="theme-toolbar ribbon scroll-edges" use:scrollEdges aria-label="Ribbon tools">
  <Tab />
</div>
