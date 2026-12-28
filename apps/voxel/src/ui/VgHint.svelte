<!-- What you can do with the thing under the crosshair (sit, read, talk), and a line while the Places search runs. -->
<script>
  let {hint = "", searching = null} = $props();
</script>

{#if searching}<div class="hud-pill vg-pill" role="status">Looking for {searching}...</div>
{:else if hint}<div class="hud-pill vg-pill" role="status">{hint}</div>{/if}
