<script>
  import { app } from '../lib/store.svelte.js'
  import SlideView from './SlideView.svelte'
</script>

<div class="printroot" style={app.printing ? 'display:block;position:fixed;left:-99999px;top:0' : ''} data-testid="printroot">
  {#each app.deck.slides as s, i (s.id)}
    {#if !s.hidden}
      <div class="printpage"><SlideView slide={s} deck={app.deck} mode="view" slideNo={i + 1} /></div>
    {/if}
  {/each}
</div>

<style>
  @media print {
    .printroot { position: static !important; left: auto !important; display: block !important; }
  }
</style>
