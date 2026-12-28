<!--
  Timeline: the bottom pane of the Cut page. A bar (view switch, tools, edit commands, playhead timecode, zoom), then
  either the keyframe graph editor or the tracks: a ruler over the lanes, a header column with each track's switches,
  and HorizontalViewport's navigator below as the overview and horizontal scroll bar. The horizontal axis is virtual
  (view.svelte.js: scale and scroll), so only clips intersecting the visible range exist in the DOM and no element is
  wider than the view; the rows scroll vertically with their headers. Library drags (README "Drag and drop") and OS file
  drops land here.
-->
<script>
  import {onMount, untrack} from "svelte";
  import HorizontalViewport from "../../../aviary/svelte/HorizontalViewport.svelte";
  import {squares} from "../../../aviary/bar/squares.js";
  import GraphEditor from "../GraphEditor.svelte";
  import {app, setStatus} from "../../store.svelte.js";
  import * as actions from "../../actions.js";
  import {importFiles} from "../../io/commands.js";
  import {timecode, snapToFrame, clipAt, STILL_DURATION} from "../../model/project.js";
  import {snapCandidates, snapRange, withLinked} from "../../model/edit.js";
  import {RECIPES} from "../../engine/music.js";
  import {effectSpec} from "../../engine/effects.js";
  import {transitionSpec, DEFAULT_TRANSITION_DURATION} from "../../engine/transitions.js";
  import {view, currentWorld, revealTime} from "./view.svelte.js";
  import {setGeometry, pressEmpty, timeAtClient, bladeTime, SNAP_PIXELS} from "./gestures.js";
  import {rowLayout, clipsByTrack, visibleClips, clipBox, clipTone, pixelX, visibleRange} from "./layout.js";
  import Clip from "./Clip.svelte";
  import Ruler from "./Ruler.svelte";
  import Overview from "./Overview.svelte";
  import TrackHeader from "./TrackHeader.svelte";

  const PAYLOAD_TYPE = "application/x-pmotion";  // README "Drag and drop"
  const CLIP_PAYLOADS = new Set(["media", "generator", "title", "solid", "adjustment", "music"]);
  const DEFAULT_ROW_SQUARES = 2;  // a new row is two squares tall: the header bar plus room for a filmstrip or waveform

  let stepPx = $state(0), headerWidth = $state(0), rulerHeight = $state(0), scrollTop = $state(0), trailing = $state(0);
  let scroller = $state(), stack = $state();
  let dragPayload = null;  // the library payload being dragged (read at dragstart: dragover cannot read data)

  const project = $derived(app.project);
  const layout = $derived(rowLayout(project.tracks, view.heights, DEFAULT_ROW_SQUARES * stepPx));
  const byTrack = $derived(clipsByTrack(project));
  const range = $derived(visibleRange(view.scale, view.scrollLeft, view.viewportWidth));
  const selected = $derived(new Set(app.selection));
  const shown = $derived(new Map(project.tracks.map(track => [track.id, visibleClips(byTrack.get(track.id) ?? [], ...range)
    .map(clip => ({clip, box: clipBox(clip.start, clip.start + clip.duration, view.scale, view.scrollLeft, view.viewportWidth)}))
    .filter(entry => entry.box)])));
  const playheadX = $derived(pixelX(app.time, view.scale, view.scrollLeft));
  const labelHeight = $derived(Math.round(stepPx / 2));
  const graph = $derived(app.timelineView === "graph");  // the track tools disable (in place) while the graph editor shows

  /** Query. Track id under a client point, or null. */
  function trackAt(clientX, clientY) {
    if (!scroller) return null;
    const top = scroller.getBoundingClientRect().top - scroller.scrollTop;
    return layout.rows.find(row => clientY >= top + row.top && clientY < top + row.top + row.height)?.id ?? null;
  }

  /** Query. Client-y span of every track row. */
  function trackRows() {
    const top = scroller.getBoundingClientRect().top - scroller.scrollTop;
    return new Map(layout.rows.map(row => [row.id, [top + row.top, top + row.top + row.height]]));
  }

  setGeometry({
    laneLeft: () => scroller.getBoundingClientRect().left + headerWidth,
    laneWidth: () => view.viewportWidth,
    trackAt, trackRows,
  });

  /** Command. Runs a command, showing its error in the status line and the console instead of losing it. */
  async function run(command, ...args) {
    try { await command(...args); }
    catch (error) { console.error(error); setStatus(error.message); }
  }

  /** Query. Track kind a clip payload lands on. */
  function payloadKind(payload) {
    if (payload.kind === "music") return "audio";
    if (payload.kind !== "media") return "video";
    const kind = project.media[payload.mediaId]?.kind;
    return kind === "audio" || kind === "music" ? "audio" : "video";
  }

  /** Query. Seconds a dropped payload lasts (as actions.addFromPayload places it). */
  function payloadDuration(payload) {
    if (payload.kind === "music") return RECIPES.find(recipe => recipe.id === payload.recipe)?.defaultDuration ?? STILL_DURATION;
    if (payload.kind === "media") return project.media[payload.mediaId]?.duration ?? STILL_DURATION;
    return STILL_DURATION;
  }

  /** Query. Colour family of a payload's clip. */
  function payloadTone(payload) {
    if (payload.kind === "media") return clipTone(project, {kind: "media", mediaId: payload.mediaId});
    if (payload.kind === "music") return "audio";
    return payload.kind;
  }

  /**
   * Query. Where a library drag would land: a clip payload's track (the hovered one when its kind fits, else the first
   * of its kind, as addFromPayload does), its start (on a frame, snapped by its head or tail) and length; for effects
   * and transitions, the clip under the pointer.
   */
  function dropTarget(payload, event) {
    if (!payload) return null;
    const under = trackAt(event.clientX, event.clientY);
    const t = Math.max(0, snapToFrame(timeAtClient(event.clientX), project.fps));
    if (CLIP_PAYLOADS.has(payload.kind)) {
      const kind = payloadKind(payload);
      const fits = project.tracks.find(track => track.id === under && track.kind === kind);
      const trackId = fits?.id ?? project.tracks.find(track => track.kind === kind)?.id;
      const duration = payloadDuration(payload);
      const shift = app.snapping ? snapRange(t, t + duration, snapCandidates(project, [], app.time), SNAP_PIXELS / view.scale).shift : 0;
      return {kind: "clip", trackId, t: Math.max(0, t + shift), duration, tone: payloadTone(payload)};
    }
    const clip = under && clipAt(project, under, timeAtClient(event.clientX));
    if (!clip) return {kind: "none", label: payload.kind === "effect" ? "Drop on a clip" : "Drop on a clip's head"};
    const label = payload.kind === "effect" ? effectSpec(payload.type).name : transitionSpec(payload.type)?.name ?? payload.type;
    return {kind: "clip-target", clipId: clip.id, trackId: clip.trackId, transition: payload.kind === "transition", label};
  }

  /** Command. Shows where a drag over the lanes would land. */
  function dragover(event) {
    const types = [...event.dataTransfer.types];
    const files = types.includes("Files");
    if (!files && !types.includes(PAYLOAD_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    view.drop = files ? {kind: "files"} : dropTarget(dragPayload, event);
  }

  /** Command. Clears the drop indicator when the drag leaves the lanes. */
  function dragleave(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) view.drop = null;
  }

  /** Command. Places a dropped payload, applies an effect or transition, or imports dropped files. */
  function drop(event) {
    event.preventDefault();
    event.stopPropagation();  // handled here: no other drop target imports these files again
    const target = view.drop;
    view.drop = null;
    if (event.dataTransfer.files.length) { run(importFiles, [...event.dataTransfer.files]); return; }
    const payload = JSON.parse(event.dataTransfer.getData(PAYLOAD_TYPE) || "null") ?? dragPayload;
    dragPayload = null;
    if (!payload) return;
    const placed = target ?? dropTarget(payload, event);
    if (placed?.kind === "clip") run(actions.addFromPayload, payload, placed.trackId, placed.t);
    else if (placed?.kind === "clip-target" && payload.kind === "effect") run(actions.addEffect, placed.clipId, payload.type);
    else if (placed?.kind === "clip-target") run(actions.setTransition, placed.clipId, payload.type);
    else setStatus(placed?.label ?? "Nothing to drop here");
  }

  /** Query. A drop indicator's box in the stack (ruler-relative pixels), or null when its track scrolled away. */
  function dropBox(target) {
    const row = layout.rows.find(entry => entry.id === target.trackId);
    if (!row) return null;
    const top = rulerHeight + row.top - scrollTop;
    if (target.kind === "clip") {
      const x0 = pixelX(target.t, view.scale, view.scrollLeft), x1 = pixelX(target.t + target.duration, view.scale, view.scrollLeft);
      return {left: x0, width: x1 - x0 + 1, top, height: row.height + 1};
    }
    const clip = project.clips[target.clipId];
    const end = target.transition ? clip.start + Math.min(DEFAULT_TRANSITION_DURATION, clip.duration) : clip.start + clip.duration;
    const x0 = pixelX(clip.start, view.scale, view.scrollLeft), x1 = pixelX(end, view.scale, view.scrollLeft);
    return {left: x0, width: x1 - x0 + 1, top, height: row.height + 1};
  }

  /** Query. The marquee in stack pixels. */
  function marqueeBox(marquee) {
    const rect = stack.getBoundingClientRect();
    return {left: marquee.left - rect.left - headerWidth, top: marquee.top - rect.top, width: marquee.width, height: marquee.height};
  }

  /**
   * Command. Shows where the blade would cut while the blade tool hovers a clip: a line over that clip's row and the
   * rows of the linked clips it cuts with it (the blade cuts only those, never the whole timeline).
   */
  function hoverLanes(event) {
    const trackId = app.tool === "blade" ? trackAt(event.clientX, event.clientY) : null;
    const t = trackId ? bladeTime(event.clientX) : 0;
    const clip = trackId && clipAt(project, trackId, timeAtClient(event.clientX));
    if (!clip) { view.bladeLine = null; return; }
    const cut = withLinked(project, [clip.id]).map(id => project.clips[id]).filter(other => other.start < t && t < other.start + other.duration);
    view.bladeLine = {t, trackIds: cut.map(other => other.trackId)};
  }

  /** Query. Stack-relative top and height of the visible part of a track's row (below the ruler), or null. */
  function rowBox(trackId) {
    const row = layout.rows.find(entry => entry.id === trackId);
    if (!row) return null;
    const top = rulerHeight + row.top - scrollTop, visibleTop = Math.max(rulerHeight, top);
    const height = top + row.height - visibleTop;
    return height > 0 ? {top: visibleTop, height} : null;
  }

  /** Command. Measures the vertical scroll bar, which the horizontal axis must not count as lane width. */
  function measureScrollbar() {
    if (scroller) trailing = scroller.offsetWidth - scroller.clientWidth;
  }

  // Follow the playhead: when it leaves the view (playback, frame steps, jumps), scroll a page so it shows again.
  $effect(() => {
    const t = app.time;
    if (view.scrubbing || !view.viewportWidth) return;
    untrack(() => revealTime(t));
  });

  $effect(() => {
    layout.total;
    view.viewportWidth;
    measureScrollbar();
  });

  onMount(() => {
    const takePayload = event => {
      const data = event.dataTransfer?.getData(PAYLOAD_TYPE);
      dragPayload = data ? JSON.parse(data) : null;
    };
    const endDrag = () => { dragPayload = null; view.drop = null; };
    const themes = new MutationObserver(() => { view.themeVersion += 1; });
    themes.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    addEventListener("dragstart", takePayload);
    addEventListener("dragend", endDrag);
    return () => {
      themes.disconnect();
      removeEventListener("dragstart", takePayload);
      removeEventListener("dragend", endDrag);
    };
  });
</script>

<svelte:window onresize={measureScrollbar} />

<section class="pane timeline" aria-label="Timeline">
  <div class="probe" bind:clientWidth={stepPx}></div>
  <div class="theme-toolbar" aria-label="Timeline bar">
    <button class="theme-control theme-tab" class:active={app.timelineView === "tracks"} use:squares={{min: 2}} type="button" aria-pressed={app.timelineView === "tracks"} onclick={() => app.timelineView = "tracks"}>Tracks</button>
    <button class="theme-control theme-tab" class:active={app.timelineView === "graph"} use:squares={{min: 2}} type="button" aria-pressed={app.timelineView === "graph"} title="Keyframe graph" onclick={() => app.timelineView = "graph"}>Graph</button>
    <button class="icon-button theme-control" class:on={app.tool === "select"} type="button" aria-pressed={app.tool === "select"} aria-label="Select" title="Select (V)" disabled={graph} onclick={() => app.tool = "select"}><iconify-icon icon="mdi:cursor-default"></iconify-icon></button>
    <button class="icon-button theme-control" class:on={app.tool === "blade"} type="button" aria-pressed={app.tool === "blade"} aria-label="Blade" title="Blade (B)" disabled={graph} onclick={() => app.tool = "blade"}><iconify-icon icon="mdi:box-cutter"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Split" title="Split (S)" onclick={() => run(actions.splitAtPlayhead)}><iconify-icon icon="mdi:scissors-cutting"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Ripple delete" title="Ripple delete (Shift+Del)" disabled={!app.selection.length} onclick={() => run(actions.rippleDeleteSelection)}><iconify-icon icon="mdi:delete-sweep-outline"></iconify-icon></button>
    <button class="icon-button theme-control" class:on={app.snapping} type="button" aria-pressed={app.snapping} aria-label="Snapping" title="Snapping (N)" disabled={graph} onclick={() => app.snapping = !app.snapping}><iconify-icon icon="mdi:magnet"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Add marker" title="Add marker (M)" onclick={() => run(actions.addMarker)}><iconify-icon icon="mdi:bookmark-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Add video track" disabled={graph} onclick={() => run(actions.addTrack, "video")}><iconify-icon icon="mdi:video-plus-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Add audio track" disabled={graph} onclick={() => run(actions.addTrack, "audio")}><iconify-icon icon="mdi:music-note-plus"></iconify-icon></button>
    <div class="bar-fill"></div>
    <span class="bar-readout joined-control timecode sq-4" role="timer" aria-label="Playhead timecode">{timecode(app.time, project.fps)}</span>
    <button class="icon-button theme-control" type="button" aria-label="Zoom out" title="Zoom out (-)" disabled={graph} onclick={() => run(actions.zoomTimeline, 0.5)}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Zoom in" title="Zoom in (=)" disabled={graph} onclick={() => run(actions.zoomTimeline, 2)}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Zoom to fit" title="Fit (\)" disabled={graph} onclick={() => run(actions.zoomTimeline, 0)}><iconify-icon icon="mdi:arrow-expand-horizontal"></iconify-icon></button>
  </div>

  {#if app.timelineView === "graph"}
    <div class="graph"><GraphEditor /></div>
  {:else}
    <div class="tracks">
      <HorizontalViewport contentWidth={currentWorld()} bind:scale={view.scale} bind:scrollLeft={view.scrollLeft} gutter={headerWidth} {trailing}
        onchange={state => view.viewportWidth = state.viewportWidth}>
        {#snippet overview()}<Overview />{/snippet}
        {#snippet children()}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="stack" bind:this={stack} ondragover={dragover} ondragleave={dragleave} ondrop={drop}>
            <div class="ruler-row" bind:clientHeight={rulerHeight} style:grid-template-columns="var(--header-width) 1fr {trailing}px">
              <div class="corner" bind:offsetWidth={headerWidth}></div>  <!-- offsetWidth: with its right line, where the lanes begin -->
              <Ruler width={view.viewportWidth} />
              <div class="corner-end"></div>
            </div>
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="scroller" bind:this={scroller} onscroll={() => scrollTop = scroller.scrollTop}
              onpointermove={hoverLanes} onpointerleave={() => view.bladeLine = null}>
              {#each project.tracks as track, index (track.id)}
                {@const row = layout.rows[index]}
                <div class="row" class:dim={track.hidden || track.muted} class:locked={track.locked} style:height="{row.height}px">
                  <TrackHeader {track} height={row.height} minimum={stepPx} />
                  <!-- svelte-ignore a11y_no_static_element_interactions -->
                  <div class="lane" class:target={view.trackId === track.id} onpointerdown={event => pressEmpty(event, track.id)}>
                    {#each shown.get(track.id) ?? [] as {clip, box} (clip.id)}
                      <Clip {clip} {box} tone={clipTone(project, clip)} selected={selected.has(clip.id)} audio={track.kind === "audio"} locked={track.locked} {labelHeight} />
                    {/each}
                  </div>
                </div>
              {/each}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="row filler" onpointerdown={event => pressEmpty(event, null)}>
                <div class="header-rest"></div><div class="lane"></div>
              </div>
            </div>

            <div class="overlay" style:right="{trailing}px">
              {#if view.drop?.kind === "clip" || view.drop?.kind === "clip-target"}
                {@const box = dropBox(view.drop)}
                {#if box}
                  <div class="drop tone-{view.drop.tone ?? 'target'}" class:target={view.drop.kind === "clip-target"} style:left="{box.left}px" style:top="{box.top}px" style:width="{box.width}px" style:height="{box.height}px">
                    <span>{view.drop.label ?? timecode(view.drop.t, project.fps)}</span>
                  </div>
                {/if}
              {:else if view.drop?.kind === "files" || view.drop?.kind === "none"}
                <div class="drop-note" class:refused={view.drop.kind === "none"}><span>{view.drop.kind === "files" ? "Drop to import" : view.drop.label}</span></div>
              {/if}
              {#if view.marquee}
                {@const box = marqueeBox(view.marquee)}
                <div class="marquee" style:left="{box.left}px" style:top="{box.top}px" style:width="{box.width}px" style:height="{box.height}px"></div>
              {/if}
              {#if view.snapLine !== null}<div class="line snap" style:left="{pixelX(view.snapLine, view.scale, view.scrollLeft)}px"></div>{/if}
              {#if view.bladeLine}
                {#each view.bladeLine.trackIds as trackId (trackId)}
                  {@const box = rowBox(trackId)}
                  {#if box}<div class="line blade" style:left="{pixelX(view.bladeLine.t, view.scale, view.scrollLeft)}px" style:top="{box.top}px" style:height="{box.height}px"></div>{/if}
                {/each}
              {/if}
              {#if playheadX >= 0 && playheadX <= view.viewportWidth}<div class="line playhead" style:left="{playheadX}px"></div>{/if}
            </div>
          </div>
        {/snippet}
      </HorizontalViewport>
    </div>
  {/if}
</section>

<style>
  .timeline {
    --header-width: calc(5 * var(--toolbar-step) + var(--line-width));  /* the track header column: a name and three switches, whole squares */
    --ruler-height: calc(2 * var(--toolbar-height) / 3);  /* two thirds of a square: a timecode line above a marker line (half a square overlapped them) */
    --lane-background: var(--background);
    --lane-target: color-mix(in srgb, var(--accent) 5%, var(--background));  /* the targeted track's lane: a hint, not a highlight */
    --marker: #3ec6c0;  /* marker flags: teal, apart from the playhead's red, the keyframes' amber and every clip colour */
    --snap-line: var(--accent);
    --blade-line: var(--text);
    --drop-fill: color-mix(in srgb, var(--accent) 22%, transparent);
    --marquee-fill: color-mix(in srgb, var(--accent) 14%, transparent);
    --dim: 0.45;  /* a hidden or muted track's clips: faded, still readable */
  }
  .probe { position: absolute; visibility: hidden; width: var(--toolbar-step); height: var(--zero); }
  .timecode { color: var(--text); }
  .graph { position: relative; flex: 1; min-height: var(--zero); }
  .tracks { flex: 1; min-height: var(--zero); }

  .stack { position: relative; display: flex; flex-direction: column; height: var(--full); }
  .ruler-row { flex: none; display: grid; height: var(--ruler-height); }
  .corner, .corner-end { background: var(--panel); }
  .corner { border-right: var(--line-width) solid var(--line); }

  .scroller { flex: 1; min-height: var(--zero); display: flex; flex-direction: column; overflow-x: hidden; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--strong-line) var(--panel); }
  .row { flex: none; display: grid; grid-template-columns: var(--header-width) minmax(var(--zero), 1fr); }
  .lane { position: relative; border-top: var(--line-width) solid var(--line); background: var(--lane-background); overflow-x: clip; touch-action: none; }  /* clips stay inside the lane sideways, but lie on the row lines above and below */
  .lane.target { background: var(--lane-target); }
  .row.dim .lane :global(.clip) { opacity: var(--dim); }
  .filler { flex: 1 0 auto; min-height: var(--ruler-height); }
  .header-rest { background: var(--panel); border-right: var(--line-width) solid var(--line); border-top: var(--line-width) solid var(--line); }

  .overlay { position: absolute; top: var(--zero); bottom: var(--zero); left: var(--header-width); overflow: hidden; pointer-events: none; z-index: 4; }
  .line { position: absolute; top: var(--zero); bottom: var(--zero); width: var(--line-width); }
  .playhead { background: var(--playhead); }
  .snap { background: var(--snap-line); }
  .blade { background: var(--blade-line); bottom: auto; }  /* one row tall: top and height come from the row */
  .drop { position: absolute; box-sizing: border-box; border: var(--line-width) solid var(--accent); background: var(--drop-fill); display: flex; align-items: flex-end; overflow: hidden; }
  .drop span, .drop-note span { padding: var(--space-small); color: var(--text); font-size: var(--font-size-small); white-space: nowrap; }
  .drop-note.refused { background: none; }  /* nothing lands here: no drop-zone tint, only the hint */
  .drop-note.refused span { background: var(--panel); border: var(--line-width) solid var(--strong-line); }
  .drop-note { position: absolute; inset: var(--ruler-height) var(--zero) var(--zero); display: grid; place-items: center; background: var(--drop-fill); }
  .marquee { position: absolute; border: var(--line-width) solid var(--accent); background: var(--marquee-fill); }
</style>
