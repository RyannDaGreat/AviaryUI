<!--
  The boot sequence of the running system.
-->
<script>
  import FloeBoot from "./FloeBoot.svelte";
  import PebbleBoot from "./PebbleBoot.svelte";
  import XbBoot from "./XbBoot.svelte";

  let {os} = $props();
  const SEQUENCES = {floe95: FloeBoot, floe98: FloeBoot, pebble: PebbleBoot, floexb: XbBoot};
  const Sequence = $derived(SEQUENCES[os.skin]);
</script>

<Sequence {os} />
