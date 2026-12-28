<!--
  The timeline: bars on top (TimelineBars), then a grid that scrolls both ways with a sticky layer column and sticky top rows:
  the tag strip (coloured spans over their frames), the frame header (number and duration; click selects, Shift+click selects a
  range, drag reorders), a row of flattened frame pictures, and one row per layer (top layer first) with a cel per frame.
  Everything is in whole squares: a cel is one square wide and a layer row one square tall. While playing, the grid keeps the
  current frame in view. Playback itself (the player) lives here: it steps ed.frame at each frame's own duration.
-->
<script>
  import {tick, untrack} from "svelte";
  import TimelineBars from "./TimelineBars.svelte";
  import TimelineThumb from "./TimelineThumb.svelte";
  import {ui, refs} from "../lib/app.svelte.js";
  import {celKey} from "../lib/doc.svelte.js";
  import {Player, loopRange, frameMs, tagLanes} from "../lib/playback.js";

  let {ed} = $props();
  const DRAG_THRESHOLD = 4;  // pixels a press moves before it drags, so a click still clicks
  const SETTLE_MS = 250;  // thumbnails of frames other than the current one, and the cel markers, wait for this much quiet while editing
  const EDGE_SCROLL_ZONE = 1;  // a drag near the grid's edge scrolls it: within this many cels of the edge
  const EDGE_SCROLL_SPEED = 0.5;  // fraction of a cel scrolled per animation frame at the edge

  const doc = $derived(ed.doc);
  const rows = $derived([...doc.layers].reverse());  // top layer first, as in the Layers pane
  const lanes = $derived(tagLanes(doc.tags));
  const laneCount = $derived(Math.max(1, ...lanes.map(lane => lane + 1)));
  const headRow = $derived(laneCount + 1);  // grid rows: tag lanes, header, pictures, then the layers
  const frameCount = $derived(doc.frames.length);
  const activeFrameId = $derived(ed.frameObj.id);

  let scroller = $state(), grid = $state(), headRefs = $state([]), nameCorner = $state(), tagCorner = $state();
  let filled = $state.raw(new Set());  // celKeys that hold pixels
  let liveRev = $state(0), settledRev = $state(0);  // redraw counters for the pictures
  let drag = $state(null);  // {from, to, startX, x, active}
  let ignoreClick = false;

  // -- Playback -----------------------------------------------------------------------------------------------------

  const player = new Player({
    range: () => loopRange(doc.frames.length, doc.tags, ed.loopTag),
    duration: index => frameMs(doc.frames, index),
    onFrame: index => { ed.frame = index; },
    onRate: fps => { ui.playbackFps = fps; },
  });
  $effect(() => {  // play / pause
    if (!ed.playing) return;
    untrack(() => player.start(ed.frame));
    return () => player.stop();
  });
  $effect(() => {  // a frame chosen during playback (a click, a key) is where playback goes on
    const frame = ed.frame;
    if (player.running && player.index !== frame) player.seek(frame);
  });
  $effect(() => {  // a loop tag that was deleted is no loop
    if (ed.loopTag !== null && !doc.tags.some(tag => tag.id === ed.loopTag)) ed.loopTag = null;
  });
  $effect(() => {  // a range that no longer holds the current frame, or reaches past the last frame, is no selection
    const range = ed.frameRange;
    if (range && (ed.frame < range[0] || ed.frame > range[1] || range[1] >= frameCount)) ed.frameRange = null;
  });

  // -- Markers and pictures -------------------------------------------------------------------------------------

  /** Query. Which cels hold pixels (a cel of a hidden layer counts too). Scans every cel; stops at the first pixel of each. */
  function scanFilled() {
    const found = new Set();
    for (const layer of doc.layers) for (const frame of doc.frames) {
      const key = celKey(layer.id, frame.id), buffer = doc.cels.get(key);
      if (buffer?.some(Boolean)) found.add(key);
    }
    return found;
  }

  $effect(() => {  // pixels changed: the current frame's picture and cel marker at the next animation frame, everything else once editing pauses
    doc.rev;
    const raf = requestAnimationFrame(() => {
      liveRev++;
      const key = celKey(ed.layer.id, activeFrameId);
      if (doc.cels.get(key)?.some(Boolean) && !filled.has(key)) filled = new Set(filled).add(key);
    });
    const timer = setTimeout(() => { settledRev = liveRev; filled = scanFilled(); }, SETTLE_MS);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); };
  });

  // -- Selecting ------------------------------------------------------------------------------------------------

  /** Command. Select a frame: a click makes it the current frame; Shift+click selects the frames from the current one (or the range's fixed end) to it. */
  function selectFrame(index, event) {
    if (event.shiftKey) {
      const range = ed.frameRange, anchor = range ? (ed.frame === range[0] ? range[1] : range[0]) : ed.frame;
      ed.frameRange = anchor === index ? null : [Math.min(anchor, index), Math.max(anchor, index)];
    } else ed.frameRange = null;
    ed.frame = index;
  }

  /** Command. Click a cel: its frame and its layer become current. */
  function selectCel(layer, index, event) {
    selectFrame(index, event);
    ed.layerId = layer.id;
  }

  /** Command. Click a tag: select its frames and loop it. */
  function selectTag(tag) {
    ed.frameRange = tag.to > tag.from ? [tag.from, tag.to] : null;
    ed.frame = tag.from;
    ed.loopTag = tag.id;
  }

  /** Command. Arrow keys move the current cel (Shift extends the frame range), Home and End go to the first and last frame. */
  async function onkeydown(event) {
    const cell = event.target.closest?.("[data-cel]");
    const step = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    if (!cell || event.ctrlKey || event.metaKey || event.altKey || !(step || ["Home", "End"].includes(event.key))) return;
    event.preventDefault();
    const [dx, dy] = step ?? [0, 0];
    const index = event.key === "Home" ? 0 : event.key === "End" ? frameCount - 1 : Math.max(0, Math.min(frameCount - 1, ed.frame + dx));
    const row = Math.max(0, Math.min(rows.length - 1, rows.findIndex(layer => layer.id === ed.layerId) + dy));
    selectFrame(index, event);
    ed.layerId = rows[row].id;
    await tick();
    grid.querySelector(`[data-cel="${ed.layerId}:${ed.frame}"]`)?.focus({preventScroll: true});
  }

  // -- Scrolling the current frame into view ---------------------------------------------------------------------

  /** Command. Scroll the grid just enough for a cel to be fully visible, clear of the sticky column and rows. */
  function reveal(cell) {
    const stickyLeft = nameCorner.offsetWidth, stickyTop = tagCorner.offsetHeight + nameCorner.offsetHeight;
    const left = cell.offsetLeft, right = left + cell.offsetWidth, top = cell.offsetTop, bottom = top + cell.offsetHeight;
    if (left < scroller.scrollLeft + stickyLeft) scroller.scrollLeft = left - stickyLeft;
    else if (right > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = right - scroller.clientWidth;
    if (top < scroller.scrollTop + stickyTop) scroller.scrollTop = top - stickyTop;
    else if (bottom > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = bottom - scroller.clientHeight;
  }

  $effect(() => {
    const [frame, layerId] = [ed.frame, ed.layerId];
    tick().then(() => { const cell = grid?.querySelector(`[data-cel="${layerId}:${frame}"]`); if (cell) reveal(cell); });
  });

  // -- Reordering frames by dragging their headers -----------------------------------------------------------------

  /** Query. The frame whose header is under a screen x (the nearest one past either end). */
  function frameAtX(x) {
    const hit = headRefs.findIndex(head => head && x < head.getBoundingClientRect().right);
    return hit < 0 ? frameCount - 1 : hit;
  }

  /** Command. A header press: arm a drag (it starts after the pointer moves a few pixels). */
  function headDown(event, index) {
    ignoreClick = false;
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag = {from: index, to: index, startX: event.clientX, x: event.clientX, active: false};
  }

  /** Command. A header drag: track the drop place, scrolling the grid when the pointer is at its edge. */
  function headMove(event) {
    if (!drag) return;
    if (!drag.active && Math.abs(event.clientX - drag.startX) < DRAG_THRESHOLD) return;
    if (!drag.active) requestAnimationFrame(edgeScroll);
    drag.active = true;
    drag.x = event.clientX;
    drag.to = Math.max(0, frameAtX(event.clientX));
  }

  /** Command. While dragging, scroll sideways when the pointer is within a cel of the grid's visible edges. */
  function edgeScroll() {
    if (!drag?.active) return;
    const box = scroller.getBoundingClientRect(), cel = headRefs[0].offsetWidth, zone = EDGE_SCROLL_ZONE * cel;
    const left = box.left + nameCorner.offsetWidth;
    if (drag.x < left + zone) scroller.scrollLeft -= cel * EDGE_SCROLL_SPEED;
    else if (drag.x > box.right - zone) scroller.scrollLeft += cel * EDGE_SCROLL_SPEED;
    drag.to = frameAtX(drag.x);
    requestAnimationFrame(edgeScroll);
  }

  /** Command. Drop: move the frame to where the drag ended (one undo step). */
  function headUp() {
    if (!drag) return;
    const {from, to, active} = drag;
    drag = null;
    ignoreClick = active;
    if (!active || from === to) return;
    ed.commitFloating();
    doc.moveFrame(from, to);
    ed.frameRange = null;
    ed.frame = to;
  }

  /** Command. A header click selects the frame, unless the press was a drag. */
  function headClick(event, index) {
    if (ignoreClick) { ignoreClick = false; return; }
    selectFrame(index, event);
  }

  /** Query. Where the drop line goes, as a pixel offset inside the grid: the far edge of the target header when moving right, the near edge moving left. */
  const markerLeft = $derived.by(() => {
    if (!drag?.active || drag.from === drag.to) return null;
    const head = headRefs[drag.to];
    return head ? head.offsetLeft + (drag.to > drag.from ? head.offsetWidth : 0) : null;
  });

  const inRange = index => ed.frameRange !== null && index >= ed.frameRange[0] && index <= ed.frameRange[1];
</script>

<section class="panel" aria-label="Timeline">
  <TimelineBars {ed} />
  <div class="panel-body" bind:this={scroller}>
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions (The grid's cells are the buttons; arrow keys are caught on the grid so one handler serves all of them.) -->
    <div class="grid" class:dragging={drag?.active} bind:this={grid} role="group" aria-label="Frames and layers"
      style:--frames={frameCount} style:--lanes={laneCount} style:--rows={rows.length + 1} {onkeydown}>
      {#each Array.from({length: laneCount}, (_, lane) => lane) as lane (lane)}
        <div class="row" style:--row={lane + 1}>
          {#if lane === 0}<div class="corner tags-corner" bind:this={tagCorner} style:grid-row={`1 / span ${laneCount}`}>Tags</div>{/if}
          <div class="lane-fill" style:--lane={lane}></div>
        </div>
      {/each}
      {#each doc.tags as tag, t (tag.id)}
        <button class="tag" class:loop={ed.loopTag === tag.id} type="button" aria-pressed={ed.loopTag === tag.id} aria-label={`Tag ${tag.name}, frames ${tag.from + 1} to ${tag.to + 1}`}
          title="Double-click to edit" style:--tag={tag.color} style:--lane={lanes[t]} style:grid-row={lanes[t] + 1} style:grid-column={`${tag.from + 2} / ${tag.to + 3}`}
          onclick={() => selectTag(tag)} ondblclick={() => refs.dialogs.tags.open(tag.id)}><span>{tag.name}</span></button>
      {/each}

      <div class="row" style:--row={headRow}>
        <div class="corner head-corner" bind:this={nameCorner}>Frame</div>
        {#each doc.frames as frame, i (frame.id)}
          <button class="cel head grab" class:now={i === ed.frame} class:current={i === ed.frame} class:in-range={inRange(i)} class:lifted={drag?.active && drag.from === i} type="button" tabindex="-1"
            bind:this={headRefs[i]} style:grid-column={i + 2} aria-label={`Frame ${i + 1}, ${frame.duration} ms`} aria-pressed={i === ed.frame}
            onpointerdown={event => headDown(event, i)} onpointermove={headMove} onpointerup={headUp} onpointercancel={headUp} onclick={event => headClick(event, i)}>
            <span class="num">{i + 1}</span><span class="ms">{frame.duration}</span>
          </button>
        {/each}
      </div>

      <div class="row" style:--row={headRow + 1}>
        <div class="rowhead flat"><span class="rowname">All layers</span></div>
        {#each doc.frames as frame, i (frame.id)}
          <button class="cel picture" class:now={i === ed.frame} class:in-range={inRange(i)} type="button" tabindex="-1" style:grid-column={i + 2} aria-label={`Frame ${i + 1}, all layers`}
            onclick={event => selectFrame(i, event)}>
            <span class="thumb"><TimelineThumb {doc} frameId={frame.id} rev={frame.id === activeFrameId ? liveRev : settledRev} /></span>
          </button>
        {/each}
      </div>

      {#each rows as layer, r (layer.id)}
        <div class="row" class:hidden-layer={!layer.visible} style:--row={headRow + 2 + r}>
          <div class="rowhead">
            <button class="cel eye" type="button" aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`} aria-pressed={layer.visible} title={layer.visible ? "Hide" : "Show"}
              onclick={() => doc.setLayer(layer.id, {visible: !layer.visible}, "Layer visibility")}><iconify-icon icon={layer.visible ? "mdi:eye-outline" : "mdi:eye-off-outline"}></iconify-icon></button>
            <button class="cel name" class:active={layer.id === ed.layerId} type="button" aria-pressed={layer.id === ed.layerId} onclick={() => (ed.layerId = layer.id)}><span>{layer.name}</span></button>
          </div>
          {#each doc.frames as frame, i (frame.id)}
            <button class="cel" class:now={i === ed.frame} class:in-range={inRange(i)} class:current={i === ed.frame && layer.id === ed.layerId} type="button"
              data-cel={`${layer.id}:${i}`} tabindex={i === ed.frame && layer.id === ed.layerId ? 0 : -1} style:grid-column={i + 2}
              aria-pressed={i === ed.frame && layer.id === ed.layerId} aria-label={`${layer.name}, frame ${i + 1}${filled.has(celKey(layer.id, frame.id)) ? "" : ", empty"}`}
              onclick={event => selectCel(layer, i, event)}>{#if filled.has(celKey(layer.id, frame.id))}<span class="mark"></span>{/if}</button>
          {/each}
        </div>
      {/each}
      {#if markerLeft !== null}<div class="drop-marker" style:left={`${markerLeft}px`}></div>{/if}
    </div>
  </div>
</section>

<style>
  .panel-body { overflow: auto; }
  .grid {
    --name-w: calc(4 * var(--toolbar-step));  /* the layer column: four squares (an eye square and three of name) */
    --cel-w: var(--toolbar-step);
    --row-h: var(--toolbar-step);
    --lane-h: var(--swatch-size);  /* a tag lane: half a square */
    --mark: calc(var(--swatch-size) / 2);
    --tint-now: color-mix(in srgb, var(--accent) 12%, var(--panel));  /* the current frame's column */
    --tint-range: color-mix(in srgb, var(--accent) 24%, var(--panel));  /* selected frames */
    --tag-mix: 42%;  /* a tag's colour in its span */
    --tag-mix-loop: 78%;  /* ... and while it is the loop */
    --z-cel: 1; --z-name: 2; --z-head: 3; --z-tag: 4; --z-corner: 5; --z-marker: 6;
    display: grid; position: relative; width: max-content;
    grid-template-columns: var(--name-w) repeat(var(--frames), var(--cel-w));
    grid-template-rows: repeat(var(--lanes), var(--lane-h)) var(--row-h) repeat(var(--rows), var(--row-h));
    border-right: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line);
    font-size: var(--font-size-small); color: var(--text); background: var(--panel);
  }
  .row { display: contents; }  /* a row is only a group for assistive technology; its cells sit on the grid */
  .row > * { grid-row: var(--row); }
  .grid.dragging, .grid.dragging :is(button, .cel) { cursor: grabbing; }

  /* Cells: every cell draws its own top and left line; those are the line of the cell above and the cell before it, so each seam is one line. */
  .cel, .corner, .rowhead, .lane-fill, .tag { margin: var(--zero); padding: var(--zero); min-width: var(--zero); min-height: var(--zero); }
  .cel { position: relative; display: grid; place-items: center; border: var(--zero); border-top: var(--line-width) solid var(--line); border-left: var(--line-width) solid var(--line); border-radius: var(--zero); background: var(--panel); color: inherit; font: inherit; cursor: pointer; appearance: none; }
  .cel.now { background: var(--tint-now); }
  .cel.in-range { background: var(--tint-range); }
  /* Hover, focus and the current cel are framed on all four edges, shared ones included: a frame one line wider than the cell at right and bottom lies on the neighbours' lines. */
  .cel::after { content: ""; position: absolute; inset: var(--zero) calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) var(--zero); border: var(--line-width) solid transparent; pointer-events: none; }
  .cel:hover, .cel:focus, .cel.current { z-index: var(--z-cel); outline: none; }
  .cel:hover::after, .cel:focus::after { border-color: var(--strong-line); }
  .cel.current::after { border-color: var(--accent); }
  .mark { width: var(--mark); height: var(--mark); background: var(--text); }
  .hidden-layer .cel:not(.eye):not(.name) .mark { opacity: var(--disabled-ink); }

  /* The layer column and the corners stick to the left, the tag strip and the header to the top; each draws its far line outside itself, on the next cell's own line. */
  .rowhead, .corner { position: sticky; left: var(--zero); z-index: var(--z-name); display: flex; background: var(--panel); box-shadow: var(--line-width) var(--zero) var(--zero) var(--line); }
  .corner { align-items: center; padding: var(--zero) var(--text-inset); border-top: var(--line-width) solid var(--line); border-left: var(--line-width) solid var(--line); color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); z-index: var(--z-corner); top: var(--zero); box-shadow: var(--line-width) var(--zero) var(--zero) var(--line), var(--zero) var(--line-width) var(--zero) var(--line); }
  .tags-corner { z-index: var(--z-corner); }
  .head-corner { top: calc(var(--lanes) * var(--lane-h)); }
  .head { position: sticky; top: calc(var(--lanes) * var(--lane-h)); z-index: var(--z-head); box-shadow: var(--zero) var(--line-width) var(--zero) var(--line); }
  .head.cel:hover, .head.cel:focus, .head.cel.current { z-index: var(--z-head); }
  .head { grid-auto-flow: row; align-content: center; gap: var(--zero); }
  .num { font-family: var(--font-code); color: var(--text); line-height: 1.3; }
  .ms { font-family: var(--font-code); color: var(--muted); line-height: 1.3; }
  .head.lifted { opacity: var(--disabled-ink); }
  .rowhead > .cel { flex: none; }
  .rowhead .eye { width: var(--cel-w); }
  .rowhead .name { flex: 1; justify-content: stretch; text-align: left; padding: var(--zero) var(--text-inset); font-family: var(--font-interface); font-size: var(--font-size-normal); }
  .rowhead .name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; width: var(--full); text-align: left; }
  .rowhead .name.active { color: var(--accent); background: var(--tint-now); }
  .rowhead.flat { align-items: center; padding: var(--zero) var(--text-inset); border-top: var(--line-width) solid var(--line); border-left: var(--line-width) solid var(--line); color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .hidden-layer .rowhead .name span { opacity: var(--disabled-ink); }
  .thumb { width: var(--thumb-size); height: var(--thumb-size); display: grid; place-items: center; background: conic-gradient(var(--checker-a) 25%, var(--checker-b) 0 50%, var(--checker-a) 0 75%, var(--checker-b) 0) 0 0 / var(--mark) var(--mark); }

  /* Tag strip */
  .lane-fill { grid-column: 2 / -1; position: sticky; top: calc(var(--lane) * var(--lane-h)); z-index: var(--z-head); background: var(--panel); border-top: var(--line-width) solid var(--line); }
  .tag { position: sticky; top: calc(var(--lane) * var(--lane-h)); z-index: var(--z-tag); display: block; text-align: left; border: var(--zero); border-top: var(--line-width) solid var(--line); border-left: var(--line-width) solid var(--line); border-radius: var(--zero);
    background: color-mix(in srgb, var(--tag) var(--tag-mix), var(--panel)); color: var(--text); font: inherit; cursor: pointer; box-shadow: var(--line-width) var(--zero) var(--zero) var(--line); }
  .tag.loop { background: color-mix(in srgb, var(--tag) var(--tag-mix-loop), var(--panel)); }
  .tag span { position: sticky; left: var(--name-w); display: inline-block; max-width: var(--full); overflow: hidden; text-overflow: ellipsis; vertical-align: top; padding: var(--zero) var(--text-inset); white-space: nowrap; line-height: calc(var(--lane-h) - var(--line-width)); }  /* the name stays in view while the span scrolls under the layer column */
  .tag::after { content: ""; position: absolute; inset: var(--zero) calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) var(--zero); border: var(--line-width) solid transparent; pointer-events: none; }
  .tag:hover, .tag:focus { outline: none; }
  .tag:hover::after, .tag:focus::after { border-color: var(--strong-line); }

  .drop-marker { position: absolute; top: var(--zero); bottom: var(--zero); width: var(--inset-width); margin-left: calc(-1 * var(--line-width)); background: var(--accent); z-index: var(--z-marker); pointer-events: none; }
</style>
