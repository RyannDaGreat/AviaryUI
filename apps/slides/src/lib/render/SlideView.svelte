<!--
  SlideView — draws one slide at any size: the editor canvas, sorter thumbnails, the slideshow, presenter view and
  print pages all use it, so a slide looks the same everywhere.

  The slide is laid out at its own 1280 x 720 units and scaled to `width` CSS pixels.
  Props:
    deck, slide       the document and the slide to draw
    width             displayed width in CSS pixels (height follows the deck's aspect)
    mode              "edit" (shows placeholder prompts), "thumb", "show" (slideshow), "print"
    anim              {[elementId]: {opacity, transform, clipPath, filter, visible}} from the animation engine
    override          optional {elements, background} drawn instead of the slide's own (master view)
-->
<script>
  import {setContext} from "svelte";
  import {resolveSlide} from "../model/deck.js";
  import {cssFill} from "./paint.js";
  import {resolveColor} from "../model/themes.js";  // (agent-design2)
  import ElementView from "./ElementView.svelte";

  let {deck, slide, width = 320, mode = "thumb", anim = null, override = null, children} = $props();

  const resolved = $derived(override ?? resolveSlide(deck, slide));
  const ground = $derived(slideGround(resolved.background));  // (agent-design2)

  /**
   * Query (reads the deck's theme). The slide's CSS background: its fill over the theme's background colour, so a
   * translucent fill (a tint like "accent2/40") or no fill shows the slide's own ground, not the window behind.
   * (agent-design2)
   *
   * @param {object|null} fill
   * @returns {string}
   */
  function slideGround(fill) {
    const base = resolveColor("background", deck.theme);
    if (!fill || fill.type === "none") return base;
    const css = cssFill(fill, deck.theme, deck.assets);
    return `${fill.type === "solid" ? `linear-gradient(${css}, ${css})` : css}, ${base}`;
  }
  const scale = $derived(width / deck.size.w);
  let uid = $props.id();

  setContext("slide", {
    get theme() { return deck.theme; },
    get assets() { return deck.assets; },
    get deck() { return deck; },
    get mode() { return mode; },
    get anim() { return anim; },
    get uid() { return uid; },
    get fields() { const index = deck.slides.indexOf(slide); return {slideNumber: index >= 0 ? index + 1 : null, slideCount: deck.slides.length}; },  // values for field runs (live slide numbers)
  });
</script>

<div class="slide-view" class:bleed={mode === "edit"} style:width="{width}px" style:height="{width * deck.size.h / deck.size.w}px">
  <div class="slide-plane" style:width="{deck.size.w}px" style:height="{deck.size.h}px" style:transform="scale({scale})"
    style:background={ground}>
    <div class="under-layer">{#each resolved.under as el (el.id)}<ElementView {el} fixed />{/each}</div>
    {#each resolved.elements as el (el.id)}<ElementView {el} />{/each}
    {@render children?.()}
  </div>
</div>

<style>
  .slide-view { position: relative; overflow: hidden; flex: none; contain: layout paint; }
  .slide-plane { position: absolute; left: var(--zero); top: var(--zero); transform-origin: 0 0; overflow: hidden; letter-spacing: normal; }
  .under-layer { position: absolute; inset: var(--zero); overflow: hidden; pointer-events: none; }  /* master and layout decorations never show off the slide */
  .bleed, .bleed .slide-plane { overflow: visible; contain: layout; }  /* the editor shows (and lets you grab) what lies off the slide, as presentation programs do */
</style>
