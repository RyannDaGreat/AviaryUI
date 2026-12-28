<!--
  Viewer: the program monitor. Renders the project at the playhead with the WebGL compositor, shows an on-canvas
  transform gizmo for the selected layer (drag to move, corners to scale, the top knob to rotate; click a layer to
  select it), safe-area guides, a scrub strip and the transport bar.
-->
<script>
  import {onMount} from "svelte";
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {app, commit, preview, cancelPreview, setStatus} from "../store.svelte.js";
  import {toggle, step, seek, projectEnd} from "../player.svelte.js";
  import {Compositor} from "../engine/renderer.js";
  import {pool} from "../engine/media.js";
  import {audio} from "../engine/audio.js";
  import {viewerState} from "./viewerState.svelte.js";
  import {registerGroup} from "../commands.svelte.js";
  import {compositeOrder, clipAt, timecode} from "../model/project.js";
  import {layerTransform, layerPoint, layerUV} from "../model/geometry.js";
  import {isAnimated, setKey, valueAt} from "../model/anim.js";

  const ZOOMS = [{value: 0, label: "Fit"}, {value: 0.25, label: "25%"}, {value: 0.5, label: "50%"}, {value: 1, label: "100%"}, {value: 2, label: "200%"}];
  const QUALITIES = [{value: 1, label: "Full"}, {value: 0.5, label: "Half"}, {value: 0.25, label: "Quarter"}];
  const SAFE_ACTION = 0.93, SAFE_TITLE = 0.9;  // broadcast action-safe and title-safe areas, as fractions of the frame
  const HANDLE_SCREEN_PX = 9;  // gizmo handle size on screen, whatever the zoom
  const ROTATE_KNOB_SCREEN_PX = 22;  // distance of the rotation knob above the layer's top edge, on screen
  const METER_FLOOR_DB = -60;  // the level meter's bottom: quieter than this reads as silence
  const METER_HZ = 20;  // level meter refresh rate while playing

  let zoom = $state(0), quality = $state(1), safeAreas = $state(false), gizmo = $state(true);
  let stageWidth = $state(0), stageHeight = $state(0), canvas, pending = 0, drag = null;
  let levels = $state([0, 0]);

  const project = $derived(app.project);
  const fitScale = $derived(stageWidth && stageHeight ? Math.min(stageWidth / project.width, stageHeight / project.height) : 0);
  const displayScale = $derived(zoom || fitScale);  // CSS pixels per project pixel
  const cssWidth = $derived(Math.round(project.width * displayScale));
  const cssHeight = $derived(Math.round(project.height * displayScale));
  const duration = $derived(projectEnd());

  /** Pure function. Output pixel size: display size × device pixels × quality, never above the project's own size (more pixels than the export would be wasted work). */
  const outputSize = (width, height, ratio, q) => [Math.max(1, Math.min(project.width, Math.round(width * ratio * q))), Math.max(1, Math.min(project.height, Math.round(height * ratio * q)))];

  onMount(() => {
    const compositor = new Compositor(canvas);
    viewerState.compositor = compositor;
    schedule();
    const meter = setInterval(() => { if (app.playing) levels = audio.level(); else if (levels[0] || levels[1]) levels = [0, 0]; }, 1000 / METER_HZ);
    return () => { cancelAnimationFrame(pending); clearInterval(meter); compositor.dispose(); viewerState.compositor = null; };
  });

  $effect(() => {  // redraw whenever anything the picture depends on changes
    void [app.time, app.version, app.project, app.playing, pool.version, cssWidth, cssHeight, quality];
    schedule();
  });

  onMount(() => registerGroup("Viewer", [
    ...ZOOMS.map(({value, label}) => ({id: `viewer-zoom-${value}`, label: `Zoom ${label}`, icon: "mdi:magnify", state: () => zoom === value ? "Active" : undefined, run: () => { zoom = value; }})),
    ...QUALITIES.map(({value, label}) => ({id: `viewer-quality-${value}`, label: `Preview quality ${label}`, icon: "mdi:image-size-select-large", state: () => quality === value ? "Active" : undefined, run: () => { quality = value; }})),
    {id: "viewer-safe-areas", label: "Safe areas", icon: "mdi:border-inside", state: () => safeAreas, run: () => { safeAreas = !safeAreas; }},
    {id: "viewer-gizmo", label: "Transform handles", icon: "mdi:vector-square", state: () => gizmo, run: () => { gizmo = !gizmo; }},
  ]));

  /** Command. Draws one frame on the next animation frame (several changes in one frame draw once). */
  function schedule() {
    if (pending || !canvas) return;
    pending = requestAnimationFrame(draw);
  }

  /** Command. Syncs video elements to the playhead and renders the frame. */
  function draw() {
    pending = 0;
    const compositor = viewerState.compositor;
    if (!compositor || !cssWidth) return;
    const [width, height] = outputSize(cssWidth, cssHeight, devicePixelRatio, quality);
    if (canvas.width !== width || canvas.height !== height) compositor.setSize(width, height);
    try {
      pool.syncPlayback(app.project, app.time, app.playing);
      compositor.render(app.project, app.time, {frameFor: (clip, media, t) => pool.frameFor(clip, media, t)});
    } catch (error) {
      console.error(error);
      setStatus(`Render failed: ${error.message}`);
    }
    viewerState.frameVersion += 1;
  }

  // ---- Gizmo -------------------------------------------------------------------------------------------------------

  /** Query. The visible layer clips at the playhead, topmost first. */
  function layersAtPlayhead() {
    return compositeOrder(project).reverse().map(track => clipAt(project, track.id, app.time)).filter(clip => clip && clip.kind !== "adjustment");
  }

  const selected = $derived(app.project.clips[app.selection[0]]);
  const selectedTrack = $derived(selected && project.tracks.find(track => track.id === selected.trackId));
  const showGizmo = $derived(gizmo && displayScale > 0 && selected && selectedTrack?.kind === "video" && selected.kind !== "adjustment" && selected.start <= app.time && app.time < selected.start + selected.duration);
  const layer = $derived(showGizmo ? layerTransform(project, selected, project.media[selected.mediaId] ?? null, app.time - selected.start) : null);
  const corners = $derived(layer ? [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => layerPoint(layer, u, v)) : []);
  const knobGap = $derived(ROTATE_KNOB_SCREEN_PX / displayScale);
  const knob = $derived(layer ? (() => { const [x, y] = layerPoint(layer, 0.5, 0); return [x + Math.sin(layer.angle) * knobGap, y - Math.cos(layer.angle) * knobGap]; })() : null);
  const topMid = $derived(layer ? layerPoint(layer, 0.5, 0) : null);
  const handle = $derived(HANDLE_SCREEN_PX / displayScale);

  /** Query. Pointer position in project pixels. */
  function projectPoint(event) {
    const box = canvas.getBoundingClientRect();
    return [(event.clientX - box.left) / displayScale, (event.clientY - box.top) / displayScale];
  }

  /**
   * Pure function. Writes a value into an animated parameter: a new key at t if it is keyframed, else the static value.
   *
   * @param {*} param
   * @param {number} t
   * @param {number} value
   * @returns {*}
   *
   * @example writeParam(3, 1, 5) // 5
   * @example writeParam({keys: [{t: 0, v: 0, ease: "linear"}]}, 1, 5).keys.length // 2
   */
  const writeParam = (param, t, value) => isAnimated(param) ? setKey(param, t, value) : value;

  /** Command. Starts a gizmo drag: move, scale or rotate. Clicking empty canvas selects the topmost layer under the pointer. */
  function pointerdown(event, mode) {
    if (event.button !== 0) return;
    const [px, py] = projectPoint(event);
    if (mode === "pick") {
      const hit = layersAtPlayhead().find(clip => {
        const [u, v] = layerUV(layerTransform(project, clip, project.media[clip.mediaId] ?? null, app.time - clip.start), px, py);
        return u >= 0 && u <= 1 && v >= 0 && v <= 1;
      });
      app.selection = hit ? [hit.id] : [];
      if (!hit) return;
      mode = "move";
    }
    const clip = app.project.clips[app.selection[0]];
    const t = app.time - clip.start;
    const start = layerTransform(project, clip, project.media[clip.mediaId] ?? null, t);
    drag = {mode, clipId: clip.id, t, px, py, x: valueAt(clip.transform.x, t), y: valueAt(clip.transform.y, t), scale: start.scale, angle: start.angle, cx: start.cx, cy: start.cy};
    event.currentTarget.setPointerCapture(event.pointerId);
    event.stopPropagation();
  }

  /** Command. Applies the gizmo drag as a transient edit (Shift: move along one axis, scale and rotate in steps). */
  function pointermove(event) {
    if (!drag) return;
    drag.moved = true;
    const [px, py] = projectPoint(event);
    const {mode, clipId, t} = drag;
    preview(draft => {
      const transform = draft.clips[clipId].transform;
      if (mode === "move") {
        let dx = px - drag.px, dy = py - drag.py;
        if (event.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        transform.x = writeParam(transform.x, t, Math.round(drag.x + dx));
        transform.y = writeParam(transform.y, t, Math.round(drag.y + dy));
      } else if (mode === "scale") {
        const ratio = Math.hypot(px - drag.cx, py - drag.cy) / Math.max(1e-6, Math.hypot(drag.px - drag.cx, drag.py - drag.cy));
        const SCALE_STEP = 0.05;  // Shift snaps scale to 5 % steps
        let scale = drag.scale * ratio;
        if (event.shiftKey) scale = Math.round(scale / SCALE_STEP) * SCALE_STEP;
        transform.scale = writeParam(transform.scale, t, Number(scale.toFixed(4)));
      } else {
        const ANGLE_STEP = 15;  // Shift snaps rotation to 15° steps
        const a0 = Math.atan2(drag.py - drag.cy, drag.px - drag.cx), a1 = Math.atan2(py - drag.cy, px - drag.cx);
        let degrees = (drag.angle + a1 - a0) * 180 / Math.PI;
        if (event.shiftKey) degrees = Math.round(degrees / ANGLE_STEP) * ANGLE_STEP;
        transform.rotation = writeParam(transform.rotation, t, Number(degrees.toFixed(2)));
      }
    });
  }

  /** Command. Ends the gizmo drag as one undo step (a click that never moved only selects: no undo step). */
  function pointerup() {
    if (!drag) return;
    const label = {move: "Move layer", scale: "Scale layer", rotate: "Rotate layer"}[drag.mode];
    const {moved} = drag;
    drag = null;
    if (moved) commit(label, () => {});
  }

  /** Command. Escape cancels a gizmo drag. */
  function keydown(event) {
    if (event.key === "Escape" && drag) { drag = null; cancelPreview(); event.stopPropagation(); }
  }

  // ---- Scrub strip -------------------------------------------------------------------------------------------------

  let scrubbing = false;
  /** Command. Seeks from a pointer position on the scrub strip. */
  function scrubTo(event) {
    const box = event.currentTarget.getBoundingClientRect();
    seek((event.clientX - box.left) / box.width * duration);
  }

  /** Pure function. A peak level (0..1) as a meter fraction on a dB scale. @example meterFraction(1) // 1 */
  const meterFraction = level => level > 0 ? Math.max(0, 1 - (20 * Math.log10(level)) / METER_FLOOR_DB) : 0;
</script>

<svelte:window onkeydown={keydown} />

<section class="pane viewer" aria-label="Viewer">
  <div class="theme-toolbar" aria-label="Viewer bar">
    <span class="bar-label joined-control" use:squares={{min: 2}}>Zoom</span>
    <div class="bar-slot sq-3"><Dropdown items={ZOOMS} value={zoom} ariaLabel="Viewer zoom" onchange={value => zoom = value} /></div>
    <span class="bar-label joined-control" use:squares={{min: 2}}>Preview</span>
    <div class="bar-slot sq-3"><Dropdown items={QUALITIES} value={quality} ariaLabel="Preview quality" onchange={value => quality = value} /></div>
    <div class="bar-fill"></div>
    <span class="bar-readout joined-control" use:squares={{min: 4}}>{project.width}×{project.height} · {project.fps} fps</span>
    <button class="icon-button theme-control" class:on={safeAreas} type="button" aria-pressed={safeAreas} aria-label="Safe areas" onclick={() => safeAreas = !safeAreas}><iconify-icon icon="mdi:border-inside"></iconify-icon></button>
    <button class="icon-button theme-control" class:on={gizmo} type="button" aria-pressed={gizmo} aria-label="Transform handles" onclick={() => gizmo = !gizmo}><iconify-icon icon="mdi:vector-square"></iconify-icon></button>
  </div>
  <div class="stage" class:scroll={zoom > 0}>
    <div class="fit-box" bind:clientWidth={stageWidth} bind:clientHeight={stageHeight}></div>  <!-- the area Fit fills: the stage less a margin, so the gizmo's handles stay reachable at the frame's edges -->
    <div class="frame" style:width="{cssWidth}px" style:height="{cssHeight}px">
      <canvas bind:this={canvas} style:width="{cssWidth}px" style:height="{cssHeight}px" aria-label="Program monitor"></canvas>
      <!-- svelte-ignore a11y_no_static_element_interactions (pointer-only canvas tools; every action also exists in the inspector) -->
      <svg class="overlay" viewBox="0 0 {project.width} {project.height}" style:--handle="{handle}px"
        onpointerdown={event => pointerdown(event, "pick")} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup}>
        {#if safeAreas}
          {#each [SAFE_ACTION, SAFE_TITLE] as fraction}
            <rect class="safe" x={project.width * (1 - fraction) / 2} y={project.height * (1 - fraction) / 2} width={project.width * fraction} height={project.height * fraction} />
          {/each}
          <path class="safe" d="M {project.width / 2 - handle * 2} {project.height / 2} h {handle * 4} M {project.width / 2} {project.height / 2 - handle * 2} v {handle * 4}" />
        {/if}
        {#if layer}
          <polygon class="outline move" points={corners.map(point => point.join(",")).join(" ")} onpointerdown={event => pointerdown(event, "move")} />
          <line class="outline" x1={topMid[0]} y1={topMid[1]} x2={knob[0]} y2={knob[1]} />
          <circle class="handle rotate" cx={knob[0]} cy={knob[1]} r={handle / 2 + 1 / displayScale} onpointerdown={event => pointerdown(event, "rotate")} />
          {#each corners as [x, y]}
            <rect class="handle scale" x={x - handle / 2} y={y - handle / 2} width={handle} height={handle} onpointerdown={event => pointerdown(event, "scale")} />
          {/each}
          <path class="outline" d="M {layer.cx - handle} {layer.cy} h {handle * 2} M {layer.cx} {layer.cy - handle} v {handle * 2}" />
        {/if}
      </svg>
    </div>
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions (the slider role is on the strip; arrow keys step frames globally) -->
  <div class="scrub" role="slider" tabindex="-1" aria-label="Scrub" aria-valuemin="0" aria-valuemax={duration} aria-valuenow={app.time}
    onpointerdown={event => { scrubbing = true; event.currentTarget.setPointerCapture(event.pointerId); scrubTo(event); }}
    onpointermove={event => { if (scrubbing) scrubTo(event); }} onpointerup={() => { scrubbing = false; }}>
    <div class="scrub-fill" style:width="{Math.min(100, app.time / duration * 100)}%"></div>
    <div class="scrub-head" style:left="{Math.min(100, app.time / duration * 100)}%"></div>
  </div>
  <div class="theme-toolbar transport" aria-label="Transport">
    <button class="icon-button theme-control" type="button" aria-label="Go to start" title="Start (Home)" onclick={() => seek(0)}><iconify-icon icon="mdi:skip-previous"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Previous frame" title="Back one frame (Left)" onclick={() => step(-1)}><iconify-icon icon="mdi:step-backward"></iconify-icon></button>
    <button class="icon-button theme-control play" type="button" aria-label={app.playing ? "Pause" : "Play"} title={app.playing ? "Pause (Space)" : "Play (Space)"} onclick={toggle}><iconify-icon icon={app.playing ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Next frame" title="Forward one frame (Right)" onclick={() => step(1)}><iconify-icon icon="mdi:step-forward"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Go to end" title="End (End)" onclick={() => seek(projectEnd())}><iconify-icon icon="mdi:skip-next"></iconify-icon></button>
    <button class="icon-button theme-control" class:on={app.loop} type="button" aria-pressed={app.loop} aria-label="Loop" title="Loop (Ctrl+L)" onclick={() => app.loop = !app.loop}><iconify-icon icon="mdi:repeat"></iconify-icon></button>
    <span class="bar-readout joined-control timecode sq-4" role="timer" aria-label="Playhead timecode">{timecode(app.time, project.fps)}</span>
    <div class="bar-fill"></div>
    <span class="bar-readout joined-control sq-4" aria-label="Duration">{timecode(duration, project.fps)}</span>
    <div class="meter joined-control sq-2" role="meter" aria-label="Output level" aria-valuemin="0" aria-valuemax="1" aria-valuenow={Math.max(...levels)}>
      {#each levels as level}<span class="meter-bar"><span class="meter-fill" style:height="{meterFraction(level) * 100}%"></span></span>{/each}
    </div>
  </div>
</section>

<style>
  .viewer {
    --scrub-height: calc(var(--toolbar-height) / 4);  /* a quarter square: a thin strip that still takes a click */
    --scrub-head-width: calc(var(--line-width) * 2);
    --gizmo-stroke: calc(var(--line-width) * 1.5);
    --fit-margin: calc(var(--toolbar-height) * 3 / 4);  /* room around a fitted frame for the gizmo's corner and rotation handles */
    --meter-gap: calc(var(--space-small) / 2);
    --meter-low: #3fbf7f; --meter-high: #f0c75e; --meter-clip: #ff5a4f;  /* green to amber to red, the usual meter scale */
  }
  .fit-box { position: absolute; inset: var(--fit-margin); pointer-events: none; visibility: hidden; }
  .stage { position: relative; flex: 1; min-height: var(--zero); display: grid; place-items: center; background: var(--viewer-backdrop); overflow: hidden; margin-top: calc(-1 * var(--line-width)); border-top: var(--line-width) solid var(--line); }
  .stage.scroll { overflow: auto; place-items: start; }
  .frame { position: relative; }
  canvas { display: block; background: var(--canvas); }
  .overlay { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); overflow: visible; }
  .outline { fill: none; stroke: var(--accent); stroke-width: var(--gizmo-stroke); vector-effect: non-scaling-stroke; pointer-events: none; }
  .outline.move { fill: transparent; pointer-events: all; cursor: move; }
  .handle { fill: var(--panel); stroke: var(--accent); stroke-width: var(--gizmo-stroke); vector-effect: non-scaling-stroke; }
  .handle.scale { cursor: nwse-resize; }
  .handle.rotate { cursor: grab; }
  .safe { fill: none; stroke: var(--muted); stroke-dasharray: 4 4; stroke-width: var(--line-width); vector-effect: non-scaling-stroke; pointer-events: none; }
  .scrub { position: relative; height: var(--scrub-height); flex: none; background: var(--panel); cursor: pointer; touch-action: none; border-top: var(--line-width) solid var(--line); }
  .scrub-fill { position: absolute; inset: var(--zero) auto var(--zero) var(--zero); background: color-mix(in srgb, var(--accent) 35%, transparent); pointer-events: none; }
  .scrub-head { position: absolute; top: var(--zero); bottom: var(--zero); width: var(--scrub-head-width); margin-left: calc(var(--scrub-head-width) / -2); background: var(--playhead); pointer-events: none; }
  .transport { margin-top: var(--zero); }
  .timecode { color: var(--text); }
  .meter { display: flex; gap: var(--meter-gap); padding: var(--space-small); align-items: stretch; }
  .meter-bar { flex: 1; position: relative; background: var(--canvas); }
  .meter-fill { position: absolute; left: var(--zero); right: var(--zero); bottom: var(--zero); background: linear-gradient(to top, var(--meter-low) 60%, var(--meter-high) 85%, var(--meter-clip)); background-size: var(--full) calc(var(--toolbar-height) - 2 * var(--space-small)); background-position: bottom; }
</style>
