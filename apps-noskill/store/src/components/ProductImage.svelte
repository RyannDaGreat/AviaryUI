<script>
  import { backdropURL } from '../lib/art.js';
  import { requestImage, peekImage } from '../lib/render.js';

  let { product, store, colour = null, image = { view: 'hero' }, lazy = true, priority = false, alt = '' } = $props();

  let el = $state(null);
  let seen = $state(false);
  const visible = $derived(!lazy || seen);
  let url = $state(null);

  const col = $derived((colour && product.colours.find((c) => c.name === colour)) || product.colours[0]);
  const spec = $derived(
    image.src ? null : { kind: product.model.kind, color: col.hex, accent: product.model.accent, label: product.name, view: image.view || 'hero' },
  );
  const bg = $derived(product.bg || store.theme.bg);
  const backdrop = $derived(
    image.src ? '' : backdropURL(store.motif, bg, image.view || 'hero', product.id, store.theme.accent, store.theme.deep),
  );

  $effect(() => {
    if (!el || visible) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          seen = true;
          io.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(el);
    return () => io.disconnect();
  });

  $effect(() => {
    if (!visible || !spec) return;
    const cached = peekImage(spec);
    if (cached) {
      url = cached;
      return;
    }
    let live = true;
    requestImage(spec, priority).then((u) => {
      if (live) url = u;
    });
    return () => {
      live = false;
    };
  });
</script>

<div class="pimg" bind:this={el} style:background-image={backdrop} style:background-color={bg[0]} role="img" aria-label={alt || product.name}>
  {#if image.src}
    <img class="up" src={image.src} alt="" loading="lazy" />
  {:else if url}
    <img class="in" src={url} alt="" draggable="false" />
  {:else}
    <span class="shimmer"></span>
  {/if}
</div>

<style>
  .pimg {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    background-size: cover;
    background-position: center;
    overflow: hidden;
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    user-select: none;
  }
  img.up {
    object-fit: cover;
  }
  img.in {
    animation: fade 0.35s ease both;
  }
  @keyframes fade {
    from { opacity: 0; transform: scale(0.97); }
    to { opacity: 1; transform: none; }
  }
  .shimmer {
    position: absolute;
    inset: 0;
    background: linear-gradient(100deg, transparent 20%, rgba(255, 255, 255, 0.45) 50%, transparent 80%);
    background-size: 200% 100%;
    animation: sh 1.3s linear infinite;
  }
  @keyframes sh {
    from { background-position: 200% 0; }
    to { background-position: -100% 0; }
  }
</style>
