<script>
  import { findLayout } from '../lib/model.js'
  import { fillCss } from '../lib/resolve.js'
  import ElementView from './ElementView.svelte'

  let { slide, deck, mode = 'view', slideNo = 1, skipMaster = false, skipLayout = false, bg = undefined, phIds = null, chartProg = 1 } = $props()

  const found = $derived(findLayout(deck, slide.layout))
  const background = $derived(bg !== undefined ? bg : slide.bg || found.layout.bg || found.master.bg)
  const ctx = $derived({ deck, theme: deck.theme, layoutId: slide.layout, slideNo, mode, phIds, slideEls: slide.elements, chartProg })
</script>

<div class="slide" data-slide={slide.id} style="width:{deck.w}px;height:{deck.h}px;background:{fillCss(background, deck.theme)}">
  {#if !skipMaster}
    <div class="decor">
      {#each found.master.elements as e (e.id)}<ElementView el={e} {ctx} />{/each}
    </div>
  {/if}
  {#if !skipLayout}
    <div class="decor">
      {#each found.layout.elements as e (e.id)}<ElementView el={e} {ctx} />{/each}
    </div>
  {/if}
  {#each slide.elements as e (e.id)}
    <ElementView el={e} {ctx} top />
  {/each}
</div>
