<!--
  Viewer: the desk. Every page of the document sits in one zoomable world (SvelteLib PanZoom: wheel and trackpad pinch
  zoom about the pointer, two-finger pan, touch pinch, drag pan with the hand tool). The modes are layouts of that world:
  continuous, single page, two pages, two pages with a cover; single page just limits panning to the current row.
  On the right edge the page rail shows where the view is, with marks for find hits and annotated pages.
-->
<script>
  import {untrack} from "svelte";
  import PanZoom from "../lib/sveltelib/PanZoom.svelte";
  import PageView from "./PageView.svelte";
  import CommentCard from "./CommentCard.svelte";
  import {CSS_UNITS} from "../lib/pdfjs.js";
  import {layoutPages, rowBounds, clampViewport, pageAt, displayedSize, fitZoom, pdfToPage} from "../lib/layout.js";
  import {ui} from "../lib/ui.svelte.js";

  let {doc} = $props();

  const PAGE_GAP = 20;  // world px between rows of pages
  const SPREAD_GAP = 3;  // world px between the two pages of a spread: a book's gutter
  const FIT_MARGIN = 28;  // screen px of desk kept around a fitted page
  const PAN_MARGIN = 28;  // screen px the content may be dragged past the view's edge
  const READ_LINE = 0.3;  // the page "being read" is the one under this fraction of the view's height
  const SETTLE_MS = 120;  // after the view stops moving, pages render sharp for the new zoom
  const PREFETCH = 0.8;  // pages this many view heights away from the view keep their pictures
  const FLIP_PX = 140;  // wheel travel past the end of a single page that turns the page
  const FLIP_IDLE_MS = 350;  // the travel is forgotten after the wheel rests this long
  const FLIP_COOLDOWN_MS = 500;  // after a turn the wheel does not turn again at once
  const ZOOM_STEP = 1.25;  // one zoom in / zoom out step
  const ANIMATION_MS = 240;
  const WHEEL_ZOOM_SENSITIVITY = 0.005;  // ctrl+wheel: one mouse notch (100) zooms by about 1.4; a trackpad pinch sends small deltas
  /* No zoom limits of our own (PanZoom's defaults stop at 0.01 and 1e6). The one bound: a zoom of 0 has no inverse, so pointer
     positions could not be turned back into page points. Past the canvas size limit pages render their visible part (detail). */
  const MIN_ZOOM = Number.EPSILON, MAX_ZOOM = Infinity;

  let panzoom = $state();
  let host = $state();
  let view = $state({w: 0, h: 0});
  let vp = $state({zoom: 1, panX: 0, panY: 0});
  let settled = $state({zoom: 1, panX: 0, panY: 0});
  let editing = $state(null);  // a text box being typed into: {pageKey, draft, isNew}
  let settleTimer = 0;
  let first = true;  // the first fit shows the current page from its top
  let reserved = $state(0);  // px along the bottom edge under the tools bar: the page may be scrolled or fitted above it, never under it
  let ours = false;  // true while a change of the viewport is the viewer's own (a fit), not the user's zoom

  const sizes = $derived(doc.state.pages.map(p => displayedSize(doc.sources.get(p.src).sizes[p.index], (doc.sources.get(p.src).sizes[p.index].rotate + p.rotate + doc.view.rotation) % 360, CSS_UNITS)));
  const layout = $derived(layoutPages(sizes, doc.view.mode, PAGE_GAP, SPREAD_GAP));
  const usable = $derived(Math.max(0, view.h - (ui.zen ? 0 : reserved)));  // view height above the dock
  const currentRow = $derived(layout.boxes[doc.view.page]?.row ?? 0);
  const constrainTo = $derived(doc.view.mode === "single" ? rowBounds(layout.boxes, layout.rows[currentRow] ?? []) : layout.bounds);

  /**
   * Pure function. The pages near the view, which keep their pictures.
   *
   * @param {{x, y, w, h}[]} boxes - Page boxes in world px
   * @param {{zoom, panX, panY}} v - Viewport
   * @param {{w: number, h: number}} size - View size in px
   * @returns {Set<number>}
   *
   * @example nearView([{x: 0, y: 0, w: 100, h: 100}, {x: 0, y: 5000, w: 100, h: 100}], {zoom: 1, panX: 0, panY: 0}, {w: 200, h: 200}).size // 1
   */
  function nearView(boxes, v, size) {
    const top = -v.panY / v.zoom - size.h * PREFETCH / v.zoom, bottom = (size.h - v.panY) / v.zoom + size.h * PREFETCH / v.zoom;
    const left = -v.panX / v.zoom - size.w * PREFETCH / v.zoom, right = (size.w - v.panX) / v.zoom + size.w * PREFETCH / v.zoom;
    return new Set(boxes.flatMap((b, i) => b.y + b.h >= top && b.y <= bottom && b.x + b.w >= left && b.x <= right ? [i] : []));
  }
  const near = $derived(nearView(layout.boxes, vp, view));

  /** Pure function. The viewport after a pan limit is applied: the content stays over the view. */
  const constrain = v => view.w ? clampViewport(v, constrainTo, view.w, usable, PAN_MARGIN) : v;

  /** Command. Remember a viewport, tell the document about it, and schedule the sharp render. */
  function onviewport(next) {
    vp = next;
    doc.view.zoom = next.zoom;
    if (!ours) doc.view.fit = doc.view.fit === "custom" || Math.abs(next.zoom - fitFor(doc.view.fit)) < 1e-6 ? doc.view.fit : "custom";
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => { settled = {...vp}; }, SETTLE_MS);
    if (doc.view.mode !== "single") {
      const page = pageAt(layout.boxes, (view.h * READ_LINE - next.panY) / next.zoom);
      if (page !== doc.view.page) doc.view.page = page;
    }
  }

  /** Query. The zoom a fit kind gives for the current row. @param {string} kind - "width" | "page" @returns {number} */
  function fitFor(kind) {
    const row = rowBounds(layout.boxes, layout.rows[currentRow] ?? [0]);
    return fitZoom(row, view.w, usable, kind, FIT_MARGIN);
  }

  /** Command. Move the viewport (animated or at once) without it counting as the user's own zoom. */
  function moveTo(target, animate) {
    ours = true;
    const done = () => { ours = false; };
    if (animate) { panzoom.getActions().animateTo(target); setTimeout(done, ANIMATION_MS * 1.5); } else { panzoom.getActions().setViewport(target); done(); }
  }

  /**
   * Command. Show a row of pages: at the current zoom (or the fit kind's), its top just inside the view, or centred
   * when the whole row fits.
   * @param {number} row - Row index
   * @param {{animate?: boolean, zoom?: number|null}} [options] - zoom: use this zoom instead of the current one or the fit
   */
  function showRow(row, {animate = false, zoom: given = null} = {}) {
    if (!view.w || !layout.rows[row]) return;
    const b = rowBounds(layout.boxes, layout.rows[row]);
    const zoom = given ?? (doc.view.fit === "custom" ? vp.zoom : fitFor(doc.view.fit));
    const panX = (view.w - b.w * zoom) / 2 - b.x * zoom;
    const panY = b.h * zoom + 2 * FIT_MARGIN <= usable ? (usable - b.h * zoom) / 2 - b.y * zoom : FIT_MARGIN - b.y * zoom;
    moveTo({zoom, panX, panY}, animate);
  }

  /** Command. Refit after the view or the layout changed, keeping what the reader was looking at. */
  function refit() {
    if (view.w <= 2 * FIT_MARGIN || usable <= 2 * FIT_MARGIN || !panzoom) return;  // a view not yet laid out (1 px wide) would fit to a negative zoom
    if (first) { first = false; showRow(currentRow, {zoom: doc.view.fit === "custom" ? doc.view.zoom : null}); return; }
    if (doc.view.fit === "custom") { moveTo(constrain(vp), false); return; }
    if (doc.view.mode !== "continuous") { showRow(currentRow); return; }
    const zoom = fitFor(doc.view.fit);
    const row = rowBounds(layout.boxes, layout.rows[currentRow] ?? [0]);
    const readY = (view.h * READ_LINE - vp.panY) / vp.zoom;  // the point of the document being read stays where it is on the screen
    moveTo({zoom, panX: (view.w - row.w * zoom) / 2 - row.x * zoom, panY: view.h * READ_LINE - readY * zoom}, false);
  }

  $effect(() => {  // size, mode, rotation, fit or page list changed
    void [view.w, usable, doc.view.mode, doc.view.rotation, doc.view.fit, layout];
    untrack(refit);
  });

  /**
   * Command. Go to a page (and optionally a place on it), animated.
   * @param {number} index - Page position
   * @param {{quad?: number[], animate?: boolean}} [options] - quad: a text quad in PDF points to bring into view
   */
  function goTo(index, {quad = null, animate = true} = {}) {
    const i = Math.min(Math.max(index, 0), doc.state.pages.length - 1);
    doc.view.page = i;
    const row = layout.boxes[i].row;
    if (quad) {
      const page = doc.state.pages[i], source = doc.sources.get(page.src);
      const rotation = (source.sizes[page.index].rotate + page.rotate + doc.view.rotation) % 360;
      const local = pdfToPage([(quad[0] + quad[6]) / 2, (quad[1] + quad[7]) / 2], source.sizes[page.index], rotation, CSS_UNITS);
      const box = layout.boxes[i];
      const zoom = vp.zoom;
      moveTo(constrain({zoom, panX: view.w / 2 - (box.x + local[0]) * zoom, panY: view.h * READ_LINE * 1.6 - (box.y + local[1]) * zoom}), animate);
      return;
    }
    if (doc.view.mode === "continuous") {
      const box = layout.boxes[i];
      const panY = box.h * vp.zoom + 2 * FIT_MARGIN <= usable ? (usable - box.h * vp.zoom) / 2 - box.y * vp.zoom : FIT_MARGIN - box.y * vp.zoom;
      moveTo(constrain({zoom: vp.zoom, panX: vp.panX, panY}), animate);
    } else showRow(row, {animate});
  }

  /** Command. Zoom by a factor about the view's centre. @param {number} factor - > 1 zooms in */
  function zoomBy(factor) {
    doc.view.fit = "custom";
    panzoom.getActions().zoomAt(vp.zoom * factor, view.w / 2, view.h / 2);
  }

  /** Command. Zoom to a level about the view's centre. @param {number} zoom - 1 is 100% */
  function zoomTo(zoom) {
    doc.view.fit = "custom";
    panzoom.getActions().zoomAt(zoom, view.w / 2, view.h / 2);
  }

  /** Command. Fit the page to the width or the whole page. @param {string} kind - "width" | "page" */
  function fit(kind) {
    doc.view.fit = kind;
    showRow(currentRow, {animate: true});
  }

  /** Command. One row forward or back. @param {number} delta - 1 or -1 */
  function step(delta) {
    if (doc.view.mode === "continuous") goTo(doc.view.page + delta);
    else {
      const row = Math.min(Math.max(currentRow + delta, 0), layout.rows.length - 1);
      goTo(layout.rows[row][0]);
    }
  }

  /** Command. Scroll the view by screen px (keys). @param {number} dx - Right @param {number} dy - Down */
  function scrollBy(dx, dy) {
    moveTo(constrain({zoom: vp.zoom, panX: vp.panX - dx, panY: vp.panY - dy}), true);
  }

  $effect(() => {  // the document's handle on this viewer
    doc.viewer = {goTo, zoomBy, zoomTo, fit, step, scrollBy, screenOf: id => null};
    return () => { doc.viewer = null; };
  });

  let overscroll = 0, overscrollTimer = 0, lastFlip = 0;
  /** Command. Single-page mode: wheel travel past the page's end turns the page. @param {WheelEvent} event */
  function wheel(event) {
    if (doc.view.mode !== "single" || event.ctrlKey || event.metaKey || !view.h) return;
    const limit = clampViewport({zoom: vp.zoom, panX: vp.panX, panY: vp.panY + (event.deltaY > 0 ? -1e9 : 1e9)}, constrainTo, view.w, usable, PAN_MARGIN).panY;
    const atEnd = Math.abs(limit - vp.panY) < 1.5;
    if (!atEnd) { overscroll = 0; return; }
    overscroll += event.deltaY;
    clearTimeout(overscrollTimer);
    overscrollTimer = setTimeout(() => { overscroll = 0; }, FLIP_IDLE_MS);
    if (Math.abs(overscroll) >= FLIP_PX && performance.now() - lastFlip > FLIP_COOLDOWN_MS) {
      const delta = Math.sign(overscroll);
      overscroll = 0;
      lastFlip = performance.now();
      const before = doc.view.page;
      step(delta);
      if (delta < 0 && doc.view.page !== before) setTimeout(() => scrollBy(0, -1e6), 0);  // going back lands at the bottom of the earlier page
    }
  }

  /** Query. Whether a press starts a drag pan: the hand tool, the middle button, or Space held. @param {PointerEvent} event @returns {boolean} */
  const dragPan = event => event.button === 1 || (event.button === 0 && (ui.tool === "hand" || ui.space));

  // The page rail
  const rail = $derived.by(() => {
    const b = layout.bounds;
    if (!b.h) return {ticks: [], thumb: {top: 0, height: 1}};
    const topWorld = -vp.panY / vp.zoom, heightWorld = view.h / vp.zoom;
    const per = layout.boxes.map((box, i) => ({
      i, top: (box.y - b.y) / b.h, height: box.h / b.h,
      hit: doc.find.hits.some(h => h.pageKey === doc.state.pages[i].key), notes: doc.state.pages[i].annots.length > 0,
    }));
    return {
      ticks: per,
      thumb: {top: Math.max(0, (topWorld - b.y) / b.h), height: Math.min(1, heightWorld / b.h)},
    };
  });
  let railEl = $state();
  let scrubbing = false;

  /** Command. Jump so the point of the document under the rail pointer is at the reading line. @param {PointerEvent} event */
  function scrub(event) {
    const box = railEl.getBoundingClientRect();
    panzoom.getActions().stopAnimation();  // a running animated move would overwrite this jump with its next frame
    const fraction = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    const worldY = layout.bounds.y + fraction * layout.bounds.h;
    if (doc.view.mode === "continuous") moveTo(constrain({zoom: vp.zoom, panX: vp.panX, panY: view.h * READ_LINE - worldY * vp.zoom}), false);
    else goTo(pageAt(layout.boxes, worldY), {animate: false});
  }

  const popover = $derived(ui.popover);
  $effect(() => { reserved = parseFloat(getComputedStyle(host).getPropertyValue("--toolbar-height")); });  // the tools bar is one square tall
