<!--
  Timeline: the animation path. A control bar (play, keyframe tools, loop, ease, length) over a track with a time ruler,
  keyframe diamonds you can drag, and a playhead you can scrub. A keyframe stores the camera and every animatable number.
-->
<script>
  import {app} from "../store.svelte.js";
  import {session, notify} from "../session.svelte.js";
  import {commit} from "../history.svelte.js";
  import {togglePlay, pause, seek, addKeyframe, addKeyframeFromView, deleteKeyframe, updateKeyframe, moveKeyframe, gotoKeyframe, endTime, cancelFly, keyFromScene} from "../actions.svelte.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {formatTime, tickStep} from "./time.js";
  import {parseNumber} from "./format.js";

  const EASE_ITEMS = [{value: "flow", label: "Flow through"}, {value: "stop", label: "Ease to rest"}];
  const FPS_ITEMS = [12, 24, 30, 48, 60].map(value => ({value, label: `${value} fps`}));
  /** Smallest gap between two ruler labels in pixels, so numbers never touch. */
  const LABEL_GAP_PX = 72;

  /** Two presses on the track this close together make a double-click. The first one already scrubbed (the view shows the animation), so the view from before it is kept for the new keyframe. */
  const DOUBLE_CLICK_MS = 500;

  let trackWidth = $state(0), track, drag = null, lengthDraft = $state(""), lengthEditing = $state(false);
  let viewBeforeScrub = null, lastScrubPress = 0;

  const duration = $derived(app.animation.duration);
  const x = t => duration > 0 ? t / duration * trackWidth : 0;
  const step = $derived(tickStep(duration, trackWidth, LABEL_GAP_PX));
  const ticks = $derived(Array.from({length: Math.floor(duration / step) + 1}, (_, i) => i * step));
  const keys = $derived(app.keyframes);
  const time = $derived(app.animation.time);

  /** Query. Time under a pointer event, clamped to the animation. */
  function timeAt(event) {
    const box = track.getBoundingClientRect();
    return Math.min(duration, Math.max(0, (event.clientX - box.left) / box.width * duration));
  }

  /** Command. Pointer down on the track: grab a keyframe if one is under it, otherwise scrub. */
  function down(event) {
    cancelFly();
    track.setPointerCapture(event.pointerId);
    const keyEl = event.target.closest("[data-key]");
    if (keyEl) {
      const index = Number(keyEl.dataset.key);
      drag = {kind: "key", index};
      gotoKeyframe(index);
    } else {
      drag = {kind: "scrub"};
      const now = performance.now();
      if (now - lastScrubPress > DOUBLE_CLICK_MS) viewBeforeScrub = keyFromScene(0);
      lastScrubPress = now;
      pause();
      seek(timeAt(event));
    }
  }

  function move(event) {
    if (!drag) return;
    const t = timeAt(event);
    if (drag.kind === "scrub") seek(t);
    else { drag.index = moveKeyframe(drag.index, t); app.animation.time = t; }
  }

  function up() {
    if (drag?.kind === "key") commit();
    drag = null;
  }

  /** Command. Double-click on empty track adds a keyframe there. */
  function dbl(event) {
    if (event.target.closest("[data-key]")) return;
    seek(timeAt(event));
    if (viewBeforeScrub) addKeyframeFromView(viewBeforeScrub); else addKeyframe();
  }

  /** Command. Arrow keys nudge the playhead by one frame; Delete removes the selected keyframe. */
  function keydown(event) {
    const frame = 1 / app.animation.fps;
    if (event.key === "ArrowLeft") { event.preventDefault(); pause(); seek(Math.max(0, time - (event.shiftKey ? 10 : 1) * frame)); }
    else if (event.key === "ArrowRight") { event.preventDefault(); pause(); seek(Math.min(duration, time + (event.shiftKey ? 10 : 1) * frame)); }
    else if ((event.key === "Delete" || event.key === "Backspace") && session.selectedKey >= 0) { event.preventDefault(); deleteKeyframe(session.selectedKey); }
  }

  /** Command. Jumps the playhead to the previous or next keyframe. */
  function jump(direction) {
    pause();
    const here = time;
    const candidates = app.keyframes.map((key, index) => ({key, index})).filter(({key}) => direction > 0 ? key.t > here + 1e-6 : key.t < here - 1e-6);
    if (!candidates.length) return;
    const pick = direction > 0 ? candidates[0] : candidates[candidates.length - 1];
    gotoKeyframe(pick.index);
  }

  /** Command. Accepts a typed length in seconds. */
  function finishLength() {
    lengthEditing = false;
    const value = parseNumber(lengthDraft);
    if (value === null || value <= 0) { notify("The animation length must be a number of seconds above zero.", true); return; }
    app.animation.duration = value;
    commit();
  }
