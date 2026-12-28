<!--
  SoundDialog: master, music and effects volume as rows of ten cells, and a mute switch. Changing effects plays a coin so
  the level can be heard. Volumes are remembered by the caller through onchange.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {getVolume, setVolume, isMuted, setMuted, initAudio, sfx} from "../game/audio.js";

  /** onchange(): called after any change so the caller can save the settings */
  let {onchange} = $props();
  const BUSES = [{id: "master", label: "Master"}, {id: "music", label: "Music"}, {id: "sfx", label: "Effects"}];
  const CELLS = 10;  // a volume is set in tenths
  let modal;
  let volumes = $state({master: getVolume("master"), music: getVolume("music"), sfx: getVolume("sfx")});
  let muted = $state(isMuted());

  /** Command. Opens the dialog. */
  export function open() {
    volumes = {master: getVolume("master"), music: getVolume("music"), sfx: getVolume("sfx")}; muted = isMuted();
    modal.open();
  }

  /** Command. Sets one bus to a number of tenths (the same cell again turns it off) and plays a sample. */
  function set(bus, tenths) {
    const value = volumes[bus] === tenths / CELLS ? (tenths - 1) / CELLS : tenths / CELLS;
    volumes[bus] = value; setVolume(bus, value);
    initAudio(); sfx("coin");
    onchange?.();
  }

  /** Command. Mutes or unmutes everything. */
  function toggleMute() { muted = !muted; setMuted(muted); initAudio(); onchange?.(); }
</script>

<Modal bind:this={modal} title="Sound" class="fit" cancel="Close">
  {#each BUSES as bus}
    <div class="theme-toolbar framed">
      <span class="bar-label joined-control sq-3">{bus.label}</span>
      {#each Array.from({length: CELLS}, (_, i) => i + 1) as tenths}
        <button class="theme-control cell" class:filled={volumes[bus.id] * CELLS >= tenths} type="button" aria-label={`${bus.label} ${tenths * 10} percent`} aria-pressed={volumes[bus.id] * CELLS >= tenths} onclick={() => set(bus.id, tenths)}></button>
      {/each}
      <span class="bar-readout joined-control sq-2">{Math.round(volumes[bus.id] * 100)}</span>
    </div>
  {/each}
  {#snippet actions()}<button class="theme-control" class:active={muted} type="button" aria-pressed={muted} use:squares={{min: 3}} onclick={toggleMute}>{muted ? "Unmute" : "Mute all"}</button>{/snippet}
</Modal>

<style>
  :global(:root body) .cell { width: calc(var(--toolbar-height) / 2); padding: var(--zero); }
  :global(:root body) .cell.filled { background: var(--accent); }
</style>
