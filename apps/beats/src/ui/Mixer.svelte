<!--
  Mixer: one strip per mixer track, master first, side by side on single lines; they scroll sideways (and up and down on a
  short dock). A button at the right end adds an insert. While this view is shown, one animation frame loop polls
  `engine.meters()` once per frame and paints every strip's stereo meter and peak readout straight into the DOM (no
  reactive state), so the layout never moves.
-->
<script>
  import MixerStrip from "./MixerStrip.svelte";
  import ParamMenu from "./ParamMenu.svelte";
  import {app} from "../state/app.svelte.js";
  import {addMixerTrack} from "../state/mixerOps.js";
  import {engine} from "../audio/engine.js";
  import {stepMeter, meterPosition, positionDb, formatDb, CLIP_LEVEL} from "./mixMath.js";
  import "./views.css";

  /** A meter at rest: nothing shown, nothing held. */
  const IDLE = {level: 0, hold: 0, holdAge: 0};
  /** Meter positions closer than this to the last painted one are not repainted (a thousandth of the meter's height). */
  const PAINT_EPSILON = 0.001;
  const CLIP_POSITION = meterPosition(CLIP_LEVEL);

  let root = $state(), menu = $state();
  const states = new Map();  // mixer track id -> {l, r} meter states

  /** Pure function. Text for a peak position on the meter ("-6.2", "+1.0", "-inf"). @example peakText(meterPosition(0.5)) // "-6.0" */
  function peakText(position) {
    const db = positionDb(position);
    return formatDb(db === -Infinity ? 0 : 10 ** (db / 20));
  }

  /** Command. Write one channel's level and hold position into its element (custom properties), when they moved. */
  function paintChannel(chan, state) {
    if (Math.abs((chan._level ?? -1) - state.level) > PAINT_EPSILON) { chan._level = state.level; chan.style.setProperty("--v", state.level); }
    if (Math.abs((chan._hold ?? -1) - state.hold) > PAINT_EPSILON) { chan._hold = state.hold; chan.style.setProperty("--h", state.hold); }
    chan.toggleAttribute("data-clip", state.hold >= CLIP_POSITION);
  }

  /** Command. One frame: poll the engine, step every meter, paint it and its peak readout. */
  function paint(peaks, seconds) {
    for (const meter of root.querySelectorAll("[data-meter]")) {
      const id = meter.dataset.meter, [peakL = 0, peakR = 0] = peaks[id] ?? [];
      const state = states.get(id) ?? {l: IDLE, r: IDLE};
      state.l = stepMeter(state.l, peakL, seconds);
      state.r = stepMeter(state.r, peakR, seconds);
      states.set(id, state);
      paintChannel(meter.children[0], state.l);
      paintChannel(meter.children[1], state.r);
      const readout = meter.closest(".strip").querySelector("[data-peak]"), hold = Math.max(state.l.hold, state.r.hold), text = peakText(hold);
      if (readout.textContent !== text) readout.textContent = text;
      readout.toggleAttribute("data-clip", hold >= CLIP_POSITION);
    }
  }

  $effect(() => {
    if (!root) return;
    let last = performance.now(), id = 0;
    const frame = now => {
      paint(engine.meters(), (now - last) / 1000);
      last = now;
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  });
</script>

<div class="mixer" bind:this={root}>
  <div class="strips">
    {#each app.project.mixer as track (track.id)}
      <MixerStrip {track} selectedId={app.mixerId} {menu} />
    {/each}
    <button class="add" type="button" aria-label="Add insert" title="Add insert" onclick={addMixerTrack}><iconify-icon icon="mdi:plus"></iconify-icon></button>
  </div>
</div>
<ParamMenu bind:this={menu} />

<style>
  .mixer { flex: 1; min-height: var(--zero); position: relative; display: flex; }
  .strips { flex: 1; min-width: var(--zero); display: flex; overflow: auto; }
  .add { flex: none; width: var(--toolbar-height); margin-left: calc(-1 * var(--line-width)); border: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); cursor: pointer; display: grid; place-items: center; align-content: start; padding-top: var(--space-large); }
  .add:hover { background: var(--hover); border-color: var(--strong-line); }
  .add:focus { outline: none; border-color: var(--strong-line); }
</style>
