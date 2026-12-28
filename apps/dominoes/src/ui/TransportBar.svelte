<!--
  Transport bar (bottom): Start / Pause, Reset, playback speed, the fallen counter and chain time, the replay scrubber,
  the camera, and the two exports. The scrubber is always here and only works in Replay, so nothing moves between modes.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {studio} from "../studio-instance.js";
  import {SPEEDS} from "../app/constants.js";

  const CAMERAS = [{value: "free", label: "Free"}, {value: "follow", label: "Follow wave"}, {value: "top", label: "Top down"}, {value: "overview", label: "Overview"}];
  const SCRUB_STEPS = 1000;  // resolution of the scrub range input
  const startLabel = $derived(studio.mode === "replay" ? (studio.replay.playing ? "Pause" : "Play") : studio.phase === "running" ? (studio.paused ? "Resume" : "Pause") : studio.phase === "done" ? "Again" : "Start");
  const scrub = $derived(studio.replay.duration ? Math.round(studio.replay.t / studio.replay.duration * SCRUB_STEPS) : 0);
  const fmt = n => n.toLocaleString("en-US");
</script>

<div class="theme-toolbar" aria-label="Transport bar">
  <button class="theme-control bar-primary sq-3" type="button" aria-label={startLabel + " (Space)"} disabled={!studio.ready} onclick={() => studio.start()}>
    <iconify-icon icon={startLabel === "Pause" ? "mdi:pause" : "mdi:play"}></iconify-icon>{startLabel}
  </button>
  <button class="theme-control sq-3" type="button" aria-label="Reset (R)" onclick={() => studio.reset()}><iconify-icon icon="mdi:restart"></iconify-icon>Reset</button>
  <div class="bar-slot sq-3"><Dropdown items={SPEEDS} value={studio.speed} ariaLabel="Speed" onchange={value => studio.setSpeed(value)} /></div>
  <span class="joined-control bar-readout" use:squares={{min: 6}} role="status" aria-label="Tiles fallen">{fmt(studio.fallen)} / {fmt(studio.total)} fallen</span>
  <span class="joined-control bar-readout" use:squares={{min: 3}} role="status" aria-label="Chain time">{studio.chain.toFixed(1)} s</span>
  <label class="bar-field scrub" aria-label="Replay position">
    <input type="range" min="0" max={SCRUB_STEPS} value={scrub} disabled={studio.mode !== "replay"} aria-label="Replay position"
      oninput={event => studio.seek(+event.currentTarget.value / SCRUB_STEPS * studio.replay.duration)} />
  </label>
  <div class="bar-slot sq-4"><Dropdown items={CAMERAS} value={studio.cam} ariaLabel="Camera" onchange={value => studio.setCamera(value)} /></div>
  <button class="icon-button theme-control" type="button" aria-label="Save picture" onclick={() => studio.screenshot()}><iconify-icon icon="mdi:camera"></iconify-icon></button>
  <button class="icon-button theme-control" class:recording={studio.recording} type="button" aria-label="Record video" aria-pressed={studio.recording} onclick={() => studio.toggleVideo()}><iconify-icon icon="mdi:record"></iconify-icon></button>
</div>

<style>
  .scrub input { width: var(--full); accent-color: var(--accent); }
  .recording { color: var(--color-error); }
</style>
