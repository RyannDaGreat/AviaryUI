<!-- The gradient bar: the ramp with one marker per stop. Click the bar to add a stop, drag a marker to move it (the stops stay sorted),
     Left/Right move the focused marker by 1 % (Shift 10 %), Delete removes it. -->
<script>
  import {withAlpha} from "../../doc/color.js";
  import {addStop, gradientCss, sortStops, MIN_STOPS} from "./paint.js";
  import {fractionAt} from "./values.js";
  import {touch} from "./edit.js";

  /** @type {{stops: {offset: number, color: string, alpha?: number}[], selected: number, onselect: (index: number) => void, onchange: (stops: object[], index: number, continuous: boolean) => void}} */
  let {stops, selected, onselect, onchange} = $props();

  const PERCENT = 100;
  const KEY_STEP = 0.01;
  const KEY_COARSE = 10;
  const OFFSET_DECIMALS = 1e4;
  let bar = $state();
  let dragging = $state(null);  // index of the marker being dragged

  /** Query. The width in px of a stop marker (reads the DOM). */
  const markerWidth = () => bar.querySelector(".ins-marker").offsetWidth;
  /** Query. The stop offset (0 to 1, 4 decimals) under a pointer event, keeping a marker's width inside the bar (reads the DOM). */
  const offsetAt = e => {
    const r = bar.getBoundingClientRect();
    return Math.round(fractionAt(e.clientX - r.left, r.width, markerWidth()) * OFFSET_DECIMALS) / OFFSET_DECIMALS;  // 0..1: a stop's offset is only defined there
  };

  /** Command. Begins dragging a marker and selects it. */
  function start(index) {
    touch();
    dragging = index;
    onselect(index);
  }
  /** Command. A press on the bar adds a stop there and starts dragging it. */
  function barDown(e) {
    if (e.button !== 0) return;
    bar.setPointerCapture(e.pointerId);
    const made = addStop(stops, offsetAt(e));
    touch();
    onchange(made.stops, made.index, false);
    dragging = made.index;
  }
  /** Command. A press on a marker selects it and starts dragging it. */
  function markerDown(e, index) {
    if (e.button !== 0) return;
    e.stopPropagation();
    bar.setPointerCapture(e.pointerId);
    start(index);
  }
  /** Command. While dragging, moves the dragged stop to the pointer and keeps the stops sorted. */
  function move(e) {
    if (dragging === null) return;
    const next = stops.map((s, i) => (i === dragging ? {...s, offset: offsetAt(e)} : s));
    const sorted = sortStops(next, dragging);
    dragging = sorted.index;
    onchange(sorted.stops, sorted.index, true);
  }

  /** Command. Keys on a marker: Left/Right move it, Delete removes it. */
  function markerKey(e, index) {
    const dir = {ArrowLeft: -1, ArrowRight: 1}[e.key];
    if (dir) {
      e.preventDefault();
      touch();
      const next = stops.map((s, i) => (i === index ? {...s, offset: Math.min(1, Math.max(0, s.offset + dir * KEY_STEP * (e.shiftKey ? KEY_COARSE : 1)))} : s));
      const sorted = sortStops(next, index);
      onchange(sorted.stops, sorted.index, true);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      if (stops.length > MIN_STOPS) onchange(stops.filter((_, i) => i !== index), Math.max(0, index - 1), false);
    }
  }
</script>

<div class="ins-row joined-controls tall">
  <div class="joined-control ins-cell ins-bar" role="presentation" bind:this={bar} style:--ramp={gradientCss(stops)} onpointerdown={barDown} onpointermove={move} onpointerup={() => { dragging = null; }} onpointercancel={() => { dragging = null; }}>
    <span class="ins-bar-fill"></span>
    {#each stops as stop, i}
      <button class="ins-marker" class:on={i === selected} type="button" aria-label="Stop {i + 1} at {Math.round(stop.offset * PERCENT)}%" aria-pressed={i === selected}
        style:left="calc(var(--ins-marker-width) / 2 + (100% - var(--ins-marker-width)) * {stop.offset})" style:--chip={withAlpha(stop.color, stop.alpha ?? 1)}
        onpointerdown={e => markerDown(e, i)} onkeydown={e => markerKey(e, i)} onfocus={() => onselect(i)}></button>
    {/each}
  </div>
</div>
