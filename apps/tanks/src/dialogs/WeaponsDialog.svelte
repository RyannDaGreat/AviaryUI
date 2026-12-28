<!-- The weapon list: every weapon with its numbers. In the sandbox, "Use" picks it for the next shot. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import WeaponPicker from "./WeaponPicker.svelte";

  let {ctl} = $props();
  let modal, selected = $state(null);
  let sandbox = $derived(ctl.hud.mode === "sandbox" && ctl.hud.human);
  onMount(() => modal.open());

  /** Command. Sandbox: selects the weapon for the player's next shot and closes the list. */
  function use() {
    const index = ctl.hud.me.weapons.findIndex((w) => w.id === selected);
    if (index < 0) return;
    ctl.closeDialog(); ctl.selectWeapon(index);
  }
</script>

<Modal bind:this={modal} title="Weapon list" class="wide" cancel="Close" onclose={() => { if (ctl.dialog === "weapons") ctl.closeDialog(); }}>
  <WeaponPicker bind:selected onpick={(id) => { selected = id; if (sandbox) use(); }} />
  {#snippet actions()}{#if sandbox}<button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={!selected} onclick={use}>Use</button>{/if}{/snippet}
</Modal>
