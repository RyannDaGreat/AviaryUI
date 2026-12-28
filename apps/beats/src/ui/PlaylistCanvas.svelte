<!--
  Playlist clip area: one canvas for rows, grid and clips (redrawn only when something changes; the playhead is a separate
  element in Playlist.svelte), and every pointer and key interaction on clips.

  Paint tool: click on empty space paints the selected pattern, drag paints a run; drag a clip moves it (Alt copies), drag
  its right edge resizes. Select tool: drag on empty space draws a rubber band (Shift does it with any tool). Split tool:
  click cuts. Delete tool: click or drag removes. Right-click removes. Keys: Delete, Ctrl+A, Ctrl+D, S (cut at the pointer),
  arrows (nudge), Escape. Wheel scrolls, Shift+wheel scrolls sideways, Ctrl+wheel zooms about the pointer.
  Props: theme (from readPlaylistTheme), pitch (row pitch px).
-->
<script>
  import {app, edit, beginGesture, endGesture} from "../state/app.svelte.js";
  import {view} from "../state/views.svelte.js";
  import {snapTicks, zoomAbout, paintStarts, cornerRect, rectsOverlap} from "./playlistMath.js";
  import {snapTick, floorTick, STEP} from "../model/time.js";
  import {songLength} from "../model/project.js";
  import {playlistAudibility} from "../model/solo.js";
  import {drawPlaylist, clipRect} from "./playlistDraw.js";
  import {addPatternClip, removeClips, copyClips, splitClipAt} from "./playlistOps.svelte.js";

  let {theme, pitch} = $props();

  /** Pixels a press must move before it is a drag (a click still selects). */
  const DRAG_THRESHOLD = 3;
  /** Width in px of the grab zone at a clip's right end (at most a third of a short clip). */
  const EDGE_GRAB = 7;
  /** Zoom change per pixel of wheel delta for Ctrl+wheel (a wheel notch of 100 px is about a quarter step). */
  const ZOOM_PER_WHEEL_PIXEL = 0.0025;
  /** Shortest clip a resize can leave, ticks (a clip needs a length to exist). */
  const MIN_CLIP_TICKS = 1;

  let area = $state(), canvas = $state();
  let drag = null;
  let rubber = $state(null);
  let cursor = $state("default");
  let pointer = {x: 0, y: 0, inside: false};
  let frame = 0;
  const previews = new Map();

  const selected = $derived(new Set(view.selection));
  const grid = $derived(snapTicks(view.snap, app.project.timeSig));

  /** Query. Pointer position inside the clip area, px. */
  function local(event) {
    const box = area.getBoundingClientRect();
    return {x: event.clientX - box.left, y: event.clientY - box.top};
  }
  /** Pure function. Tick under an x in the clip area. */
  const tickAt = x => (x + view.scrollX) / view.zoom;
  /** Pure function. Track row under a y in the clip area. */
  const rowAt = y => Math.floor((y + view.scrollY) / pitch);
  const geometry = () => ({zoom: view.zoom, scrollX: view.scrollX, scrollY: view.scrollY, pitch});

  /** Query. The topmost clip at a point (and whether the point is on its right-edge grab zone), or null. */
  function hitClip(point) {
    const clips = app.project.clips;
    for (let index = clips.length - 1; index >= 0; index--) {
      const rect = clipRect(clips[index], geometry());
      if (point.x < rect.x || point.x > rect.x + rect.w || point.y < rect.y || point.y > rect.y + rect.h) continue;
      return {clip: clips[index], edge: point.x > rect.x + rect.w - Math.min(EDGE_GRAB, rect.w / 3)};
    }
    return null;
  }

  /** Command. Draw the scene now. */
  function draw() {
    const dpr = window.devicePixelRatio || 1, {width, height} = view.size;
    if (!canvas || !width || !height) return;
    const pixelW = Math.round(width * dpr), pixelH = Math.round(height * dpr);
    if (canvas.width !== pixelW || canvas.height !== pixelH) { canvas.width = pixelW; canvas.height = pixelH; }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPlaylist(ctx, {width, height, dpr, theme, zoom: view.zoom, scrollX: view.scrollX, scrollY: view.scrollY, pitch, heard: playlistAudibility(app.project.tracks), project: app.project, selection: selected, previews});
  }
  /** Command. Draw on the next animation frame (many changes in one frame draw once). */
  function requestDraw() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); }

  /** Command. Read everything the drawing depends on, so the effect below re-runs when any of it changes. */
  function watchScene() {
    const project = app.project;
    for (const clip of project.clips) { clip.track; clip.start; clip.length; clip.offset; clip.ref; clip.type; }
    for (const track of project.tracks) { track.mute; track.solo; track.color; }
    for (const pattern of project.patterns) {
      pattern.length; pattern.color; pattern.name;
      for (const notes of Object.values(pattern.notes)) for (const note of notes) { note.tick; note.dur; note.pitch; }
    }
    for (const automation of project.automations) { automation.color; automation.name; for (const point of automation.points) { point.tick; point.value; } }
    project.timeSig.num; project.timeSig.den; project.loop.enabled; project.loop.start; project.loop.end;
  }

  $effect(() => {
    watchScene();
    view.zoom; view.scrollX; view.scrollY; view.size.width; view.size.height; selected; theme; pitch;
    previews.clear();
    requestDraw();
  });

  $effect(() => {  // size of the clip area, and a changed pixel ratio (browser zoom resizes too)
    const watch = new ResizeObserver(([entry]) => { view.size = {width: entry.contentRect.width, height: entry.contentRect.height}; });
    watch.observe(area);
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  });

  /** Command. Scroll to a position, kept inside the song (plus a full view past its end) and the rows. */
  function scrollTo(x, y) {
    const maxX = Math.max(0, songLength(app.project) * view.zoom);
    const maxY = Math.max(0, app.project.tracks.length * pitch + 1 - view.size.height);
    view.scrollX = Math.min(maxX, Math.max(0, x));
    view.scrollY = Math.min(maxY, Math.max(0, y));
  }
  $effect(() => { scrollTo(view.scrollX, view.scrollY); });  // sizes, zoom and track count change the limits

  /** Command. Wheel: Ctrl zooms about the pointer, Shift scrolls sideways, otherwise scrolls both ways. */
  function wheel(event) {
    event.preventDefault();
    const point = local(event);
    if (event.ctrlKey) {
      const next = zoomAbout(view.zoom, view.scrollX, point.x, Math.exp(-event.deltaY * ZOOM_PER_WHEEL_PIXEL));
      view.zoom = next.zoom;
      scrollTo(next.scroll, view.scrollY);
    } else if (event.shiftKey) scrollTo(view.scrollX + (event.deltaX || event.deltaY), view.scrollY);
    else scrollTo(view.scrollX + event.deltaX, view.scrollY + event.deltaY);
  }
  /** Svelte action: wheel listener that may call preventDefault (Svelte's onwheel is passive). */
  function wheelAction(node) {
    node.addEventListener("wheel", wheel, {passive: false});
    return {destroy() { node.removeEventListener("wheel", wheel); }};
  }

  // ---- gestures ----

  /** Command. Select clips: replace, add or toggle. */
  function select(ids) { view.selection = ids; }

  /** Command. Start painting runs of the selected pattern at the pointer. */
  function startPaint(point) {
    const pattern = app.project.patterns.find(each => each.id === app.patternId);
    const track = rowAt(point.y);
    if (!pattern) { app.status = "Pick a pattern in the dock first."; return; }
    if (track < 0 || track >= app.project.tracks.length) return;
    const start = Math.max(0, floorTick(tickAt(point.x), grid));
    beginGesture();
    drag = {kind: "paint", track, start, length: pattern.length, pattern};
    paintRun(point);
  }
  /** Command. Add the copies of the pattern between the first one and the pointer that are not there yet. */
  function paintRun(point) {
    const {track, start, length, pattern} = drag;
    const taken = new Set(app.project.clips.filter(clip => clip.track === track).map(clip => clip.start));
    const added = [];
    for (const tick of paintStarts(start, length, tickAt(point.x), 0)) {
      if (!taken.has(tick)) added.push(addPatternClip(app.project, pattern, track, tick).id);
    }
    if (added.length) select(added);
  }

  /** Command. Press on a clip: select it and prepare a move or a resize. */
  function startClipDrag(hit, point, event) {
    const {clip, edge} = hit, additive = event.shiftKey || event.ctrlKey || event.metaKey;
    const isSelected = selected.has(clip.id);
    if (additive) {
      if (isSelected && event.shiftKey) { select(view.selection.filter(id => id !== clip.id)); drag = {kind: "none"}; return; }
      if (!isSelected) select([...view.selection, clip.id]);
    } else if (!isSelected) select([clip.id]);
    const ids = [...view.selection];
    const origin = new Map(app.project.clips.filter(each => ids.includes(each.id)).map(each => [each.id, {start: each.start, length: each.length, track: each.track}]));
    drag = {kind: edge ? "resize" : "move", primary: clip.id, point, ids, origin, grabTick: tickAt(point.x), grabRow: rowAt(point.y), copy: event.altKey && !edge, moved: false, collapse: !additive && isSelected};
  }

  /** Command. Begin the move or resize once the pointer has gone past the threshold; Alt-drag first copies the clips. */
  function beginDragging() {
    beginGesture();
    drag.moved = true;
    if (drag.kind === "move" && drag.copy) {
      const copies = copyClips(app.project, drag.ids, 0);
      const origin = new Map([...drag.origin].map(([id, value]) => [copies.get(id), value]));
      drag = {...drag, primary: copies.get(drag.primary), ids: [...copies.values()], origin};
      select(drag.ids);
    }
  }

  /** Command. Move the dragged clips: start snapped to the grid, rows from the pointer (kept inside the track list). */
  function moveClips(point) {
    const primary = drag.origin.get(drag.primary);
    const starts = [...drag.origin.values()].map(value => value.start), tracks = [...drag.origin.values()].map(value => value.track);
    const snapped = snapTick(primary.start + tickAt(point.x) - drag.grabTick, grid);
    const dTick = Math.max(snapped - primary.start, -Math.min(...starts));  // ticks start at 0: nothing exists before it
    const wanted = rowAt(point.y) - drag.grabRow;
    const dTrack = Math.min(app.project.tracks.length - 1 - Math.max(...tracks), Math.max(-Math.min(...tracks), wanted));  // a clip needs a row
    for (const clip of app.project.clips) {
      const origin = drag.origin.get(clip.id);
      if (origin) { clip.start = origin.start + dTick; clip.track = origin.track + dTrack; }
    }
  }

  /** Command. Resize the dragged clips by the primary clip's change of end (snapped). */
  function resizeClips(point) {
    const primary = drag.origin.get(drag.primary);
    const end = snapTick(tickAt(point.x), grid);
    const dLength = Math.max(end - primary.start, Math.max(grid, MIN_CLIP_TICKS)) - primary.length;
    for (const clip of app.project.clips) {
      const origin = drag.origin.get(clip.id);
      if (origin) clip.length = Math.max(MIN_CLIP_TICKS, origin.length + dLength);
    }
  }

  /** Command. Rubber band: select the clips that touch the rectangle (plus those selected before, with Shift). */
  function rubberTo(point) {
    const box = cornerRect({x: drag.origin.x - view.scrollX, y: drag.origin.y - view.scrollY}, point);
    rubber = box;
    const hit = app.project.clips.filter(clip => rectsOverlap(clipRect(clip, geometry()), box)).map(clip => clip.id);
    select([...new Set([...drag.base, ...hit])]);
  }

  /** Command. Remove the clips under the pointer (delete tool, also while dragging). */
  function eraseAt(point) {
    const hit = hitClip(point);
    if (hit) { removeClips(app.project, [hit.clip.id]); select(view.selection.filter(id => id !== hit.clip.id)); }
  }

  /** Command. Cut a clip at the pointer's snapped tick (one undo step). */
  function cutAt(clip, x) {
    const tick = snapTick(tickAt(x), grid);
    let right = null;
    edit(project => { right = splitClipAt(project, clip.id, tick); });
    if (right) select([clip.id, right]);
  }

  /** Command. Remove the selected clips (one undo step); close the editor if its clip went. */
  function removeSelection() {
    if (!view.selection.length) return;
    const ids = [...view.selection];
    edit(project => removeClips(project, ids));
    if (ids.includes(view.editorClipId)) view.editorClipId = null;
    select([]);
  }

  /** Command. Pointer press: pick what the tool and the target mean. */
  function down(event) {
    area.focus({preventScroll: true});
    const point = local(event), hit = hitClip(point);
    if (event.button === 2) {
      if (hit) { view.selection.includes(hit.clip.id) ? removeSelection() : (select([hit.clip.id]), removeSelection()); }
      return;
    }
    if (event.button !== 0) return;
    event.preventDefault();
    area.setPointerCapture(event.pointerId);
    if (view.tool === "delete") { beginGesture(); drag = {kind: "erase"}; eraseAt(point); return; }
    if (view.tool === "split") { drag = {kind: "none"}; if (hit) cutAt(hit.clip, point.x); return; }
    if (hit) { startClipDrag(hit, point, event); return; }
    if (view.tool === "select" || event.shiftKey) {
      drag = {kind: "rubber", origin: {x: point.x + view.scrollX, y: point.y + view.scrollY}, base: event.shiftKey ? [...view.selection] : [], moved: false};
      return;
    }
    startPaint(point);
  }

  /** Command. Pointer move: continue the drag, or set the cursor. */
  function move(event) {
    const point = local(event);
    pointer = {...point, inside: true};
    if (!drag) { cursor = cursorAt(point); return; }
    if (drag.kind === "paint") paintRun(point);
    else if (drag.kind === "erase") eraseAt(point);
    else if (drag.kind === "rubber") { if (drag.moved || Math.hypot(point.x - (drag.origin.x - view.scrollX), point.y - (drag.origin.y - view.scrollY)) > DRAG_THRESHOLD) { drag.moved = true; rubberTo(point); } }
    else if (drag.kind === "move" || drag.kind === "resize") {
      if (!drag.moved && Math.hypot(point.x - drag.point.x, point.y - drag.point.y) < DRAG_THRESHOLD) return;
      if (!drag.moved) beginDragging();
      drag.kind === "move" ? moveClips(point) : resizeClips(point);
    }
  }

  /** Command. Pointer release: end the gesture; a press without movement on a selected clip selects just that one. */
  function up() {
    if (!drag) return;
    const finished = drag;
    drag = null;
    rubber = null;
    if (finished.kind === "rubber" && !finished.moved && !finished.base.length) select([]);
    if (finished.kind === "move" || finished.kind === "resize") {
      if (finished.moved) endGesture();
      else if (finished.collapse) select([finished.primary]);
    } else if (finished.kind === "paint" || finished.kind === "erase") endGesture();
  }

  /** Query. The cursor for a point: resize at a clip's right end, grab on a clip, a tool cursor on empty space. */
  function cursorAt(point) {
    const hit = hitClip(point);
    if (view.tool === "delete") return "not-allowed";
    if (view.tool === "split") return hit ? "col-resize" : "default";
    if (hit) return hit.edge ? "ew-resize" : "grab";
    return view.tool === "paint" ? "crosshair" : "default";
  }

  /** Command. Double-click a clip: a pattern opens in the piano roll, an automation in the editor under the playlist. */
  function open(event) {
    const hit = hitClip(local(event));
    if (!hit) return;
    if (hit.clip.type === "pattern") { app.patternId = hit.clip.ref; app.dock = "piano"; }
    else view.editorClipId = hit.clip.id;
  }

  /** Command. Copy the selected clips to the right of the selection, on the same rows (Ctrl+D). */
  function duplicateSelection() {
    const chosen = app.project.clips.filter(clip => selected.has(clip.id));
    if (!chosen.length) return;
    const span = Math.max(...chosen.map(clip => clip.start + clip.length)) - Math.min(...chosen.map(clip => clip.start));
    let copies;
    edit(project => { copies = copyClips(project, [...view.selection], span); });
    select([...copies.values()]);
  }

  /** Command. Move the selection by a step (arrows): sideways by the snap grid, up or down by a row. */
  function nudge(dTick, dTrack) {
    const chosen = app.project.clips.filter(clip => selected.has(clip.id));
    if (!chosen.length) return;
    const tracks = app.project.tracks.length;
    if (chosen.some(clip => clip.start + dTick < 0 || clip.track + dTrack < 0 || clip.track + dTrack >= tracks)) return;  // nothing exists before tick 0 or beyond the rows
    edit(() => { for (const clip of chosen) { clip.start += dTick; clip.track += dTrack; } });
  }

  /** Command. Keys while the clip area has focus. */
  function key(event) {
    const mod = event.ctrlKey || event.metaKey, step = grid > 1 ? grid : STEP;
    const handlers = {
      Delete: removeSelection, Backspace: removeSelection, Escape: () => select([]),
      ArrowLeft: () => nudge(-step, 0), ArrowRight: () => nudge(step, 0), ArrowUp: () => nudge(0, -1), ArrowDown: () => nudge(0, 1),
    };
    if (mod && event.code === "KeyA") select(app.project.clips.map(clip => clip.id));
    else if (mod && event.code === "KeyD") duplicateSelection();
    else if (!mod && !event.altKey && event.code === "KeyS" && pointer.inside && cutUnderPointer()) { /* handled: no piano note */ }
    else if (!mod && handlers[event.key]) handlers[event.key]();
    else return;
    event.preventDefault();
  }

  /** Command. Cut the clip under the pointer (or the selected ones the pointer is over) at the pointer; false when there is nothing to cut. */
  function cutUnderPointer() {
    const hit = hitClip(pointer);
    if (!hit) return false;
    cutAt(hit.clip, pointer.x);
    return true;
  }
</script>

<div class="area" bind:this={area} role="grid" aria-label="Playlist clips" tabindex="0" style:cursor={cursor}
  use:wheelAction onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onpointerleave={() => { pointer.inside = false; }}
  ondblclick={open} oncontextmenu={event => event.preventDefault()} onkeydown={key}>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
  {#if rubber}<div class="rubber" style:left={`${rubber.x}px`} style:top={`${rubber.y}px`} style:width={`${rubber.w}px`} style:height={`${rubber.h}px`}></div>{/if}
</div>

<style>
  .area { position: absolute; inset: var(--zero); overflow: hidden; outline: none; touch-action: none; background: var(--background); }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; }
  .rubber { position: absolute; border: var(--line-width) solid var(--accent); background: color-mix(in srgb, var(--accent) 15%, transparent); pointer-events: none; }
</style>
