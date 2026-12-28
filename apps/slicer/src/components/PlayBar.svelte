<!--
  Playback bar (Preview view): play / pause the print as an animation, restart, speed, and the move scrubber of the current layer.
  The playhead is `store.preview.head`, a segment index; playing advances the print clock at `speed` times real time.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import Slider from "./Slider.svelte";
  import {store} from "../store/store.svelte.js";
  import {headAtTime, timeAtHead} from "../lib/preview.js";

  const SPEEDS = [1, 10, 60, 300, 1000, 3000].map(value => ({value, label: `${value}×`}));
  const MS = 1000;
  const parsed = $derived(store.slice.parsed);
  const head = $derived(parsed ? Math.min(parsed.n, store.preview.head) : 0);
  const layer = $derived(parsed ? parsed.layer[Math.min(parsed.n - 1, Math.floor(head))] : 0);
  const first = $derived(parsed ? parsed.layerFirstSeg[layer] : 0);
  const last = $derived(parsed ? parsed.layerFirstSeg[layer + 1] : 1);
  const clock = $derived(parsed ? timeAtHead(parsed, head) : 0);

  $effect(() => {  // the animation: advance the print clock each frame while playing
    if (!store.preview.playing || !parsed) return;
    let frame, previous = performance.now();
    const step = now => {
      const dt = (now - previous) / MS;
      previous = now;
      const next = headAtTime(parsed, timeAtHead(parsed, Math.min(parsed.n, store.preview.head)) + dt * store.preview.speed);
      store.preview.head = next;
      if (next >= parsed.n) { store.preview.playing = false; return; }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  });

  /** Command. Play or pause; playing from the end starts over. */
  function toggle() {
    if (!parsed) return;
    if (!store.preview.playing && head >= parsed.n) store.preview.head = 0;
    store.preview.playing = !store.preview.playing;
  }
</script>

<div class="theme-toolbar" aria-label="Playback bar">
  <button class="icon-button theme-control" type="button" aria-label={store.preview.playing ? "Pause" : "Play"} title={store.preview.playing ? "Pause (Space)" : "Play (Space)"} disabled={!parsed} onclick={toggle}><iconify-icon icon={store.preview.playing ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Restart" title="Restart" disabled={!parsed} onclick={() => { store.preview.head = 0; }}><iconify-icon icon="mdi:skip-previous"></iconify-icon></button>
  <div class="bar-slot sq-3"><Dropdown items={SPEEDS} value={store.preview.speed} ariaLabel="Playback speed" up onchange={value => store.preview.speed = value} /></div>
  <div class="scrub joined-control">{#if parsed}<Slider value={head} min={first} max={last} step={0.01} label="Moves in this layer" valueText={`Move ${Math.floor(head - first)} of ${last - first}`} onchange={value => { store.preview.head = value; }} />{/if}</div>
  <span class="joined-control bar-readout" use:squares={{min: 5}} role="status" aria-label="Playhead">{parsed ? `${Math.floor(head - first)} / ${last - first} · ${clock.toFixed(0)}s` : "–"}</span>
</div>

<style>
  .scrub { flex: 1; min-width: var(--zero); overflow: hidden; }
</style>
