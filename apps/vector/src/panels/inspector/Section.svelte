<!-- A collapsible section: a header row (chevron and title), then its rows. Open state lives in state.svelte.js. -->
<script>
  import {ui} from "./state.svelte.js";

  /** @type {{id: string, title: string, children: import('svelte').Snippet}} */
  let {id, title, children} = $props();
  const open = $derived(ui.open[id]);
</script>

<section aria-label={title}>
  <div class="ins-row joined-controls">
    <button class="theme-control ins-cell ins-head" type="button" aria-expanded={open} onclick={() => { ui.open[id] = !open; }}>
      <iconify-icon icon={open ? "mdi:chevron-down" : "mdi:chevron-right"}></iconify-icon><span>{title}</span>
    </button>
  </div>
  {#if open}{@render children()}{/if}
</section>
