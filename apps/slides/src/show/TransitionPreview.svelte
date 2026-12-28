<!--
  TransitionPreview — the Transitions tab's preview: draws preview.player's transition over the slide in the canvas's
  world (slide units), so it plays exactly where the slide sits at any zoom. Mounted inside the canvas world by Canvas.svelte.
-->
<script>
  import ShowStage from "./ShowStage.svelte";
  import {preview} from "./preview.svelte.js";
</script>

{#if preview.player}
  <div class="transition-preview"><ShowStage player={preview.player} width={preview.player.deck.size.w} /></div>
{/if}

<style>
  .transition-preview { position: absolute; left: var(--zero); top: var(--zero); z-index: 2; background: var(--show-black); pointer-events: none; }
</style>
