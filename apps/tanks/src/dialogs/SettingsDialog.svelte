<!-- Settings: sound, screen shake, camera, trajectory hint. Saved in the browser. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";

  let {ctl} = $props();
  let modal;
  const SHAKE_CHOICES = [{value: 0, label: "No shake"}, {value: 0.5, label: "Half shake"}, {value: 1, label: "Full shake"}, {value: 1.6, label: "Extra shake"}];
  const PERCENT = 100;  // the volume field shows 0 to 100
  let settings = $derived(ctl.settings);
  let volume = $state(0);
  onMount(() => { volume = Math.round(ctl.settings.volume * PERCENT); modal.open(); });

  /** Command. Saves the changed settings. */
  const commit = () => ctl.commitSettings();
</script>

<Modal bind:this={modal} title="Settings" class="sized settings" cancel="Close" onclose={() => { if (ctl.dialog === "settings") ctl.closeDialog(); }}>
  <div class="theme-toolbar framed" aria-label="Sound">
    <button class="theme-control sq-4" class:active={!settings.muted} type="button" aria-pressed={!settings.muted} onclick={() => { settings.muted = !settings.muted; commit(); }}><iconify-icon icon={settings.muted ? "mdi:volume-off" : "mdi:volume-high"}></iconify-icon>Sound</button>
    <label class="joined-control bar-input bar-fill"><span>Volume</span><input type="number" min="0" max="100" aria-label="Volume, 0 to 100" bind:value={volume} onchange={() => { settings.volume = Math.max(0, Math.min(1, volume / PERCENT)); commit(); }} /></label>
    <button class="theme-control sq-4" type="button" onclick={() => { ctl.sound.prime(); ctl.sound.play("boom", {size: 0.6}); }}>Test</button>
  </div>
  <div class="theme-toolbar framed" aria-label="Picture">
    <div class="bar-slot sq-4"><Dropdown items={SHAKE_CHOICES} value={settings.shake} ariaLabel="Screen shake" onchange={(value) => { settings.shake = value; commit(); }} /></div>
    <button class="theme-control sq-4" class:active={settings.follow} type="button" aria-pressed={settings.follow} onclick={() => { settings.follow = !settings.follow; commit(); }}>Follow</button>
    <button class="theme-control sq-4" class:active={settings.hint} type="button" aria-pressed={settings.hint} onclick={() => { settings.hint = !settings.hint; commit(); }}>Hint</button>
  </div>
  <p class="form-note">Follow zooms the camera along with a shot in flight. Hint draws a dotted preview of your shot.</p>
</Modal>