</script>

<div class="desk" class:hand={ui.tool === "hand" || ui.space} bind:this={host} bind:clientWidth={view.w} bind:clientHeight={view.h} onwheelcapture={wheel} role="presentation">
  <PanZoom bind:this={panzoom} {constrain} {dragPan} {onviewport} zoomSensitivity={WHEEL_ZOOM_SENSITIVITY} minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM}>
    {#snippet children(viewport)}
      <div class="world" style:transform="translate({viewport.panX}px, {viewport.panY}px) scale({viewport.zoom})">
        {#each doc.state.pages as page, i (page.key)}
          <PageView {doc} {page} index={i} box={layout.boxes[i]} visible={near.has(i)} {settled} {view} bind:editing />
        {/each}
      </div>
    {/snippet}
  </PanZoom>
  <div class="rail" bind:this={railEl} role="scrollbar" aria-orientation="vertical" aria-label="Page position" aria-controls="desk" aria-valuemin="1" aria-valuemax={doc.state.pages.length} aria-valuenow={doc.view.page + 1} tabindex="-1"
    onpointerdown={event => { scrubbing = true; event.currentTarget.setPointerCapture(event.pointerId); scrub(event); }}
    onpointermove={event => { if (scrubbing) scrub(event); }}
    onpointerup={() => { scrubbing = false; }} onpointercancel={() => { scrubbing = false; }}>
    {#each rail.ticks as tick (tick.i)}
      <span class="tick" class:current={tick.i === doc.view.page} class:hit={tick.hit} class:notes={tick.notes} style:top="{tick.top * 100}%" style:height="{tick.height * 100}%"></span>
    {/each}
    <span class="thumb" style:top="{rail.thumb.top * 100}%" style:height="{rail.thumb.height * 100}%"></span>
  </div>
  {#if popover && host}
    <CommentCard {doc} {popover} {host} {vp} />
  {/if}
</div>

<style>
  .desk { position: absolute; inset: var(--zero); background: var(--desk); overflow: hidden; }
  .desk.hand :global(.panzoom-container) { cursor: grab; }
  .desk :global(.panzoom-container.panning) { cursor: grabbing; }
  .desk.hand :global(.page) { cursor: grab; }
  .world { position: absolute; left: var(--zero); top: var(--zero); transform-origin: 0 0; will-change: transform; }

  .rail { position: absolute; top: var(--zero); right: var(--zero); bottom: var(--zero); width: var(--rail-width); background: var(--panel); border-left: var(--line-width) solid var(--line); cursor: pointer; touch-action: none; user-select: none; }
  .tick { position: absolute; left: var(--zero); right: var(--zero); box-shadow: inset var(--zero) var(--line-width) var(--line); }  /* a page begins here: one line */
  .tick.notes::before { content: ""; position: absolute; left: var(--rail-mark-inset); top: var(--rail-mark-inset); width: var(--rail-mark); height: var(--rail-mark); background: var(--accent); }
  .tick.hit::after { content: ""; position: absolute; right: var(--rail-mark-inset); top: var(--rail-mark-inset); width: var(--rail-mark); height: var(--rail-mark); background: var(--search-current); }
  .tick.current { background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .thumb { position: absolute; left: var(--zero); right: var(--zero); min-height: var(--rail-thumb-min); background: color-mix(in srgb, var(--accent) 22%, transparent); box-shadow: inset var(--line-width) var(--zero) var(--accent); pointer-events: none; }
</style>
