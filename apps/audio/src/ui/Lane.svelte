<script>
  /** One track's lane: a canvas repainted whenever the track, view, selection, theme or tool changes. */
  import {session} from "../state.svelte.js";
  import {spectra} from "./spectra.svelte.js";
  import {laneStyle, paintLane} from "./lane.js";
  /** @type {{track: import('../audio/types.js').Track}} */
  let {track} = $props();
  let canvas = $state(), width = $state(0), height = $state(0);

  $effect(() => {
    const dpr = devicePixelRatio;
    const o = {track, width, height, view: session.view, rate: session.rate, tool: session.tool,
      selection: {start: session.selection.start, end: session.selection.end}, selected: session.selection.tracks.includes(track.id),
      take: session.recordTake?.trackId === track.id ? session.recordTake : null, hoverClip: session.hover?.trackId === track.id ? session.hover.clipId : null};
    spectra.version; session.family; session.mode;  // repaint when a spectrogram arrives or the theme changes
    if (!canvas || !width || !height) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintLane(ctx, {...o, style: laneStyle(canvas)});
  });
</script>

<div class="lane" bind:clientWidth={width} bind:clientHeight={height} data-lane={track.id}>
  <canvas bind:this={canvas} aria-label="{track.name} waveform"></canvas>
</div>

<style>
  .lane { position: absolute; inset: var(--zero); overflow: hidden; }
  canvas { display: block; width: var(--full); height: var(--full); }
</style>
