<!--
  ScoreView: the drawn score. Engraves the model with Verovio (page view or one continuous strip), pans and zooms
  (PanZoom), and turns clicks on the drawing into selection and mouse note entry. It also draws the note-input caret, the
  note preview under the mouse and the playback cursor as overlays above the pages.
-->
<script>
  import {onMount, tick, untrack} from 'svelte';
  import PanZoom from './lib/PanZoom.svelte';
  import {store} from './store.svelte.js';
  import {view} from './view.js';
  import {scoreToMusicXML} from './model/musicxml-write.js';
  import {loadEngraver, engrave} from './render/engraver.js';
  import {clefAt, voiceStarts} from './model/score.js';
  import {bottomLineIndex, fromDiatonic, pitchName} from './model/pitch.js';
  import * as act from './actions.js';
  import {cursorTarget} from './player.js';

  const FIT_MARGIN = 2 * 16;  // pixels of the pane kept empty either side when fitting the page width
  const WHEEL_ZOOM_SENSITIVITY = 0.004;  // a mouse-wheel notch zooms by about a quarter step
  const CONTINUOUS_ZOOM = 1.3;  // a strip's default magnification
  /* No zoom limits of our own (PanZoom's defaults stop at 0.01 and 1e6). The one bound: a zoom of 0 has no inverse, so
     pointer positions could not be turned back into the score. */
  const MIN_ZOOM = Number.EPSILON, MAX_ZOOM = Infinity;
  const CLICK_SLOP = 6;  // pixels around a note's box a click still selects it (a thin stem or a gap beside it is easy to miss)
  const EVENT_HIT_SLOP = 4;  // pixels left of an event a click still counts for it (mouse entry)
  const STAFF_LINES = 5;
  const EMPTY_BAR_CARET = 0.12;  // where the caret sits in a bar with no notes yet, as a share of the staff's width (past the clef and signatures)
  const CURSOR_FOLLOW_MARGIN = 0.15;  // share of the pane at either edge that triggers scrolling to follow the cursor

  let pages = $state.raw([]);
  let panzoom = $state();
  let worldEl = $state();
  let message = $state('Loading the engraver…');
  let failed = $state(false);
  let overlay = $state.raw({caret: null, cursor: null, ghost: null});
  let measureEls = [];
  let starts = new Map();  // measure index -> [{tick, left}] sorted, for the cursor
  let latest = null, frame = 0, drawnFor = null;
  let wantFit = true;

  const visibleStaves = $derived(store.partView === null ? store.score.staves.map((_, i) => i) : store.score.staves.map((s, i) => [s, i]).filter(([s]) => s.partIndex === store.partView).map(([, i]) => i));

  // ---- engraving ----
  $effect(() => {
    latest = {score: store.score, options: {view: store.view, paper: store.paper, scale: store.scale, font: store.font}, part: store.partView};
    if (!frame) frame = requestAnimationFrame(render);
  });

  /** Command. Engrave the latest score into `pages` (one frame after the last change, so fast typing engraves once per frame). */
  async function render() {
    frame = 0;
    const job = latest;
    try {
      const toolkit = await loadEngraver();
      store.engraverReady = true;
      if (job !== latest) return;
      const xml = scoreToMusicXML(job.score, job.part === null ? {} : {partIndices: [job.part]});
      const result = engrave(toolkit, xml, job.options);
      pages = result.pages;
      view.pages = result.pages;
      failed = false;
      message = '';
    } catch (error) {
      failed = true;
      message = `Could not draw the score: ${error.message}`;
      store.say(message, true);
      console.error(error);
    }
  }
  view.flush = async () => { cancelAnimationFrame(frame); frame = 0; await render(); await tick(); };

  // ---- after the pages change: lookups, selection, caret ----
  $effect(() => {
    pages;
    void worldEl;
    untrack(async () => {
      await tick();
      if (!worldEl) return;
      measureEls = [...worldEl.querySelectorAll('g.measure')];
      starts = new Map();
      drawnFor = pages;
      if (wantFit && pages.length) { wantFit = false; fit(); }
      markSelection();
      placeCaret();
    });
  });
  $effect(() => { store.selection; store.score; untrack(() => drawnFor === pages && markSelection()); });
  $effect(() => { store.caret; store.mode; store.score; pages; untrack(() => drawnFor === pages && placeCaret()); });
  $effect(() => { store.view; store.paper; wantFit = true; });
  $effect(() => { const target = store.position; if (store.playing || target >= 0) untrack(() => placeCursor()); });

  /** Command. Mark the selected events in the drawing. */
  function markSelection() {
    if (!worldEl) return;
    for (const el of worldEl.querySelectorAll('.sel')) el.classList.remove('sel');
    for (const id of store.selection.ids) {
      const event = store.index.events.get(id)?.event;
      if (!event) continue;
      for (const drawnId of event.kind === 'note' ? event.notes.map(note => note.id) : [event.id]) byId(drawnId)?.classList.add('sel');
    }
  }

  /** Query. World rectangle of an element: pixels in the unzoomed content. */
  function worldRect(el) {
    const r = el.getBoundingClientRect(), w = worldEl.getBoundingClientRect(), z = panzoom.api().viewport().zoom;
    return {left: (r.left - w.left) / z, top: (r.top - w.top) / z, width: r.width / z, height: r.height / z};
  }

  /** Query. The staff elements of a drawn bar, by global staff index. */
  function staffEl(measure, staff) {
    const at = visibleStaves.indexOf(staff);
    return at < 0 ? null : measureEls[measure]?.querySelectorAll(':scope > g.staff')[at] ?? null;
  }

  /** Query. The drawn element with an id, or null. */
  const byId = id => worldEl?.querySelector(`#${CSS.escape(id)}`) ?? null;

  /** Query. The drawing of an event: its rest, or its first note (the engraver names notes and rests, not events). */
  const eventEl = event => byId(event.kind === 'note' ? event.notes[0].id : event.id);

  /** Command. Put the input caret at its model position. */
  function placeCaret() {
    if (!worldEl || store.mode !== 'input') { overlay = {...overlay, caret: null}; return; }
    const {staff, voice, measure, tick: at} = store.caret;
    const staffNode = staffEl(measure, staff);
    if (!staffNode) { overlay = {...overlay, caret: null}; return; }
    const events = store.score.measures[measure]?.staves[staff].voices[voice] ?? [];
    const base = events.length ? events : store.score.measures[measure].staves[staff].voices[0];
    const begin = voiceStarts(base);
    const index = begin.findIndex(start => start === at);
    const node = index >= 0 ? eventEl(base[index]) : null;
    const staffBox = worldRect(staffNode.querySelector('path'));
    const lines = [...staffNode.querySelectorAll(':scope > path')].slice(0, STAFF_LINES).map(path => worldRect(path));
    const top = lines[0].top, bottom = lines.at(-1).top + lines.at(-1).height;
    const left = node ? worldRect(node).left : staffBox.left + worldRect(staffNode).width * EMPTY_BAR_CARET;
    overlay = {...overlay, caret: {left, top, height: bottom - top, voice}};
    if (!store.playing) reveal({left, top, width: 0, height: bottom - top});
  }

  /** Query. For a bar, its event positions (tick, left edge in world pixels) over all staves. */
  function positionsIn(measure) {
    if (starts.has(measure)) return starts.get(measure);
    const bar = store.score.measures[measure];
    const found = new Map();
    bar.staves.forEach((staff) => staff.voices.forEach(events => { const begin = voiceStarts(events); events.forEach((event, i) => {
      const el = eventEl(event);
      if (!el) return;
      const {left} = worldRect(el);
      if (!found.has(begin[i]) || left < found.get(begin[i])) found.set(begin[i], left);
    }); }));
    const list = [...found.entries()].sort((a, b) => a[0] - b[0]).map(([tickAt, left]) => ({tick: tickAt, left}));
    starts.set(measure, list);
    return list;
  }

  /** Command. Place the playback cursor for the current position (glides between events). */
  function placeCursor() {
    if (!worldEl || !pages.length) return;
    const target = cursorTarget(store.position);
    const measureNode = target && measureEls[target.measure];
    if (!measureNode) { overlay = {...overlay, cursor: null}; return; }
    const list = positionsIn(target.measure);
    if (!list.length) return;
    let at = list.findLastIndex(item => item.tick <= target.tick);
    at = Math.max(at, 0);
    const here = list[at], next = list[at + 1];
    const edge = worldRect(measureNode.querySelector('path')).left + worldRect(measureNode.querySelector('path')).width;
    const toX = next ? next.left : edge, toTick = next ? next.tick : target.length;
    const progress = toTick > here.tick ? Math.min(1, Math.max(0, (target.tick - here.tick) / (toTick - here.tick))) : 0;
    const system = worldRect(measureNode.closest('g.system') ?? measureNode);
    const left = here.left + (toX - here.left) * progress;
    overlay = {...overlay, cursor: {left, top: system.top, height: system.height}};
    if (store.playing) reveal({left, top: system.top, width: 0, height: system.height}, true);
  }

  /** Command. Scroll the view so a world rectangle is visible; while following playback, only when it nears an edge. */
  function reveal(rect, following = false) {
    if (!panzoom) return;
    const api = panzoom.api(), size = api.size(), vp = api.viewport();
    const left = rect.left * vp.zoom + vp.panX, right = left + rect.width * vp.zoom, top = rect.top * vp.zoom + vp.panY, bottom = top + rect.height * vp.zoom;
    const marginX = size.width * (following ? CURSOR_FOLLOW_MARGIN : 0.05), marginY = size.height * (following ? CURSOR_FOLLOW_MARGIN : 0.05);
    let {panX, panY} = vp;
    if (left < marginX) panX += marginX - left; else if (right > size.width - marginX) panX -= right - (size.width - marginX);
    if (top < marginY) panY += marginY - top; else if (bottom > size.height - marginY) panY -= bottom - (size.height - marginY);
    if (panX !== vp.panX || panY !== vp.panY) api.setViewport({zoom: vp.zoom, panX, panY});
  }
  view.reveal = reveal;
  view.rectOf = id => { const event = store.index.events.get(id)?.event; const el = event && eventEl(event); return el ? worldRect(el) : null; };

  // ---- fit, zoom, pan limits ----
  /** Command. Fit the page width (page view) or reset the strip (continuous view). */
  function fit() {
    if (!panzoom || !worldEl) return;
    const api = panzoom.api(), size = api.size();
    const zoom = store.view === 'page' ? (size.width - FIT_MARGIN) / worldEl.offsetWidth : CONTINUOUS_ZOOM;
    api.setViewport({zoom, panX: Math.max(FIT_MARGIN / 2, (size.width - worldEl.offsetWidth * zoom) / 2), panY: 0});
  }
  view.fit = fit;
  view.zoomBy = factor => { const api = panzoom.api(), {zoom, panX, panY} = api.viewport(), size = api.size(); const next = zoom * factor;
    const cx = size.width / 2, cy = size.height / 2;
    api.setViewport({zoom: next, panX: cx - (cx - panX) * factor, panY: cy - (cy - panY) * factor}); };
  view.zoomTo = value => view.zoomBy(value / panzoom.api().viewport().zoom);

  /** Pure function. Keep the content on screen: centred when smaller than the pane, else never panned past its edges. */
  function constrain(vp) {
    if (!panzoom || !worldEl) return vp;
    const size = panzoom.api().size(), width = worldEl.offsetWidth * vp.zoom, height = worldEl.offsetHeight * vp.zoom;
    const axis = (pan, content, room) => (content <= room ? (room - content) / 2 : Math.min(0, Math.max(room - content, pan)));
    return {zoom: vp.zoom, panX: axis(vp.panX, width, size.width), panY: height <= size.height ? (store.view === 'page' ? Math.min(0, vp.panY) || 0 : (size.height - height) / 2) : Math.min(0, Math.max(size.height - height, vp.panY))};
  }

  // ---- pointer: selection and mouse entry ----
  /** Query. The drawn bar under a point: the target's own bar, else the smallest bar box holding the point (a click on blank paper inside a bar hits the page, not the bar). */
  function barAt(target, x, y) {
    const own = target.closest?.('g.measure');
    if (own) return own;
    const area = r => r.width * r.height;
    const inside = measureEls.map(el => [el, el.getBoundingClientRect()]).filter(([, r]) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
    return inside.sort((a, b) => area(a[1]) - area(b[1]))[0]?.[0] ?? null;
  }

  /** Query. Which drawn bar and staff (global index) lie under a point. */
  function locate(target, clientX, clientY) {
    const bar = barAt(target, clientX, clientY);
    if (!bar) return null;
    const measure = measureEls.indexOf(bar);
    const staves = [...bar.querySelectorAll(':scope > g.staff')];
    let at = staves.findIndex(node => node.contains(target));
    if (at < 0) at = nearestStaff(staves, clientY);
    return {measure, staff: visibleStaves[at], staffNode: staves[at], bar};
  }

  /** Pure function. Index of the staff whose middle is nearest to a client y. */
  function nearestStaff(staves, clientY) {
    const mids = staves.map(node => { const r = node.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
    return mids.indexOf(mids.reduce((best, y) => (Math.abs(y - clientY) < Math.abs(best - clientY) ? y : best)));
  }

  /** Query. The pitch under a client y on a drawn staff. */
  function pitchAt(staffNode, clientY, measure, staff) {
    const lines = [...staffNode.querySelectorAll(':scope > path')].slice(0, STAFF_LINES).map(path => { const r = path.getBoundingClientRect(); return r.top + r.height / 2; });
    const half = (lines.at(-1) - lines[0]) / (STAFF_LINES - 1) / 2;
    const steps = Math.round((lines.at(-1) - clientY) / half);
    const index = bottomLineIndex(clefAt(store.score, staff, measure)) + steps;
    return {pitch: fromDiatonic(index, 0), y: lines.at(-1) - steps * half, half};
  }

  /** Query. The event of the caret's voice (or voice 1) nearest left of a client x in a bar: where mouse entry lands. */
  function eventAtX(measure, staff, clientX) {
    const voice = store.caret.voice;
    const own = store.score.measures[measure].staves[staff].voices[voice];
    const events = own.length ? own : store.score.measures[measure].staves[staff].voices[0];
    const begin = voiceStarts(events);
    let best = 0;
    events.forEach((event, i) => { const el = eventEl(event); if (el && el.getBoundingClientRect().left <= clientX + EVENT_HIT_SLOP) best = i; });
    return {tick: begin[best], event: events[best]};
  }

  /** Query. The note or rest of a drawn bar whose box is nearest a client point, within the click slop; null if none. */
  function drawnNear(bar, x, y) {
    let best = null, bestDistance = CLICK_SLOP;
    for (const el of bar.querySelectorAll('g.note, g.rest, g.mRest')) {
      const r = el.getBoundingClientRect();
      const distance = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (distance <= bestDistance) { best = el; bestDistance = distance; }
    }
    return best;
  }

  function onPointerDown(event) {
    if (event.button !== 0 || !worldEl) return;
    const where = locate(event.target, event.clientX, event.clientY);
    const precise = event.target.closest?.('g.note, g.rest, g.mRest, g.chord');
    const hit = precise ?? (store.mode !== 'input' && where ? drawnNear(where.bar, event.clientX, event.clientY) : null);
    const extend = event.shiftKey, toggle = event.ctrlKey || event.metaKey;
    if (store.mode === 'input' && where && (!hit || hit.classList.contains('rest'))) {
      const {pitch} = pitchAt(where.staffNode, event.clientY, where.measure, where.staff);
      const spot = eventAtX(where.measure, where.staff, event.clientX);
      act.mouseEnter({staff: where.staff, voice: store.caret.voice, measure: where.measure, tick: spot.tick}, pitch, event.shiftKey);
      return;
    }
    if (hit) {
      const noteNode = hit.classList.contains('chord') ? hit.querySelector('g.note') : hit;
      act.pickDrawn(noteNode.id, {extend, toggle});
    } else if (where) act.pickMeasure(where.staff, where.measure, {extend, toggle});
    else if (!extend && !toggle) act.clearSelection();
  }

  function onPointerMove(event) {
    if (store.mode !== 'input' || !worldEl || event.buttons) { if (overlay.ghost) overlay = {...overlay, ghost: null}; return; }
    const where = locate(event.target, event.clientX, event.clientY);
    if (!where) { overlay = {...overlay, ghost: null}; return; }
    const {pitch, y, half} = pitchAt(where.staffNode, event.clientY, where.measure, where.staff);
    const spot = eventAtX(where.measure, where.staff, event.clientX);
    const el = eventEl(spot.event);
    if (!el) return;
    const w = worldEl.getBoundingClientRect(), z = panzoom.api().viewport().zoom, r = el.getBoundingClientRect();
    overlay = {...overlay, ghost: {left: (r.left - w.left) / z, top: (y - w.top) / z - half / z, size: 2 * half / z, name: pitchName(pitch)}};
  }

  onMount(() => { fit(); });
  const ink = $derived(store.nightPaper ? 'night' : 'paper');
</script>

<div class="score-view" role="presentation" onpointerdown={onPointerDown} onpointermove={onPointerMove} onpointerleave={() => (overlay = {...overlay, ghost: null})}>
  <PanZoom bind:this={panzoom} {constrain} horizontalWheel={store.view === 'continuous'} zoomSensitivity={WHEEL_ZOOM_SENSITIVITY} animationDuration={0} minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} onviewport={vp => { store.zoom = vp.zoom; }}>
    {#snippet children(vp)}
      <div class="world" class:strip={store.view === 'continuous'} bind:this={worldEl} style:transform="translate({vp.panX}px, {vp.panY}px) scale({vp.zoom})">
        <div class="pages score-pages" data-ink={ink}>
          {#each pages as page, i (i)}
            <div class="page" style:width="{page.width}px" style:height="{page.height}px">{@html page.svg}</div>
          {/each}
        </div>
        {#if overlay.caret}<div class="caret" data-voice={overlay.caret.voice} style:left="{overlay.caret.left}px" style:top="{overlay.caret.top}px" style:height="{overlay.caret.height}px"></div>{/if}
        {#if overlay.cursor}<div class="cursor" style:left="{overlay.cursor.left}px" style:top="{overlay.cursor.top}px" style:height="{overlay.cursor.height}px"></div>{/if}
        {#if overlay.ghost}<div class="ghost" style:left="{overlay.ghost.left}px" style:top="{overlay.ghost.top}px" style:width="{overlay.ghost.size * 1.4}px" style:height="{overlay.ghost.size}px" title={overlay.ghost.name}></div>{/if}
      </div>
    {/snippet}
  </PanZoom>
  {#if message}<div class="notice" class:failed role="status">{message}</div>{/if}
</div>

<style>
  .score-view { position: absolute; inset: var(--zero); background: var(--canvas); overflow: hidden; }
  .world { position: absolute; left: var(--zero); top: var(--zero); transform-origin: 0 0; padding: var(--page-gap); width: max-content; }
  .pages { display: flex; flex-direction: column; gap: var(--page-gap); }
  .strip .pages { flex-direction: row; }
  .page { position: relative; flex: none; background: var(--paper); color: var(--ink); border: var(--line-width) solid var(--line); }
  .pages[data-ink='night'] .page { background: var(--panel); color: var(--text); }
  .page :global(svg) { display: block; position: absolute; inset: var(--zero); fill: currentColor; }  /* the engraver draws glyphs with no fill: they take the page's ink, and the accent when selected */
  .score-pages :global(.sel) { color: var(--accent); }
  .score-pages :global(g.note), .score-pages :global(g.rest), .score-pages :global(g.mRest) { cursor: pointer; }
  .caret { position: absolute; width: var(--caret-width); background: var(--accent); pointer-events: none; opacity: 0.85; }
  .caret[data-voice='1'] { background: var(--voice-2); }
  .caret[data-voice='2'] { background: var(--voice-3); }
  .caret[data-voice='3'] { background: var(--voice-4); }
  .cursor { position: absolute; width: var(--caret-width); background: var(--accent); pointer-events: none; opacity: 0.6; }
  .ghost { position: absolute; border-radius: 50%; background: var(--accent); opacity: 0.45; pointer-events: none; }
  .notice { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: var(--space-medium) var(--space-large); background: var(--panel); border: var(--line-width) solid var(--line); color: var(--muted); }
  .notice.failed { color: var(--color-error); border-color: var(--color-error); }
</style>
