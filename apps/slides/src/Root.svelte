<!--
  Root — picks the page: the editor, the presenter's audience window (#/audience), or (#/gallery, dev only) the kit gallery for auditing; also keeps the chrome
  theme on <html>.
-->
<script>
  import App from "./App.svelte";
  import Audience from "./show/Audience.svelte";  // (agent-show) the presenter's audience window
  import {syncChrome} from "./lib/state/chrome.svelte.js";
  syncChrome();
  let route = $state(location.hash);
  const Gallery = import.meta.env.DEV ? import("./dev/Gallery.svelte") : null;
</script>

<svelte:window onhashchange={() => route = location.hash} />
{#if route === "#/audience"}
  <Audience />  <!-- (agent-show) -->
{:else if route === "#/gallery" && Gallery}
  {#await Gallery then module}<module.default />{/await}
{:else}
  <App />
{/if}
