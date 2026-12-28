<script>
  /**
   * The input and output bar: the microphone meter (a click starts monitoring and asks for permission), the device
   * choice, the output meter, and the view toggles of the selected tracks (waveform, spectrogram, both).
   */
  import {session} from "../state.svelte.js";
  import * as act from "../actions.js";
  import {command} from "../commands.js";
  import {recorder} from "../audio/recorder.js";
  import {engine} from "../audio/engine.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Meter from "./Meter.svelte";

  const DEFAULT_DEVICE = {value: "", label: "Default microphone"};
  const VIEWS = [["viewWave", "mdi:waveform"], ["viewSpectrum", "mdi:chart-bar-stacked"], ["viewBoth", "mdi:view-split-horizontal"]];
  const devices = $derived(session.devices.length ? [DEFAULT_DEVICE, ...session.devices] : [DEFAULT_DEVICE]);

  /** Command. A new device: reopen the microphone on it when it is already open. */
  function choose(value) {
    session.deviceId = value;
    if (session.micState === "open") act.enableMic(value);
  }
</script>

<div class="theme-toolbar" aria-label="Devices bar">
  <Meter levels={() => recorder.levels} icon="mdi:microphone" label={session.micState === "open" ? "Input level" : "Monitor input"} squares={6} active={session.micState === "open"} onclick={() => { if (session.micState !== "open") act.enableMic(); }} />
  <div class="bar-slot sq-6"><Dropdown items={devices} value={session.deviceId} ariaLabel="Input device" onchange={choose} /></div>
  <Meter levels={() => engine.levels()} icon="mdi:volume-high" label="Clear clip light" squares={6} />
  <span class="bar-fill"></span>
  {#each VIEWS as [id, icon]}
    {@const c = command(id)}
    <button class="theme-control icon-button" type="button" title={c.label} aria-label={c.label} onclick={c.run}><iconify-icon {icon}></iconify-icon></button>
  {/each}
</div>
