<!--
  The two bars on top of the timeline. Playback bar: previous, play, next, the loop choice (all frames or one tag), the playback
  rate and the frame count. Frame bar: new, duplicate and delete frame, the duration of the selected frames, tags, onion skin.
  Every control stays in place; the ones that cannot act now are dimmed and disabled.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {run, isEnabled} from "../lib/commands.js";
  import {ui, refs} from "../lib/app.svelte.js";
  import {selectedFrames, formatFps, nominalFps, MIN_FRAME_MS} from "../lib/playback.js";

  let {ed} = $props();
  const doc = $derived(ed.doc);
  const targets = $derived(selectedFrames(ed.frameRange, ed.frame));  // the frames the frame bar acts on
  const loopItems = $derived([{value: null, label: "All frames"}, ...doc.tags.map(tag => ({value: tag.id, label: tag.name}))]);
  const rateText = $derived(formatFps(ed.playing && ui.playbackFps != null ? ui.playbackFps : nominalFps(ed.frameObj.duration)));
  const frameText = $derived(`${ed.frame + 1} / ${doc.frames.length}`);

  /** Command. Set the duration of the selected frames from the field; a value that is not a whole number of milliseconds is reported and the field goes back. */
  function setDuration(event) {
    const input = event.currentTarget, ms = Number(input.value);
    if (!Number.isInteger(ms) || ms < MIN_FRAME_MS) {
      ed.say(`Duration is a whole number of milliseconds, at least ${MIN_FRAME_MS}`);
      input.value = ed.frameObj.duration;
      return;
    }
    if (targets.every(i => doc.frames[i].duration === ms)) return;
    doc.setDuration(targets, ms);
  }

  /** Command. Add a tag over the selected frames and open the tag dialog on it, to name it. */
  function addTag() {
    refs.dialogs.tags.open(doc.addTag(targets[0], targets.at(-1)));
  }

  /** Command. Set how many frames the onion skin shows before or after the current one (whole number, 0 or more). */
  function setOnion(side, event) {
    const input = event.currentTarget, count = Number(input.value);
    if (!Number.isInteger(count) || count < 0) {
      ed.say("Onion skin frames are a whole number, 0 or more");
      input.value = ed.onion[side];
      return;
    }
    ed.onion[side] = count;
  }
</script>

<div class="theme-toolbar" aria-label="Playback">
  <button class="icon-button theme-control" type="button" aria-label="Previous frame" title="Previous (,)" onclick={() => run("prevFrame")}><iconify-icon icon="mdi:skip-previous"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={ed.playing} type="button" aria-label="Play" title="Play (P)" aria-pressed={ed.playing} onclick={() => run("play")}><iconify-icon icon={ed.playing ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Next frame" title="Next (.)" onclick={() => run("nextFrame")}><iconify-icon icon="mdi:skip-next"></iconify-icon></button>
  <span class="bar-label joined-control sq-2">Loop</span>
  <div class="bar-slot sq-4"><Dropdown items={loopItems} bind:value={ed.loopTag} ariaLabel="Loop" /></div>
  <div class="bar-fill"></div>
  <span class="joined-control bar-readout sq-2" role="status" aria-label="Playback rate">{rateText} fps</span>
  <span class="joined-control bar-readout sq-2" role="status" aria-label="Frame">{frameText}</span>
</div>
<div class="theme-toolbar" aria-label="Frames">
  <button class="icon-button theme-control" type="button" aria-label="New frame" title="New frame (N)" onclick={() => run("newFrame")}><iconify-icon icon="mdi:plus-box-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Duplicate frame" title="Duplicate (Shift+N)" onclick={() => run("duplicateFrame")}><iconify-icon icon="mdi:content-duplicate"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete frame" title="Delete" disabled={!isEnabled("deleteFrame")} onclick={() => run("deleteFrame")}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
  <label class="joined-control bar-input sq-3"><span>Ms</span><input type="number" min={MIN_FRAME_MS} aria-label="Frame duration in milliseconds" value={ed.frameObj.duration} onchange={setDuration} /></label>
  <button class="icon-button theme-control" type="button" aria-label="Add tag" title="Tag these frames" onclick={addTag}><iconify-icon icon="mdi:tag-plus-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Tags" title="Edit tags" onclick={() => refs.dialogs.tags.open()}><iconify-icon icon="mdi:tag-multiple-outline"></iconify-icon></button>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" class:active={ed.onion.enabled} type="button" aria-label="Onion skin" title="Onion skin (Shift+O)" aria-pressed={ed.onion.enabled} onclick={() => run("onion")}><iconify-icon icon="mdi:layers-triple-outline"></iconify-icon></button>
  <label class="joined-control bar-input sq-3" class:off={!ed.onion.enabled}><span>Before</span><input type="number" min="0" aria-label="Onion skin frames before" disabled={!ed.onion.enabled} value={ed.onion.before} onchange={event => setOnion("before", event)} /></label>
  <label class="joined-control bar-input sq-3" class:off={!ed.onion.enabled}><span>After</span><input type="number" min="0" aria-label="Onion skin frames after" disabled={!ed.onion.enabled} value={ed.onion.after} onchange={event => setOnion("after", event)} /></label>
</div>

<style>
  .bar-input.off > * { opacity: var(--disabled-ink); }  /* dimmed, not the label's borders */
</style>
