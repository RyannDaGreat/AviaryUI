<script>
  /**
   * The multitrack area: ruler and label rows (sticky on top), one row per track (header + lane), the start screen when
   * empty, and the navigator (sticky at the bottom). Owns every pointer gesture on the lanes: select, time shift, fades,
   * envelope points; wheel zoom and pan.
   */
  import {session} from "../state.svelte.js";
  import * as act from "../actions.js";
  import * as M from "../audio/model.js";
  import {hitTest, laneStyle, envelopeValue} from "./lane.js";
  import {wheel as onWheel} from "./events.js";
  import TrackHeader from "./TrackHeader.svelte";
  import Lane from "./Lane.svelte";
  import Ruler from "./Ruler.svelte";
  import LabelRow from "./LabelRow.svelte";
  import Navigator from "./Navigator.svelte";
  import StartScreen from "./StartScreen.svelte";
  /** @type {{onexport: (trackId?: string) => void}} */
  let {onexport} = $props();

  const DRAG_THRESHOLD = 3;  // px the pointer must move before a press becomes a drag (a click stays a click)
  const WHEEL_ZOOM = 0.002;  // zoom factor per wheel delta unit: one notch (≈100) zooms by about 22%, a trackpad pinch smoothly
  const CURSORS = {point: "move", fadeIn: "ew-resize", fadeOut: "ew-resize", bar: "grab", clip: "text", empty: "text"};
  let ruler = $state(), scroller = $state(), drag = null, cursor = $state("text");

  const playheadX = $derived(session.xOf(session.playhead));

  /** Query. The track row under a client point, with lane-local coordinates. */
  function laneAt(clientX, clientY) {
    const box = document.elementFromPoint(clientX, clientY)?.closest("[data-track]");
    if (!box) return null;
    const r = box.getBoundingClientRect(), track = session.project.tracks.find(t => t.id === box.dataset.track);
    return track && {track, box, x: clientX - r.left - 1, y: clientY - r.top - 1, height: r.height - 2};  // inside the lane's one-pixel border
  }
  /** Query. Geometry hitTest needs for one lane. */
  const geometry = (lane) => {
    const style = laneStyle(lane.box);
    return {xOf: t => session.xOf(t), height: lane.height, bar: style.bar, handle: style.handle, tool: session.tool};
  };
  /** Query. Snapped timeline sample at lane x. */
  const sampleAt = x => Math.max(0, Math.round(session.tOf(x)));

  /** Command. Starts a gesture on a lane. */
  function down(event) {
    if (event.button !== 0) return;
    const lane = laneAt(event.clientX, event.clientY);
    if (!lane) return;
    event.preventDefault();
    document.activeElement?.blur();
    const hit = hitTest(lane.track, lane.x, lane.y, geometry(lane));
    const index = session.project.tracks.indexOf(lane.track);
    drag = {startX: event.clientX, startY: event.clientY, moved: false, lane, hit, index, base: session.project, t0: sampleAt(lane.x)};
    if (session.tool === "envelope" && hit.kind !== "fadeIn" && hit.kind !== "fadeOut" && hit.kind !== "bar") {
      if (hit.kind === "point" && (event.altKey || event.button === 2)) {
        act.updateTrack(lane.track.id, {envelope: lane.track.envelope.filter((_, i) => i !== hit.index)}, "Remove envelope point");
        drag = null; return;
      }
      let envelope = lane.track.envelope, pointIndex = hit.index;
      if (hit.kind !== "point") {  // a new point on the line where the pointer is
        const point = {t: drag.t0, v: envelopeValue(lane.y, geometry(lane).bar, lane.height - geometry(lane).bar)};
        envelope = [...envelope, point].sort((a, b) => a.t - b.t);
        pointIndex = envelope.indexOf(point);
        session.preview(session.project, M.withTrack(session.project, {...lane.track, envelope}));
      }
      drag = {...drag, kind: "point", pointIndex, envelope, moved: true};
    } else if (hit.kind === "fadeIn" || hit.kind === "fadeOut") drag.kind = hit.kind;
    else if (hit.kind === "bar" || (session.tool === "shift" && hit.clip)) drag.kind = "shift";
    else {
      drag.kind = "select";
      const sel = session.selection;
      if (event.shiftKey && sel.tracks.length) {  // extend the selection from its far end
        drag.anchor = Math.abs(drag.t0 - sel.start) < Math.abs(drag.t0 - sel.end) ? sel.end : sel.start;
        drag.anchorIndex = session.project.tracks.findIndex(t => sel.tracks.includes(t.id));
        selectTo(drag.t0, index);
        drag.moved = true;
      } else { drag.anchor = drag.t0; drag.anchorIndex = index; }
    }
    scroller.setPointerCapture(event.pointerId);
  }

  /** Command. Selects from the drag anchor to t, over the tracks from the anchor's row to row `index`. */
  function selectTo(t, index) {
    const [a, b] = [Math.min(drag.anchorIndex, index), Math.max(drag.anchorIndex, index)];
    session.selection = {start: Math.min(drag.anchor, t), end: Math.max(drag.anchor, t), tracks: session.project.tracks.slice(a, b + 1).map(tr => tr.id), labels: false};
    if (!session.playing) session.playhead = session.selection.start;
  }

  /** Command. Continues a gesture, or updates the hover state. */
  function move(event) {
    if (!drag) return hover(event);
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD) return;
    drag.moved = true;
    const r = drag.lane.box.getBoundingClientRect(), x = event.clientX - r.left - 1, t = sampleAt(x);
    const over = laneAt(event.clientX, event.clientY);
    const project = drag.base, track = project.tracks.find(tr => tr.id === drag.lane.track.id);
    if (drag.kind === "select") {
      const index = over ? session.project.tracks.indexOf(over.track) : drag.index;
      selectTo(t, index < 0 ? drag.index : index);
      edgeScroll(x);
    } else if (drag.kind === "shift") {
      const clip = drag.hit.clip, target = over?.track && project.tracks.find(tr => tr.id === over.track.id) || track;
      const others = target.clips.filter(c => c.id !== clip.id);
      const start = M.fitStart(others, M.clipLength(clip), Math.max(0, clip.start + (t - drag.t0)));
      if (start === null) return;
      let next = M.withTrack(project, {...track, clips: track.clips.filter(c => c.id !== clip.id)});
      const into = next.tracks.find(tr => tr.id === target.id);
      next = M.withTrack(next, {...into, clips: M.sortClips([...into.clips, {...clip, start}])});
      session.preview(project, next);
      cursor = "grabbing";
      edgeScroll(x);
    } else if (drag.kind === "fadeIn" || drag.kind === "fadeOut") {
      const clip = drag.hit.clip, length = M.clipLength(clip);
      const fade = drag.kind === "fadeIn" ? Math.min(length - clip.fadeOut, Math.max(0, t - clip.start)) : Math.min(length - clip.fadeIn, Math.max(0, M.clipEnd(clip) - t));
      session.preview(project, M.withTrack(project, {...track, clips: track.clips.map(c => c.id === clip.id ? {...c, [drag.kind]: fade} : c)}));
    } else if (drag.kind === "point") {
      const g = geometry(drag.lane), y = event.clientY - r.top - 1;
      const envelope = drag.envelope.map((p, i) => i === drag.pointIndex ? {t, v: envelopeValue(y, g.bar, drag.lane.height - g.bar)} : p);
      drag.current = envelope;
      session.preview(project, M.withTrack(project, {...track, envelope: [...envelope].sort((a, b) => a.t - b.t)}));
    }
  }

  /** Command. Ends a gesture: commits the dragged edit as one undo step, or treats a still press as a click. */
  function up(event) {
    if (!drag) return;
    const d = drag;
    drag = null;
    cursor = "text";
    if (scroller.hasPointerCapture(event.pointerId)) scroller.releasePointerCapture(event.pointerId);
    if (d.kind === "select" && !d.moved) {  // a click: cursor here, this track selected
      session.selection = {start: d.t0, end: d.t0, tracks: [d.lane.track.id], labels: false};
      session.playhead = d.t0;
      if (session.playing) { act.stop(); act.play(); }
      return;
    }
    if (d.kind === "shift" && !d.moved) { session.selection = {...session.selection, tracks: [d.lane.track.id]}; return; }
    const labels = {shift: "Move clip", fadeIn: "Fade in", fadeOut: "Fade out", point: "Envelope"};
    if (labels[d.kind]) session.finishDrag(labels[d.kind]);
  }

  /** Command. Double-click on a clip selects the whole clip. */
  function dblclick(event) {
    const lane = laneAt(event.clientX, event.clientY);
    if (!lane || session.tool === "envelope") return;
    const hit = hitTest(lane.track, lane.x, lane.y, geometry(lane));
    if (hit.clip) session.selection = {start: hit.clip.start, end: M.clipEnd(hit.clip), tracks: [lane.track.id], labels: false};
  }

  /** Command. Pointer moving without a drag: hover state and cursor. */
  function hover(event) {
    const lane = laneAt(event.clientX, event.clientY);
    if (!lane) { session.hover = null; return; }
    const hit = hitTest(lane.track, lane.x, lane.y, geometry(lane));
    const next = {trackId: lane.track.id, clipId: hit.clip?.id ?? null};
    if (session.hover?.trackId !== next.trackId || session.hover?.clipId !== next.clipId) session.hover = next;
    cursor = session.tool === "envelope" && !["fadeIn", "fadeOut", "bar"].includes(hit.kind) ? (hit.kind === "point" ? "move" : "crosshair")
      : session.tool === "shift" && hit.clip ? "grab" : CURSORS[hit.kind];
  }

  /** Command. While dragging past a lane edge, scrolls the view that way. */
  function edgeScroll(x) {
    if (x < 0) session.pan(x);
    else if (x > session.laneWidth) session.pan(x - session.laneWidth);
  }

  /** Command. Ctrl/Cmd + wheel (or a trackpad pinch) zooms about the pointer; sideways wheel or Shift + wheel pans. */
  function wheel(event) {
    const r = ruler.getBoundingClientRect(), x = event.clientX - r.left - 1;
    if (event.ctrlKey || event.metaKey) { event.preventDefault(); session.zoom(Math.exp(-event.deltaY * WHEEL_ZOOM), x); return; }
    const dx = event.deltaX || (event.shiftKey ? event.deltaY : 0);
    if (dx) { event.preventDefault(); session.pan(dx); }
  }

  /** Command. Keeps the session's lane width in step with the ruler lane. */
  function measure(node) {
    const observer = new ResizeObserver(() => {
      const first = !session.laneWidth;
      session.laneWidth = node.clientWidth;
      if (first) session.fit(); else session.setView(session.view.start, session.view.scale);
    });
    observer.observe(node);
    return {destroy: () => observer.disconnect()};
  }

  /** Command. Track height by dragging its bottom line, in whole squares. */
  function resizeTrack(event, track) {
    event.preventDefault();
    const handle = event.currentTarget, startY = event.clientY, unit = laneStyle(handle).bar * 2 - 1, base = session.project;
    handle.setPointerCapture(event.pointerId);
    const move = e => {
      const height = Math.max(1, track.height + Math.round((e.clientY - startY) / unit));
      session.preview(base, M.withTrack(base, {...track, height}));
    };
    const end = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", end); session.finishDrag("Track height"); };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
  }

  /** Command. Files dropped on the timeline are imported (audio) or opened (project). */
  function drop(event) {
    event.preventDefault();
    const files = [...event.dataTransfer.files];
    if (files.length) act.openProjectFile(files);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (pointer gestures on the canvases; every edit also has a menu item and shortcut) -->
<div class="timeline" bind:this={scroller} style:cursor onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} ondblclick={dblclick}
  use:onWheel={wheel} onpointerleave={() => { if (!drag) session.hover = null; }} ondragover={e => e.preventDefault()} ondrop={drop}>
  <div class="content">
    <div class="row sticky top">
      <div class="theme-toolbar head">
        <button class="theme-control icon-button" type="button" title="New track (Ctrl+Shift+N)" aria-label="New track" onclick={() => act.newTrack()}><iconify-icon icon="mdi:plus"></iconify-icon></button>
        <button class="theme-control icon-button" type="button" title="Import audio (Ctrl+Shift+I)" aria-label="Import audio" onclick={() => act.importAudio()}><iconify-icon icon="mdi:file-music-outline"></iconify-icon></button>
        <span class="joined-control bar-readout fill" title="Zoom">{session.view.scale >= 1 ? `${Math.round(session.view.scale)} px / smp` : `${Math.round(1 / session.view.scale).toLocaleString()} smp / px`}</span>
      </div>
      <div class="lane-box ruler" bind:this={ruler} use:measure><Ruler /></div>
    </div>
    <div class="row sticky labels">
      <div class="theme-toolbar head">
        <span class="bar-label">Labels</span>
        <span class="bar-text">{session.project.labels.length || ""}</span>
        <span class="bar-fill"></span>
        <button class="theme-control icon-button" type="button" title="Add label (Ctrl+B)" aria-label="Add label" onclick={() => act.addLabel()}><iconify-icon icon="mdi:label-outline"></iconify-icon></button>
      </div>
      <div class="lane-box"><LabelRow /></div>
    </div>
    {#each session.project.tracks as track (track.id)}
      <div class="row track" style:--rows={track.height}>
        <TrackHeader {track} onexport={onexport} />
        <div class="lane-box" data-track={track.id}><Lane {track} /></div>
        <!-- svelte-ignore a11y_no_static_element_interactions (track height is also in the track menu: Taller / Shorter) -->
        <div class="resize" onpointerdown={e => { e.stopPropagation(); resizeTrack(e, track); }}></div>
      </div>
    {/each}
    {#if !session.project.tracks.length}<StartScreen />{/if}
    <div class="row filler">
      <div class="head"></div>
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Escape also clears the selection) -->
      <div class="lane-box empty" onclick={() => session.selection = {...session.selection, tracks: []}}></div>
    </div>
    {#if session.project.tracks.length && playheadX >= 0 && playheadX <= session.laneWidth}
      <div class="playhead" class:recording={session.recording} style:--x="{playheadX}px"></div>
    {/if}
    <div class="row sticky bottom">
      <div class="theme-toolbar head">
        <button class="theme-control icon-button" type="button" title="Zoom out (Ctrl+3)" aria-label="Zoom out" onclick={() => session.zoomOut()}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
        <button class="theme-control icon-button" type="button" title="Zoom in (Ctrl+1)" aria-label="Zoom in" onclick={() => session.zoomIn()}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
        <button class="theme-control icon-button" type="button" title="Zoom to selection (Ctrl+E)" aria-label="Zoom to selection" disabled={!session.hasSelection} onclick={() => session.zoomTo(session.selection.start, session.selection.end)}><iconify-icon icon="mdi:arrow-expand-horizontal"></iconify-icon></button>
        <button class="theme-control icon-button" type="button" title="Fit project (Ctrl+F)" aria-label="Fit project" onclick={() => session.fit()}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
        <span class="bar-readout fill">{M.formatTime(Math.round(session.laneWidth / session.view.scale), session.rate)}</span>
      </div>
      <div class="lane-box"><Navigator /></div>
    </div>
  </div>
</div>

<style>
  .timeline { position: relative; height: var(--full); overflow: hidden auto; background: var(--background); touch-action: none; }
  .content { position: relative; min-height: var(--full); display: flex; flex-direction: column; }
  .row { display: flex; flex: none; position: relative; }
  .row + .row { margin-top: calc(-1 * var(--line-width)); }
  .head { width: var(--header-width); flex: none; }
  .lane-box { flex: 1; position: relative; min-width: var(--zero); margin-left: calc(-1 * var(--line-width)); border: var(--line-width) solid var(--line); background: var(--background); }
  .ruler, .labels .lane-box, .bottom .lane-box { height: var(--toolbar-height); }
  .track { height: calc(var(--rows) * var(--toolbar-step) + var(--line-width)); }
  .sticky { position: sticky; z-index: 3; background: var(--background); }  /* above the lanes and the playhead line */
  .row:has(.theme-toolbar :is(button.theme-control, .joined-control):is(:hover, :focus)) { z-index: var(--raised-bar-layer); }  /* the row of a hovered control rises above the rows around it, so all four edges of the control show (the sticky rows are stacking contexts) */
  .top { top: var(--zero); }
  .labels { top: var(--toolbar-step); }
  .bottom { bottom: var(--zero); }
  .filler { flex: 1; min-height: var(--toolbar-height); }
  .filler .lane-box { border-bottom: none; }
  .filler .head { border-right: var(--line-width) solid var(--line); margin-right: var(--zero); background: var(--panel); }
  .fill { flex: 1; justify-content: flex-end; }
  .resize { position: absolute; left: var(--zero); right: var(--zero); bottom: calc(-1 * var(--sp-handle-hit-pad)); height: calc(2 * var(--sp-handle-hit-pad)); cursor: row-resize; z-index: 2; }
  .playhead { position: absolute; top: var(--zero); bottom: var(--zero); left: calc(var(--header-width) + var(--x)); width: var(--playhead-width); margin-left: calc(var(--playhead-width) / -2); background: var(--text); pointer-events: none; z-index: 2; }
  .playhead.recording { background: var(--recording); }
</style>
