<!--
  The preview pane: the animation playing at its own durations over the loop (the loop tag's frames and direction, or all frames),
  drawn at 1x, 2x or 3x with sharp pixels over the transparency checkerboard. It has its own play button; while the timeline plays,
  the preview follows the timeline's frame instead. Only the frame on show is flattened, and again only when the pixels change.
-->
<script>
  import {untrack} from "svelte";
  import {ui} from "../lib/app.svelte.js";
  import {flattenDoc} from "../lib/render.js";
  import {Player, loopRange, frameMs, tagAt, blit} from "../lib/playback.js";

  let {ed} = $props();
  const SCALES = [1, 2, 3];
  const PANE_PX = 300;  // about the pane's usable width: a freshly opened sprite starts at the largest scale that fits it
  const doc = $derived(ed.doc);

  $effect(() => {
    void ed.loadCount;
    untrack(() => { ui.previewScale = Math.max(SCALES[0], Math.min(SCALES.at(-1), Math.floor(PANE_PX / doc.width))); });
  });

  let canvas = $state();
  let playing = $state(true);  // this pane's own playing state (the timeline's is ed.playing)
  let own = $state(0);  // the frame its own player is on
  const running = $derived(ed.playing || playing);
  const following = $derived(ed.playing || !playing);
  const shown = $derived(Math.min(following ? ed.frame : own, doc.frames.length - 1));
  const tag = $derived(tagAt(doc.tags, shown, ed.loopTag));
  const readout = $derived(`${tag?.name ?? "All"} ${shown + 1}/${doc.frames.length}`);

  const player = new Player({
    range: () => loopRange(doc.frames.length, doc.tags, ed.loopTag),
    duration: index => frameMs(doc.frames, index),
    onFrame: index => { own = index; },
    onRate: () => {},  // the timeline's player reports the rate
  });
  $effect(() => {
    if (ed.playing || !playing) return;
    untrack(() => { own = ed.frame; player.start(ed.frame); });
    return () => player.stop();
  });

  /** Command. Draw the frame on show. Redraws when the frame, the pixels (doc.rev) or the layers change; the floating pixels of a move show on their own frame. */
  $effect(() => {
    doc.rev;
    const frame = doc.frames[shown], floating = ed.floating?.frameId === frame.id ? ed.floating : null;
    blit(canvas, flattenDoc(doc, frame.id, {floating}), doc.width, doc.height);
  });
</script>

<section class="panel" aria-label="Preview">
  <div class="theme-toolbar">
    <button class="icon-button theme-control" class:active={running} type="button" aria-label="Play preview" title="Play" aria-pressed={running} disabled={ed.playing} onclick={() => (playing = !playing)}><iconify-icon icon={running ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
    {#each SCALES as scale}
      <button class="icon-button theme-control" class:active={ui.previewScale === scale} type="button" aria-label={`Scale ${scale}x`} aria-pressed={ui.previewScale === scale} onclick={() => (ui.previewScale = scale)}>{scale}x</button>
    {/each}
    <span class="joined-control bar-readout fill" role="status" aria-label="Preview frame">{readout}</span>
  </div>
  <div class="panel-body stage">
    <canvas bind:this={canvas} aria-label="Animation preview" style:width={`${doc.width * ui.previewScale}px`} style:height={`${doc.height * ui.previewScale}px`}></canvas>
  </div>
</section>

<style>
  .fill { flex: 1; min-width: var(--zero); }
  .stage { display: flex; padding: var(--panel-pad); }
  canvas { margin: auto; flex: none; image-rendering: pixelated; background: conic-gradient(var(--checker-a) 25%, var(--checker-b) 0 50%, var(--checker-a) 0 75%, var(--checker-b) 0) 0 0 / var(--swatch-size) var(--swatch-size); }
</style>
