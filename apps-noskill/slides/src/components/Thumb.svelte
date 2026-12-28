<script>
  import SlideView from './SlideView.svelte'
  let { slide, deck, width = 160, slideNo = 1, mode = 'thumb', bg = undefined, skipMaster = false, skipLayout = false } = $props()
  const k = $derived(width / deck.w)
</script>

<div class="pv" style="width:{width}px;height:{width * deck.h / deck.w}px">
  <div style="position:absolute;left:0;top:0;transform:scale({k});transform-origin:0 0">
    <SlideView {slide} {deck} {mode} {slideNo} {bg} {skipMaster} {skipLayout} />
  </div>
</div>
