<script>
  /**
   * Dev page (#/lab?store=<id>&colour=<n>): every product of a store in all drawn views, plus 3D snapshots from three
   * angles, so content can be reviewed on one contact sheet. Not linked from the shop.
   */
  import {app} from "../lib/state.svelte.js";
  import {route} from "../lib/router.svelte.js";
  import {VIEWS, productUrl, heroSvg, logoSvg, svgUrl} from "../art/render.js";
  import {createViewer} from "../three/viewer.js";
  import {choiceColour} from "../lib/model.js";

  const ANGLES = [0, Math.PI * 0.6, Math.PI * 1.25];  // front, right-back, left: three distinct sides
  const storeId = $derived(route.query.store ?? app.storeId);
  const shop = $derived(app.stores[storeId]);
  const colourIndex = $derived(Number(route.query.colour ?? 0));
  /** Pure function. The choice picking the n-th colour (wrapping) of a product. */
  const choiceFor = (product, n) => { const colour = product.options.find(o => o.name === "Colour"); return colour ? {Colour: colour.values[n % colour.values.length].id} : {}; };
  let stage = $state(), shots = $state({}), failures = $state({}), done = $state(false);

  $effect(() => {
    const products = shop.products, id = storeId, n = colourIndex;
    let viewer = null, gone = false;
    shots = {}; failures = {}; done = false;
    createViewer(stage, id).then(async made => {
      viewer = made;
      for (const product of products) {
        if (gone) return;
        try { viewer.show(product, choiceColour(product, choiceFor(product, n))); shots[product.id] = ANGLES.map(angle => viewer.snapshot(angle)); }
        catch (error) { failures[product.id] = error.message; console.error(error); }  // listed on the sheet: the lab exists to find these
        await new Promise(requestAnimationFrame);
      }
      done = true;
    }, error => { failures._viewer = error.message; console.error(error); });
    return () => { gone = true; viewer?.dispose(); };
  });
</script>

<div class="pane-scroll lab" data-done={done}>
  <h1 class="page-title">Lab · {shop.name} · colour {colourIndex}</h1>
  {#if failures._viewer}<p class="sale">Viewer failed: {failures._viewer}</p>{/if}
  <div class="banner"><img src={svgUrl(heroSvg(storeId))} alt="Hero" /><img class="logo" src={svgUrl(logoSvg(storeId))} alt="Logo" /></div>
  {#each shop.products as product}
    <section>
      <h2>{product.name} <span class="muted">· {product.art.kind} / {product.model.kind}</span></h2>
      <div class="row">
        {#each VIEWS as name, view}<figure><img src={productUrl(storeId, product, choiceFor(product, colourIndex), view)} alt={name} /><figcaption>{name}</figcaption></figure>{/each}
        {#each shots[product.id] ?? [] as shot, i}<figure><img src={shot} alt="3D {i}" /><figcaption>3D {i}</figcaption></figure>{/each}
        {#if failures[product.id]}<p class="sale">{failures[product.id]}</p>{/if}
      </div>
    </section>
  {/each}
  <div class="stage" bind:this={stage}></div>
</div>

<style>
  .lab { padding: var(--pane-gutter); }
  .banner { display: flex; gap: var(--space-large); align-items: flex-start; margin: var(--space-large) var(--zero); }
  .banner img { width: 60%; border: var(--line-width) solid var(--line); }
  .banner .logo { width: calc(3 * var(--toolbar-height)); }
  h2 { font-size: var(--font-size-normal); font-weight: 400; margin: var(--space-large) var(--zero) var(--space-small); }
  .row { display: flex; gap: var(--space-small); flex-wrap: wrap; }
  figure { margin: var(--zero); width: calc(5 * var(--toolbar-step)); }
  figure img { width: var(--full); aspect-ratio: 1; border: var(--line-width) solid var(--line); display: block; background: radial-gradient(ellipse at 50% 35%, var(--panel), var(--raised) 75%); }
  figcaption { font-size: var(--font-size-small); color: var(--muted); }
  .stage { width: calc(10 * var(--toolbar-step)); height: calc(10 * var(--toolbar-step)); }
</style>
