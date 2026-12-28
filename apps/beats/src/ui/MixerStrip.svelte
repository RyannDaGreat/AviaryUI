<!--
  Mixer strip: one mixer track, three squares wide. Top to bottom: colour stripe, name (selects; double-click renames) and
  delete, the insert list (enable dots, names, an add row), the fader beside the stereo meter, pan knob with mute and
  solo, and routing (to master, the send to the selected track, the peak). The Mixer component paints the meters.
  Props: track (live project object), selectedId, menu (a ParamMenu to open on right-click).
-->
<script>
  import {tick} from "svelte";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import Knob from "./Knob.svelte";
  import Fader from "./Fader.svelte";
  import {app, edit, beginGesture, endGesture, toggleSolo} from "../state/app.svelte.js";
  import {focusEffect} from "../state/views.svelte.js";
  import {removeMixerTrack, addEffect, setSend, sendAmount} from "../state/mixerOps.js";
  import {describeRemoval} from "../state/mixerOps.js";
  import {EFFECTS, MIXER_SPECS} from "../model/specs.js";
  import {MASTER} from "../model/project.js";
  import {sendBlockReason, meterPosition} from "./mixMath.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";

  let {track, selectedId, menu} = $props();

  /** The pan and volume specs of a mixer track (their defaults are the reset values). */
  const [VOLUME, PAN] = MIXER_SPECS;
  /** A send's knob range: nothing to full level. */
  const SEND_SPEC = {key: "send", label: "Send", kind: "number", min: 0, max: 1, default: 0, curve: "lin", unit: "%"};
  const EFFECT_ITEMS = Object.entries(EFFECTS).map(([value, effect]) => ({value, label: effect.label}));
  /** Where on the meter a peak of 0 dB (full scale) sits, as a percentage: above it the meter is drawn in the clip colour. */
  const CLIP_AT = `${meterPosition(1) * 100}%`;

  const isMaster = $derived(track.id === MASTER);
  const selected = $derived(selectedId === track.id);
  const receiver = $derived(isMaster || selectedId === MASTER ? null : app.project.mixer.find(each => each.id === selectedId));  // the track the send knobs point at
  const blocked = $derived(receiver && !isMaster && receiver.id !== track.id && !sendAmount(track, receiver.id) ? sendBlockReason(app.project.mixer, track.id, receiver.id) : null);

  let renaming = $state(false);
  let draft = $state("");
  let input = $state();

  /** Command. Select this track in the mixer and the inspector. */
  function select() { app.mixerId = track.id; app.inspect = "mixer"; }

  /** Command. Start renaming: the name button becomes a field. */
  async function startRename() {
    renaming = true;
    draft = track.name;
    await tick();
    input?.select();
  }
  /** Command. Apply the new name (one undo step); an empty name keeps the old one. */
  function commitRename() {
    if (!renaming) return;
    renaming = false;
    const name = draft.trim();
    if (name && name !== track.name) edit(() => { track.name = name; });
  }
  function renameKey(event) {
    if (event.key === "Enter") commitRename();
    else if (event.key === "Escape") { event.stopPropagation(); renaming = false; }
  }

  /** Command. Delete this insert after asking; says what falls back. */
  async function remove() {
    const {channels, automations} = describeRemoval(app.project, track.id);
    const effects = [channels && `${channels} channel${channels > 1 ? "s" : ""} will play through the master instead`, automations && `${automations} automation${automations > 1 ? "s" : ""} of it will be deleted`].filter(Boolean);
    const answer = await ask("Delete insert", `Delete ${track.name}?${effects.length ? `\n${effects.join(". ")}.` : ""}`, [{value: "cancel", label: "Keep"}, {value: "delete", label: "Delete"}]);
    if (answer === "delete") removeMixerTrack(track.id);
  }

  /** Command. Click an effect row: select the track and show the effect in the inspector. */
  function showEffect(effect) { select(); focusEffect(track.id, effect.id); }

  /** Command. A click on a refused send explains why in the status bar. */
  function explain() { if (blocked) app.status = `Send refused: ${blocked}`; }

  const menuFor = (param, reset) => event => menu.openAt(event, {target: {scope: "mixer", id: track.id, param}, reset: () => edit(() => { track[param] = reset; })});
</script>

