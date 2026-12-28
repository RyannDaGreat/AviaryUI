<!--
  ImageView — an image element: the asset scaled so its uncropped part fills the box. crop {l, t, r, b} trims each
  side by a fraction of the image. Optional corner radius, stroke and shadow.
-->
<script>
  import {getContext} from "svelte";
  import {resolveColor} from "../model/themes.js";
  import {shadowFilter} from "./paint.js";

  let {el} = $props();
  const ctx = getContext("slide");
  const crop = $derived(el.crop ?? {l: 0, t: 0, r: 0, b: 0});
  const imgW = $derived(el.w / Math.max(0.01, 1 - crop.l - crop.r));
  const imgH = $derived(el.h / Math.max(0.01, 1 - crop.t - crop.b));
  const flip = $derived(el.flipH || el.flipV ? `scale(${el.flipH ? -1 : 1}, ${el.flipV ? -1 : 1})` : null);
</script>

<div class="image-frame" style:border-radius="{el.radius ?? 0}px" style:filter={shadowFilter(el.shadow, ctx.theme)} style:transform={flip}>
  <div class="clip" style:border-radius="{el.radius ?? 0}px">
    {#if ctx.assets[el.assetId]}
      <img src={ctx.assets[el.assetId].data} alt={el.alt ?? ""} draggable="false"
        style:width="{imgW}px" style:height="{imgH}px" style:left="{-crop.l * imgW}px" style:top="{-crop.t * imgH}px" />
    {:else}
      <div class="missing">Missing image</div>
    {/if}
  </div>
  {#if el.stroke}<div class="stroke" style:border-radius="{el.radius ?? 0}px" style:box-shadow="inset 0 0 0 {el.stroke.width}px {resolveColor(el.stroke.color, ctx.theme)}"></div>{/if}
</div>

<style>
  .image-frame { position: absolute; inset: var(--zero); }
  .clip { position: absolute; inset: var(--zero); overflow: hidden; }
  img { position: absolute; max-width: none; user-select: none; }
  .stroke { position: absolute; inset: var(--zero); pointer-events: none; }
  .missing { position: absolute; inset: var(--zero); display: grid; place-items: center; background: repeating-linear-gradient(45deg, var(--missing-stripe) 0 var(--missing-stripe-width), transparent var(--missing-stripe-width) calc(2 * var(--missing-stripe-width))); color: var(--muted); font-family: var(--font-interface); font-size: var(--missing-font-size); }  /* slide units: the slide plane is scaled as a whole */
</style>
