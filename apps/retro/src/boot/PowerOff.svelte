<!--
  The switched-off screen: dark glass. A click or key powers the machine on (back to the boot manager).
-->
<script>
  let {os} = $props();
</script>

<button type="button" class="off" aria-label="Power on" onclick={() => os.powerOn()}></button>

<style>
  .off { position: absolute; inset: 0; width: 100%; background: #050607; border: 0; cursor: pointer; }
</style>
