<script>
  /** One image of a product: an uploaded image (by id) or a drawn view (0 Front .. 3 In use) in the chosen colour. */
  import {productUrl} from "../art/render.js";
  import {images} from "../lib/images.svelte.js";
  import {app} from "../lib/state.svelte.js";
  let {product, choice = {}, media = {view: 0}, alt = "", storeId = app.storeId, eager = false} = $props();
  const src = $derived(media.image ? images[media.image] : productUrl(storeId, product, choice, media.view));
</script>

{#if src}<img {src} {alt} draggable="false" loading={eager ? "eager" : "lazy"} decoding="async" />{:else}<span class="loading" role="img" aria-label={alt}></span>{/if}

<style>
  img, .loading { display: block; width: var(--full); height: var(--full); object-fit: cover; }
  .loading { background: var(--raised); }
</style>