<div class="strip" data-id={track.id} class:selected style:--strip-color={track.color} style:--clip-at={CLIP_AT}>
  <div class="stripe" aria-hidden="true"></div>
  <div class="theme-toolbar head">
    {#if renaming}
      <label class="bar-field"><input aria-label={`Name of ${track.name}`} bind:this={input} bind:value={draft} onkeydown={renameKey} onblur={commitRename} /></label>
    {:else}
      <button class="theme-control name" class:active={selected} type="button" aria-pressed={selected} title="Rename: double-click" onclick={select} ondblclick={startRename}><span>{track.name}</span></button>
    {/if}
    {#if !isMaster}<button class="icon-button theme-control" type="button" aria-label={`Delete ${track.name}`} onclick={remove}><iconify-icon icon="mdi:close"></iconify-icon></button>{/if}
  </div>

  <div class="inserts block" role="list" aria-label={`Inserts of ${track.name}`}>
    <div class="slots">
      {#each track.effects as effect (effect.id)}
        <div class="slot" role="listitem">
          <button class="dot" class:on={effect.enabled} type="button" aria-pressed={effect.enabled} aria-label={`${EFFECTS[effect.type].label} on`} onclick={() => edit(() => { effect.enabled = !effect.enabled; })}></button>
          <button class="effect" class:off={!effect.enabled} type="button" onclick={() => showEffect(effect)}><span>{EFFECTS[effect.type].label}</span></button>
        </div>
      {/each}
    </div>
    <div class="add">
      <SearchableDropdown label="Add effect" items={EFFECT_ITEMS} value="" widen={2} searchPlaceholder="Find effect" onchange={type => addEffect(track.id, type)}>
        {#snippet trigger()}<iconify-icon icon="mdi:plus"></iconify-icon><span class="add-label">Add effect</span>{/snippet}
      </SearchableDropdown>
    </div>
  </div>

  <div class="fader-block block">
    <div class="fader-cell" role="presentation" oncontextmenu={menuFor("volume", VOLUME.default)}>
      <Fader value={track.volume} label={`Volume of ${track.name}`} defaultValue={VOLUME.default} onbegin={beginGesture} onend={endGesture} onchange={value => { track.volume = value; }} />
    </div>
    <div class="meter-cell">
      <div class="meter" data-meter={track.id} aria-hidden="true">
        {#each [0, 1] as channel}
          <div class="chan"><div class="fill"></div><div class="hold"></div></div>
        {/each}
      </div>
    </div>
  </div>

  <div class="theme-toolbar">
    <div class="joined-control knob-cell sq-1" role="presentation" oncontextmenu={menuFor("pan", PAN.default)}><Knob spec={PAN} value={track.pan} label={`Pan of ${track.name}`} onbegin={beginGesture} onend={endGesture} onchange={value => { track.pan = value; }} /></div>
    <button class="theme-control sq-1" class:active={track.mute} type="button" aria-pressed={track.mute} aria-label={`Mute ${track.name}`} title="Mute" onclick={() => edit(() => { track.mute = !track.mute; })}>M</button>
    <button class="theme-control sq-1" class:active={track.solo} type="button" aria-pressed={track.solo} disabled={isMaster} aria-label={`Solo ${track.name}`} title={isMaster ? "The master is always heard" : "Solo (Alt-click: only this)"} onclick={event => toggleSolo(track, event)}>S</button>
  </div>

  <div class="theme-toolbar">
    {#if !isMaster}
      <button class="icon-button theme-control" class:active={track.out} type="button" aria-pressed={track.out} aria-label={`${track.name} to master`} title="To master" onclick={() => edit(() => { track.out = !track.out; })}><iconify-icon icon="mdi:arrow-right-circle-outline"></iconify-icon></button>
      {#if receiver && receiver.id !== track.id}
        <div class="joined-control knob-cell sq-1" role="presentation" class:blocked title={blocked ?? undefined} onpointerdown={explain}>
          <Knob spec={SEND_SPEC} value={sendAmount(track, receiver.id)} label={`Send ${track.name} to ${receiver.name}`} disabled={Boolean(blocked)} onbegin={beginGesture} onend={endGesture} onchange={value => setSend(track, receiver.id, value)} />
        </div>
      {:else}
        <span class="joined-control bar-readout sq-1 sends" title="Sends"><iconify-icon icon="mdi:call-split"></iconify-icon>{track.sends.length}</span>
      {/if}
    {/if}
    <span class="joined-control bar-readout peak" class:sq-1={!isMaster} class:sq-3={isMaster} data-peak={track.id} role="status" aria-label={`Peak of ${track.name}`}>-inf</span>
  </div>
</div>

<style>
  .strip { width: var(--strip-width); flex: none; display: flex; flex-direction: column; margin-left: calc(-1 * var(--line-width)); background: var(--panel); position: relative; }
  .strip:first-child { margin-left: var(--zero); }
  .stripe { height: var(--swatch-height); background: var(--strip-color); flex: none; box-shadow: inset var(--line-width) var(--zero) var(--line), inset calc(-1 * var(--line-width)) var(--zero) var(--line); }
  .head .name { flex: 1; min-width: var(--zero); justify-content: flex-start; padding: var(--zero) var(--text-inset); }
  .head .name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .block { position: relative; margin-top: calc(-1 * var(--line-width)); box-shadow: inset var(--line-width) var(--zero) var(--line), inset calc(-1 * var(--line-width)) var(--zero) var(--line), inset var(--zero) calc(-1 * var(--line-width)) var(--line); }  /* side and bottom lines, like a bar's; the top line is the bar above's */
  .inserts { flex: none; display: flex; flex-direction: column; }
  .slots { height: calc(var(--insert-rows) * var(--row-height)); overflow-y: auto; scrollbar-width: none; background: repeating-linear-gradient(to bottom, transparent var(--zero) calc(var(--row-height) - var(--line-width)), var(--line) calc(var(--row-height) - var(--line-width)) var(--row-height)); background-attachment: local; }  /* empty slots read as slots: a line under every row */
  .slot { display: flex; height: var(--row-height); }
  .slot button { border: var(--zero); background: none; color: var(--text); cursor: pointer; padding: var(--zero); display: flex; align-items: center; min-width: var(--zero); }
  .dot { width: var(--row-height); flex: none; justify-content: center; }
  .dot::before { content: ""; width: var(--space-small); height: var(--space-small); border: var(--line-width) solid var(--muted); border-radius: var(--full); }
  .dot.on::before { background: var(--accent); border-color: var(--accent); }
  .effect { flex: 1; padding: var(--zero) var(--space-small) var(--zero) var(--zero); text-align: left; }
  .effect span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .effect.off { color: var(--muted); }
  .slot button:hover { background: var(--hover); }
  .slot button:focus { outline: none; background: var(--selection); }
  .add { height: var(--row-height); box-shadow: inset var(--zero) var(--line-width) var(--line); }
  .add :global(.searchable-dropdown), .add :global(.dd) { height: var(--full); }
  .add :global(.dd-trigger) { height: var(--full); min-height: var(--zero); border: var(--zero); background: transparent; color: var(--muted); padding: var(--zero) var(--space-small); font-size: var(--font-size-small); }
  .add :global(.dd-trigger:hover) { background: var(--hover); color: var(--text); }
  .add-label { text-transform: uppercase; flex: 1; text-align: left; }
  .fader-block { flex: 1; min-height: var(--strip-fader-min); display: grid; grid-template-columns: 2fr 1fr; }
  .fader-cell { position: relative; }
  .meter-cell { position: relative; box-shadow: inset var(--line-width) var(--zero) var(--line); }
  .meter { --meter-pad: calc(var(--toolbar-height) / 4); position: absolute; inset: calc(var(--toolbar-height) / 4) var(--meter-pad); display: flex; gap: var(--line-width); }  /* the meter spans the fader's travel */
  .chan { flex: 1; position: relative; background: var(--background); box-shadow: inset 0 0 0 var(--line-width) var(--line); overflow: hidden; --v: 0; --h: 0; }
  .fill { position: absolute; inset: var(--line-width); background: linear-gradient(to top, var(--accent) var(--clip-at), var(--meter-clip) var(--clip-at)); clip-path: inset(calc((1 - var(--v)) * 100%) var(--zero) var(--zero) var(--zero)); }
  .hold { position: absolute; left: var(--line-width); right: var(--line-width); height: var(--line-width); bottom: calc(var(--h) * (var(--full) - 2 * var(--line-width)) + var(--line-width)); background: var(--text); }
  .chan:global([data-clip]) .hold { background: var(--meter-clip); }
  .knob-cell { display: grid; place-items: center; }
  .knob-cell.blocked { cursor: not-allowed; }
  .peak { color: var(--text); }
  .sends { gap: var(--space-small); }
  .peak:global([data-clip]) { color: var(--meter-clip); }
</style>
