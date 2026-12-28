<!--
  ChartPreview — draws a chart element outside a slide (the data editor's live preview), scaled to `width` CSS pixels,
  on the theme's slide background, with the slide context ChartView reads.
-->
<script>
  import {setContext} from "svelte";
  import ChartView from "../lib/render/ChartView.svelte";

  let {el, deck, width} = $props();
  let uid = $props.id();
  setContext("slide", {
    get theme() { return deck.theme; },
    get assets() { return deck.assets; },
    get deck() { return deck; },
    get mode() { return "thumb"; },
    get anim() { return null; },
    get uid() { return uid; },
  });
  const scale = $derived(width / el.w);
</script>

<div class="preview" style:width="{width}px" style:height="{el.h * scale}px" style:background={deck.theme.colors.background}>
  <div class="plane" style:width="{el.w}px" style:height="{el.h}px" style:transform="scale({scale})"><ChartView {el} /></div>
</div>

<style>
  .preview { position: relative; overflow: hidden; border: var(--line-width) solid var(--line); flex: none; }
  .plane { position: absolute; left: var(--zero); top: var(--zero); transform-origin: 0 0; letter-spacing: normal; }
</style>
