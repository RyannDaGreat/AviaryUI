<!--
  The time ruler over the lanes: a canvas of the lane width (ticks and timecode labels adapting to the zoom, frame ticks
  when zoomed in), the project's markers (drag to move, double-click to delete, click jumps the playhead) and the
  playhead's head. A press anywhere else scrubs the playhead (gestures.pressRuler).
-->
<script>
  import {app, commit} from "../../store.svelte.js";
  import {view} from "./view.svelte.js";
  import {pixelX} from "./layout.js";
  import {prepare, drawRuler} from "./draw.js";
  import * as gestures from "./gestures.js";

  let {width} = $props();

  let canvas = $state(), height = $state(0);

  const markers = $derived((app.project.markers ?? []).map(marker => ({...marker, x: pixelX(marker.t, view.scale, view.scrollLeft)})).filter(marker => marker.x >= 0 && marker.x <= width));
  const playheadX = $derived(pixelX(app.time, view.scale, view.scrollLeft));

  $effect(() => {
    if (!canvas || !width || !height) return;
    view.themeVersion;
    const style = getComputedStyle(canvas);
    const context = prepare(canvas, width, height);
    drawRuler(context, {width, height, scale: view.scale, scrollLeft: view.scrollLeft, fps: app.project.fps}, {
      tick: style.getPropertyValue("--ruler-tick"), label: style.color, font: `${style.fontSize} ${style.fontFamily}`, inset: parseFloat(style.getPropertyValue("--ruler-inset")),
    });
  });

  /** Command. Deletes a marker. */
  function deleteMarker(id) {
    commit("Delete marker", project => { project.markers = project.markers.filter(marker => marker.id !== id); });
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="ruler" bind:clientHeight={height} onpointerdown={gestures.pressRuler}>
  <canvas bind:this={canvas}></canvas>
  {#each markers as marker (marker.id)}
    <span class="marker" style:left="{marker.x}px" title={marker.label ? null : "Marker"}
      onpointerdown={event => gestures.pressMarker(event, marker.id)}
      ondblclick={event => { event.stopPropagation(); deleteMarker(marker.id); }}>
      {#if marker.label}<span class="marker-label">{marker.label}</span>{/if}
    </span>
  {/each}
  {#if playheadX >= 0 && playheadX <= width}<span class="head" style:left="{playheadX}px"></span>{/if}
</div>

<style>
  .ruler {
    --ruler-tick: var(--strong-line);
    --ruler-inset: 3px;  /* labels sit this far right of and below their tick's top: clear of the tick, inside the strip */
    --marker-size: calc(var(--toolbar-height) / 4);  /* a marker flag: a quarter square */
    --head-width: calc(var(--toolbar-height) / 4);  /* the playhead's head: a quarter square, the same as a keyframe */
    position: relative; height: var(--full); overflow: hidden; cursor: text; background: var(--panel);
    color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); touch-action: none;
  }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); pointer-events: none; }
  .marker { position: absolute; bottom: var(--zero); width: var(--marker-size); height: var(--marker-size); transform: translateX(-50%); cursor: ew-resize; z-index: 1; }
  .marker::before { content: ""; position: absolute; inset: var(--zero); background: var(--marker); clip-path: polygon(0 0, 100% 0, 100% 60%, 50% 100%, 0 60%); }
  .marker-label { position: absolute; left: calc(var(--full) + var(--line-width)); bottom: var(--zero); padding-right: var(--line-width); color: var(--marker); background: var(--panel); white-space: nowrap; font-family: var(--font-interface); line-height: 1; }  /* on the panel colour: no ticks run through the name */
  .head { position: absolute; top: var(--zero); width: var(--head-width); height: var(--head-width); background: var(--playhead); clip-path: polygon(0 0, 100% 0, 100% 50%, 50% 100%, 0 50%); transform: translateX(calc(-50% + var(--line-width) / 2)); pointer-events: none; z-index: 2; }
</style>
