<!--
  ChannelPanel: the inspector's Channel tab. The selected channel: name, mute and solo; instrument type and preset; the
  insert it plays through and its root pitch; then volume and pan, and every parameter of its instrument from the specs.
  The sampler also gets its waveform with the start marker. Props: menu (ParamMenu).
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import ParamPanel from "./ParamPanel.svelte";
  import WebSurgePanel from "./WebSurgePanel.svelte";
  import Waveform from "./Waveform.svelte";
  import {app, edit, beginGesture, endGesture, selectedChannel, toggleSolo} from "../state/app.svelte.js";
  import {removeAutomationsWhere} from "../state/automation.js";
  import {INSTRUMENTS, CHANNEL_SPECS, defaults} from "../model/specs.js";
  import {PRESETS} from "../audio/presets.js";
  import {pitchName} from "../model/time.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";

  let {menu} = $props();

  /** MIDI notes run 0..127: a root pitch outside is not a note (a hard limit of MIDI). */
  const PITCH_RANGE = [0, 127];

  const channel = $derived(selectedChannel());
  const typeItems = Object.entries(INSTRUMENTS).map(([value, instrument]) => ({value, label: instrument.label}));
  const presets = $derived(channel ? PRESETS[channel.instrument.type] ?? [] : []);
  const insertItems = $derived(app.project.mixer.map(track => ({value: track.id, label: track.name})));

  /** Command. Rename the channel (one undo step); an empty name keeps the old one. */
  function rename(event) {
    const name = event.currentTarget.value.trim();
    if (!name) { event.currentTarget.value = channel.name; return; }
    if (name !== channel.name) edit(() => { channel.name = name; });
  }

  /** Command. Change the instrument type after asking: the parameters reset to the new type's defaults; name, colour and insert stay. Automations of parameters the new type lacks go. */
  async function changeType(type) {
    if (type === channel.instrument.type) return;
    const answer = await ask("Change instrument", `Switch ${channel.name} to ${INSTRUMENTS[type].label}? Its parameters go back to the defaults.`, [{value: "cancel", label: "Keep"}, {value: "change", label: "Change"}]);
    if (answer !== "change") return;
    const keys = new Set([...INSTRUMENTS[type].specs, ...CHANNEL_SPECS].map(spec => spec.key));
    edit(project => {
      channel.instrument = {type, params: defaults(INSTRUMENTS[type].specs)};
      removeAutomationsWhere(project, automation => automation.target.scope === "channel" && automation.target.id === channel.id && !keys.has(automation.target.param));
    });
  }

  /** Command. Load a preset's parameters over the current ones (one undo step). */
  function loadPreset(name) {
    const preset = presets.find(each => each.name === name);
    edit(() => { Object.assign(channel.instrument.params, preset.params); });
  }

  /** Command. Set the root pitch from the field, kept to the MIDI range. */
  function setRoot(event) {
    const text = event.currentTarget.value.trim(), typed = text === "" ? channel.rootPitch : Number(text);  // 0 is a MIDI note too, so no `|| rootPitch`
    const pitch = Math.min(PITCH_RANGE[1], Math.max(PITCH_RANGE[0], Math.round(Number.isFinite(typed) ? typed : channel.rootPitch)));
    event.currentTarget.value = pitch;
    if (pitch !== channel.rootPitch) edit(() => { channel.rootPitch = pitch; });
  }

  const channelTarget = spec => ({scope: "channel", id: channel.id, param: spec.key});
</script>

{#if channel}
  <div class="theme-toolbar" aria-label="Channel bar">
    <label class="bar-field"><input aria-label="Channel name" value={channel.name} onchange={rename} /></label>
    <button class="theme-control sq-1" class:active={channel.mute} type="button" aria-pressed={channel.mute} aria-label={`Mute ${channel.name}`} title="Mute" onclick={() => edit(() => { channel.mute = !channel.mute; })}>M</button>
    <button class="theme-control sq-1" class:active={channel.solo} type="button" aria-pressed={channel.solo} aria-label={`Solo ${channel.name}`} title="Solo (Alt-click: only this)" onclick={event => toggleSolo(channel, event)}>S</button>
  </div>
  <div class="theme-toolbar">
    <div class="bar-slot grow"><Dropdown items={typeItems} value={channel.instrument.type} ariaLabel="Instrument" onchange={changeType} /></div>
    {#if presets.length}
      <div class="bar-slot sq-4"><SearchableDropdown label="Preset" items={presets.map(preset => ({value: preset.name, label: preset.name}))} value="" placeholder="Preset" searchPlaceholder="Find preset" widen={2} onchange={loadPreset} /></div>
    {/if}
  </div>
  <div class="theme-toolbar">
    <span class="bar-label joined-control sq-2">Insert</span>
    <div class="bar-slot grow"><SearchableDropdown label="Insert" items={insertItems} value={channel.mixer} searchPlaceholder="Find insert" onchange={value => edit(() => { channel.mixer = value; })} /></div>
    <label class="joined-control bar-input sq-3" title="Root pitch"><input type="number" min={PITCH_RANGE[0]} max={PITCH_RANGE[1]} step="1" aria-label="Root pitch" value={channel.rootPitch} onchange={setRoot} /><span>{pitchName(channel.rootPitch)}</span></label>
  </div>
  <ParamPanel specs={CHANNEL_SPECS} params={channel} {menu} targetFor={channelTarget} />
  {#key channel.id + channel.instrument.type}
    {#if channel.instrument.type === "websurge"}
      <WebSurgePanel {channel} {menu} targetFor={channelTarget} />
    {:else}
    <ParamPanel specs={INSTRUMENTS[channel.instrument.type].specs} params={channel.instrument.params} {menu} targetFor={channelTarget} ownerTrackId={channel.mixer}>
      {#snippet before(group)}
        {#if channel.instrument.type === "sampler" && group === "Sample"}
          <Waveform sample={channel.instrument.params.sample} start={channel.instrument.params.start} onstart={value => { channel.instrument.params.start = value; }} onbegin={beginGesture} onend={endGesture} />
        {/if}
      {/snippet}
    </ParamPanel>
    {/if}
  {/key}
{:else}
  <p class="hint">No channel selected. Click a channel in the rack to edit its sound.</p>
{/if}

<style>
  .grow { flex: 1; min-width: var(--zero); }
  .hint { margin: var(--zero); padding: var(--space-large); color: var(--muted); }
</style>
