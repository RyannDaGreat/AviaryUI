<!--
  The overview drawn inside HorizontalViewport's navigator strip, under its window: the whole project at a glance, one
  band per track, each clip a bar in its kind's colour, and the playhead.
-->
<script>
  import {app} from "../../store.svelte.js";
  import {view, currentWorld} from "./view.svelte.js";
  import {clipTone} from "./layout.js";
  import {prepare, drawOverview} from "./draw.js";

  const TONES = ["video", "audio", "title", "generator", "solid", "adjustment"];

  let canvas = $state(), width = $state(0), height = $state(0);

  $effect(() => {
    if (!canvas || !width || !height) return;
    view.themeVersion;
    const style = getComputedStyle(canvas);
    const colors = Object.fromEntries(TONES.map(tone => [tone, style.getPropertyValue(`--clip-${tone}`)]));
    const project = app.project;
    drawOverview(prepare(canvas, width, height), project, {width, height, world: currentWorld(), time: app.time}, clip => colors[clipTone(project, clip)], style.getPropertyValue("--playhead"));
  });
</script>

<div class="overview" bind:clientWidth={width} bind:clientHeight={height} aria-hidden="true"><canvas bind:this={canvas}></canvas></div>

<style>
  .overview { position: absolute; inset: var(--line-width) var(--zero) var(--zero); pointer-events: none; }  /* below the strip's top line */
  canvas { display: block; width: var(--full); height: var(--full); }
</style>
