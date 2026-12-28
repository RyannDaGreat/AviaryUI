<!--
  Settings dialog: physics quality for slower machines, shadows, render scale, volume, gravity and friction. Physics settings
  take effect the next time a run starts (the note in the dialog says so; its space is reserved so nothing jumps).
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {studio} from "../studio-instance.js";
  import {QUALITY} from "../app/constants.js";
  import {DEFAULT_SETTINGS} from "../app/settings.js";

  let modal;
  const qualityItems = Object.entries(QUALITY).map(([value, q]) => ({value, label: `${q.label} (${q.hz} Hz)`}));
  const onOff = [{value: true, label: "On"}, {value: false, label: "Off"}];
  const scaleItems = [0.5, 0.75, 1, 1.5, 2].map(value => ({value, label: `${value}x`}));
  const volumeItems = [0, 0.2, 0.4, 0.6, 0.8, 1].map(value => ({value, label: value ? `${Math.round(value * 100)}%` : "Off"}));  // includes the default, 60%

  $effect(() => { if (studio.settingsOpen) { modal.open(); } });
  /** Command. Restores every setting to its default. */
  function restoreDefaults() { for (const [name, value] of Object.entries(DEFAULT_SETTINGS)) if (name !== "mode" && name !== "family") studio.set(name, value); }
</script>

<Modal bind:this={modal} title="Settings" class="fit" cancel="Close" onclose={() => studio.settingsOpen = false}>
  <div class="theme-toolbar framed" aria-label="Physics quality"><span class="bar-label joined-control sq-4">Physics</span><div class="bar-slot sq-5"><Dropdown items={qualityItems} value={studio.settings.quality} ariaLabel="Physics quality" onchange={value => studio.set("quality", value)} /></div></div>
  <div class="theme-toolbar framed" aria-label="Gravity"><span class="bar-label joined-control sq-4">Gravity</span><label class="joined-control bar-input sq-5"><span>units/s2</span><input type="number" step="any" aria-label="Gravity" value={studio.settings.gravity} onchange={event => studio.set("gravity", +event.currentTarget.value)} /></label></div>
  <div class="theme-toolbar framed" aria-label="Friction"><span class="bar-label joined-control sq-4">Friction</span><label class="joined-control bar-input sq-5"><span>tile</span><input type="number" step="0.05" aria-label="Friction" value={studio.settings.friction} onchange={event => studio.set("friction", +event.currentTarget.value)} /></label></div>
  <div class="theme-toolbar framed" aria-label="Shadows"><span class="bar-label joined-control sq-4">Shadows</span><div class="bar-slot sq-5"><Dropdown items={onOff} value={studio.settings.shadows} ariaLabel="Shadows" onchange={value => studio.set("shadows", value)} /></div></div>
  <div class="theme-toolbar framed" aria-label="Render scale"><span class="bar-label joined-control sq-4">Render</span><div class="bar-slot sq-5"><Dropdown items={scaleItems} value={studio.settings.scale} ariaLabel="Render scale" onchange={value => studio.set("scale", value)} /></div></div>
  <div class="theme-toolbar framed" aria-label="Volume"><span class="bar-label joined-control sq-4">Volume</span><div class="bar-slot sq-5"><Dropdown items={volumeItems} value={studio.settings.volume} ariaLabel="Volume" onchange={value => studio.set("volume", value)} /></div></div>
  <p class="note">Physics, gravity and friction apply the next time you press Start. Lower the physics rate on a slow machine; a lower render scale also helps.</p>
  {#snippet actions()}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={restoreDefaults}>Defaults</button>{/snippet}
</Modal>

<style>
  .note { margin: var(--space-large) var(--zero) var(--zero); color: var(--muted); font-size: var(--font-size-small); max-width: calc(9 * var(--toolbar-step)); }
</style>
