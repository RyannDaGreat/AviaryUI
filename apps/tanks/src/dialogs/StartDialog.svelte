<!-- The start screen: a tile for each demo, New match and Load match. The attract match plays behind it. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {DEMOS} from "../lib/demos.js";

  let {ctl} = $props();
  let modal;
  const demos = DEMOS.filter((d) => !d.hidden);
  onMount(() => modal.open());
</script>

<Modal bind:this={modal} title="Start" cancel="Close" onclose={() => { if (ctl.dialog === "start") ctl.closeDialog(); }}>
  <p class="dialog-lead">Turn-based artillery for penguins. Aim, pick a weapon, fire, and watch the ground fall away. Pick a demo, or set up your own match.</p>
  <div class="tiles start-tiles">
    {#each demos as demo}
      <button class="tile" type="button" onclick={() => ctl.startDemo(demo.id)}><iconify-icon icon={demo.icon}></iconify-icon><span>{demo.label}</span></button>
    {/each}
    <button class="tile" type="button" onclick={() => ctl.openDialog("setup")}><iconify-icon icon="mdi:plus-box"></iconify-icon><span>New match</span></button>
    <button class="tile" type="button" onclick={() => ctl.loadMatch()}><iconify-icon icon="mdi:folder-open"></iconify-icon><span>Load match</span></button>
  </div>
</Modal>
