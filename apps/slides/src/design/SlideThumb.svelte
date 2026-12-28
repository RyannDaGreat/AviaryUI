<!--
  SlideThumb — a slide (or a master / layout, via `override`) drawn as large as its box allows. The box takes the deck's
  aspect ratio and the width its parent gives it; the slide is drawn once that width is known.
  Props: deck, slide (optional with override), override, mode ("thumb", or "edit" to show placeholder prompts).
-->
<script>
  import SlideView from "../lib/render/SlideView.svelte";

  let {deck, slide = null, override = null, mode = "thumb"} = $props();
  let width = $state(0);
</script>

<span class="slide-thumb" bind:clientWidth={width} style:aspect-ratio="{deck.size.w} / {deck.size.h}">
  {#if width > 0}<SlideView {deck} slide={slide ?? deck.slides[0]} {override} {width} {mode} />{/if}
</span>

<style>
  .slide-thumb { display: block; width: var(--full); overflow: hidden; line-height: 0; }  /* edit mode draws off-slide content: the thumbnail clips it */
</style>