</script>

<section class="timeline" aria-label="Animation">
  <div class="theme-toolbar" aria-label="Animation controls">
    <button class="icon-button theme-control" type="button" aria-label={app.animation.playing ? "Pause" : "Play"} aria-pressed={app.animation.playing} onclick={togglePlay}><iconify-icon icon={app.animation.playing ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Back to start" onclick={() => { pause(); seek(0); }}><iconify-icon icon="mdi:skip-backward"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Previous keyframe" onclick={() => jump(-1)}><iconify-icon icon="mdi:skip-previous"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Next keyframe" onclick={() => jump(1)}><iconify-icon icon="mdi:skip-next"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Add keyframe" onclick={addKeyframe}><iconify-icon icon="mdi:rhombus-split-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Update keyframe from view" disabled={session.selectedKey < 0} onclick={() => updateKeyframe(session.selectedKey)}><iconify-icon icon="mdi:rhombus-medium"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Delete keyframe" disabled={session.selectedKey < 0} onclick={() => deleteKeyframe(session.selectedKey)}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={app.animation.loop} type="button" aria-label="Loop" aria-pressed={app.animation.loop} onclick={() => { app.animation.loop = !app.animation.loop; commit(); }}><iconify-icon icon="mdi:repeat"></iconify-icon></button>
    <span class="joined-control bar-readout sq-4" role="status" aria-label="Time">{formatTime(time)} / {formatTime(duration)}</span>
    <div class="bar-fill"></div>
    <label class="joined-control bar-input sq-3"><span>Length</span><input bind:value={lengthDraft} inputmode="decimal" aria-label="Animation length in seconds" placeholder={String(duration)}
      onfocus={() => { lengthEditing = true; lengthDraft = String(duration); }} onblur={finishLength} onkeydown={event => { event.stopPropagation(); if (event.key === "Enter") event.target.blur(); }} /></label>
    <div class="bar-slot sq-4"><Dropdown items={EASE_ITEMS} value={app.animation.ease} ariaLabel="Motion between keyframes" onchange={value => { app.animation.ease = value; commit(); }} /></div>
    <div class="bar-slot sq-3"><Dropdown items={FPS_ITEMS} value={app.animation.fps} ariaLabel="Frames per second" onchange={value => { app.animation.fps = value; commit(); }} /></div>
  </div>

  <div class="track" bind:this={track} bind:clientWidth={trackWidth} role="slider" aria-label="Playhead and keyframes" aria-valuemin="0" aria-valuemax={duration} aria-valuenow={time} aria-valuetext={formatTime(time)} tabindex="0"
    onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} ondblclick={dbl} onkeydown={keydown}>
    <div class="ruler">
      {#each ticks as tick}
        <span class="tick" style:left="{x(tick)}px"><span class="tick-label">{formatTime(tick, step)}</span></span>
      {/each}
    </div>
    <div class="lane">
      {#each keys as key, index}
        <button class="key" class:selected={session.selectedKey === index} data-key={index} type="button" style:left="{x(key.t)}px" aria-label="Keyframe {index + 1} at {formatTime(key.t)}" tabindex="-1"></button>
      {/each}
      {#if keys.length === 0}<span class="lane-hint">Move the camera, then press K (or double-click here) to add a keyframe.</span>{/if}
    </div>
    <span class="playhead" style:left="{x(time)}px"></span>
  </div>
</section>
