<!-- The prompt over the crosshair when the thing you look at has words you can read: an eye picture, the word Read and the key. Sent by game/signs/runtime.js as "sign-hint". -->
<script>
  let {hint} = $props();
</script>

{#if hint}
  <div class="hud-pill vg-pill sign-pill" role="status" aria-label={`${hint.word}: ${hint.key}`}>
    <iconify-icon icon={hint.picture}></iconify-icon><span class="sign-prompt-word">{hint.word}</span><kbd class="sign-key">{hint.key}</kbd>
  </div>
{/if}
