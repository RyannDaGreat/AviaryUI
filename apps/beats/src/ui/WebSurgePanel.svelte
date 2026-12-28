<!--
  WebSurgePanel: the inspector's part for a WebSurge channel. The preset (a button that opens the preset browser), the button
  that opens WebSurge's own window, the number of edits made there (with a reset), then the knobs of the instrument.
  Props: channel (a WebSurge channel), menu (ParamMenu), targetFor(spec) -> automation target.
-->
<script>
  import ParamPanel from "./ParamPanel.svelte";
  import WebSurgeBrowser from "./WebSurgeBrowser.svelte";
  import {edit} from "../state/app.svelte.js";
  import {INSTRUMENTS} from "../model/specs.js";
  import {openWebSurgeWindow} from "../state/websurgeWindow.svelte.js";

  let {channel, menu, targetFor} = $props();

  let browser;
  /** The knobs: every spec except the two that hold data (the preset and the edits have their own controls). */
  const knobSpecs = INSTRUMENTS.websurge.specs.filter(spec => spec.kind !== "patch" && spec.kind !== "tweaks");

  /**
   * Pure function. A preset id split for display.
   *
   * @param {string} id - "Bank/Category/.../Name"
   * @returns {{name: string, where: string}}
   * @example presetParts("Factory/Pads/Bell Pad") // {name: "Bell Pad", where: "Factory / Pads"}
   */
  function presetParts(id) {
    const parts = id.split("/");
    return {name: parts.at(-1), where: parts.slice(0, -1).join(" / ")};
  }

  const preset = $derived(presetParts(channel.instrument.params.patch));
  const edits = $derived(Object.keys(channel.instrument.params.tweaks ?? {}).length);

  /** Command. Drop every edit made in the WebSurge window (one undo step); the preset sounds as it was made. */
  function resetEdits() {
    edit(() => { channel.instrument.params.tweaks = null; });
  }
</script>

<div class="theme-toolbar" aria-label="WebSurge preset">
  <button class="theme-control preset" type="button" title="Browse presets" aria-label={`Preset ${preset.name}. Browse presets`} onclick={() => browser.open(channel)}>
    <iconify-icon icon="mdi:magnify"></iconify-icon><span class="name">{preset.name}</span><span class="where">{preset.where}</span>
  </button>
</div>
<div class="theme-toolbar">
  <button class="theme-control grow" type="button" onclick={() => openWebSurgeWindow(channel.id)}><iconify-icon icon="mdi:tune-vertical"></iconify-icon>WebSurge window</button>
  <button class="theme-control sq-4" type="button" disabled={!edits} title="Drop the edits made in the WebSurge window" onclick={resetEdits}>{edits ? `Reset ${edits} edit${edits > 1 ? "s" : ""}` : "No edits"}</button>
</div>
<ParamPanel specs={knobSpecs} params={channel.instrument.params} {menu} {targetFor} ownerTrackId={channel.mixer} />
<WebSurgeBrowser bind:this={browser} />

<style>
  .preset { flex: 1; min-width: var(--zero); justify-content: flex-start; text-transform: none; }
  .preset .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .preset .where { margin-left: auto; color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }
  .grow { flex: 1; min-width: var(--zero); justify-content: flex-start; }
</style>
