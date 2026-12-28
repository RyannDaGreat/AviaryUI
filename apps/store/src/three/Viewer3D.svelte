<script>
  /**
   * The interactive 3D view of a product in its chosen colour: drag to orbit, wheel or pinch to zoom; turns slowly until
   * touched. Loads three.js on first show. Shows a message instead when WebGL is missing or the model fails.
   */
  import {createViewer, hasWebGL} from "./viewer.js";
  let {storeId, product, colour, autoRotate = $bindable(true), api = $bindable(null)} = $props();
  let container = $state(), error = $state(""), loading = $state(true);

  $effect(() => {
    if (!hasWebGL()) { error = "3D needs WebGL, which this browser has turned off."; loading = false; return; }
    let viewer = null, gone = false;
    createViewer(container, storeId, () => { autoRotate = false; }).then(made => {
      if (gone) { made.dispose(); return; }
      viewer = made; api = made; loading = false;
    }, failure => { error = `3D view failed: ${failure.message}`; loading = false; console.error(failure); });
    return () => { gone = true; viewer?.dispose(); api = null; };
  });
  $effect(() => {
    if (!api) return;
    try { api.show(product, colour); api.reset(); error = ""; }
    catch (failure) { error = failure.message; console.error(failure); }  // a catalogue file may name a model kind this build lacks: say so in place of the view
  });
  $effect(() => { api?.setAutoRotate(autoRotate); });
</script>

<div class="viewer3d" bind:this={container} role="img" aria-label="3D view of {product.name}, drag to turn">
  {#if loading}<span class="note">Loading 3D…</span>{/if}
  {#if error}<span class="note error" role="alert">{error}</span>{/if}
</div>

<style>
  .viewer3d { position: relative; width: var(--full); height: var(--full); background: radial-gradient(ellipse at 50% 35%, var(--panel), var(--raised) 75%); cursor: grab; }
  .viewer3d:active { cursor: grabbing; }
  .note { position: absolute; inset: var(--zero); display: grid; place-items: center; color: var(--muted); pointer-events: none; padding: var(--space-large); text-align: center; }
  .error { color: var(--color-error); background: var(--panel); }
</style>
