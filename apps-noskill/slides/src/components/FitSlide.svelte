<script>
  import { onMount } from 'svelte'
  import SlideView from './SlideView.svelte'
  let { slide, deck, slideNo = 1, mode = 'view' } = $props()
  let box = $state(null), w = $state(400)
  onMount(() => {
    const ro = new ResizeObserver(() => { w = box.clientWidth })
    ro.observe(box); w = box.clientWidth
    return () => ro.disconnect()
  })
  const k = $derived(w / deck.w)
</script>

<div bind:this={box} style="position:absolute;inset:0;overflow:hidden;background:#000">
  <div style="position:absolute;left:0;top:0;transform:scale({k});transform-origin:0 0;width:{deck.w}px;height:{deck.h}px">
    <SlideView {slide} {deck} {mode} {slideNo} />
  </div>
</div>
