<!--
  Controls: the bar under the stage. Left: mic, camera, screen share, background blur. Middle: raise hand, reactions,
  record. Right: panel, devices, search again, leave. Every control keeps its place and size in every state.
-->
<script>
  import {ChevronDown} from 'lucide-svelte';
  import Dropdown from '../aviary/svelte/Dropdown.svelte';
  import {call, me, REACTIONS, react, searchAgain, setBlur, toggleCamera, toggleHand, toggleMic, toggleRecording, toggleScreen} from '../lib/call.svelte.js';
  import {formatClock} from '../lib/stats.js';
  import {recordingType} from '../lib/recorder.js';
  import {ui} from '../lib/ui.svelte.js';
  import {leave} from '../lib/flow.svelte.js';

  const self = $derived(me());
  const canRecord = recordingType() !== null;
  let picked = $state();
  const reactionItems = REACTIONS.map(({icon, label}) => ({value: icon, label}));
  const panelBadge = $derived(call.unread > 0 && !(ui.panelOpen && ui.panelTab === 'chat'));
  const togglePanel = () => { ui.panelOpen = !ui.panelOpen; if (ui.panelOpen) ui.panelTab = 'chat'; };
</script>

<div class="theme-toolbar controls" role="toolbar" aria-label="Call controls">
  <button class="theme-control icon-button sq-1" class:off={!self?.mic} type="button" aria-pressed={self?.mic} aria-label="Microphone" title="Mute · M" onclick={toggleMic}>
    <iconify-icon icon={self?.mic ? 'mdi:microphone' : 'mdi:microphone-off'}></iconify-icon>
  </button>
  <button class="theme-control icon-button sq-1" class:off={!self?.cam} type="button" aria-pressed={self?.cam} aria-label="Camera" title="Camera · V" onclick={toggleCamera}>
    <iconify-icon icon={self?.cam ? 'mdi:video' : 'mdi:video-off'}></iconify-icon>
  </button>
  <button class="theme-control icon-button sq-1 optional" class:active={call.sharing} type="button" aria-pressed={call.sharing} aria-label="Share screen" title="Share · S" onclick={toggleScreen}>
    <iconify-icon icon={call.sharing ? 'mdi:monitor-off' : 'mdi:monitor-share'}></iconify-icon>
  </button>
  <button class="theme-control icon-button sq-1 optional" class:active={self?.blur} type="button" aria-pressed={self?.blur} aria-label="Blur background" title="Blur · B" onclick={() => setBlur(!self.blur)}>
    <iconify-icon icon="mdi:blur"></iconify-icon>
  </button>
  <span class="bar-fill"></span>
  <button class="theme-control icon-button sq-1" class:active={self?.hand} type="button" aria-pressed={self?.hand} aria-label="Raise hand" title="Hand · H" onclick={toggleHand}>
    <iconify-icon icon="mdi:hand-back-right"></iconify-icon>
  </button>
  <div class="bar-slot sq-3">
    <Dropdown items={reactionItems} bind:value={picked} up ariaLabel="React" onchange={icon => { picked = undefined; react(icon); }}>
      {#snippet trigger()}<iconify-icon icon="mdi:emoticon-outline"></iconify-icon><span class="dd-trigger-label">React</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
      {#snippet item(it)}<span class="reaction-row"><iconify-icon icon={it.value}></iconify-icon>{it.label}</span>{/snippet}
    </Dropdown>
  </div>
  <button class="theme-control sq-2 optional record" class:off={call.recording} type="button" aria-pressed={call.recording} aria-label="Record" title={canRecord ? 'Record · R' : 'Recording is not supported here'} disabled={!canRecord} onclick={toggleRecording}>
    <iconify-icon icon={call.recording ? 'mdi:stop-circle' : 'mdi:record-circle-outline'}></iconify-icon>{#if call.recording}<span class="clock">{formatClock(call.recordSeconds)}</span>{/if}
  </button>
  <span class="bar-fill"></span>
  <button class="theme-control icon-button sq-1" class:active={ui.panelOpen} type="button" aria-pressed={ui.panelOpen} aria-label="Chat and people" title="Panel · C" onclick={togglePanel}>
    <iconify-icon class:badge={panelBadge} icon={panelBadge ? 'mdi:message-badge' : 'mdi:message-text'}></iconify-icon>
  </button>
  <button class="theme-control icon-button sq-1 optional" type="button" aria-label="Devices" title="Devices · D" onclick={() => { ui.devicesOpen = true; }}>
    <iconify-icon icon="mdi:cog"></iconify-icon>
  </button>
  <button class="theme-control icon-button sq-1 optional" type="button" aria-label="Search again" title="Search again" onclick={searchAgain}>
    <iconify-icon icon="mdi:refresh"></iconify-icon>
  </button>
  <button class="theme-control sq-2 leave" type="button" aria-label="Leave call" title="Leave · Shift L" onclick={leave}>Leave</button>
</div>

<style>
  .off { color: var(--color-error); }
  .badge { color: var(--accent); }
  .record { font-family: var(--font-code); }
  .clock { font-size: var(--font-size-small); }
  .leave { color: var(--color-error); }
  .reaction-row { display: inline-flex; align-items: center; gap: var(--space-small); }
  .reaction-row iconify-icon { width: var(--icon-size); height: var(--icon-size); vertical-align: middle; }
  @media (max-width: 40rem) { .optional { display: none; } }  /* a phone-wide window keeps the main controls (phones cannot share a screen anyway); the command palette has the rest (a media query cannot read a token) */
</style>
