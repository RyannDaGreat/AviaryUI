<!--
  Vertical slider: drag the thumb (or anywhere on the track) up and down; Shift for fine control; double-click resets;
  arrow keys step it, PageUp/PageDown step by ten, Home and End jump to the ends. Fills its container.
-->
<script>
  import {toNorm, fromNorm, formatValue} from "../lib/params.js";

  const FINE = 10;  // Shift divides the drag speed by this
  const KEY_STEP = 0.01;  // arrow-key step as a fraction of the range
  const PAGE_STEPS = 10;  // PageUp/PageDown move this many arrow steps (the Knob's 0.1 page step is 10 x its 0.01 arrow step)
  const CLICK_SLOP = 3;  // pixels of travel that turn a press into a drag (a drag never counts towards a double-click)
  const DOUBLE_PRESS_MS = 350;  // two presses this close reset the slider (see Knob.svelte)

  let {param, value, onchange, oncommit, onreadout, lit = false} = $props();

  let dragging = $state(false);
  let raw = 0, lastY = 0, track, lastPress = 0, pressY = 0;
  const norm = $derived(Math.min(1, Math.max(0, toNorm(param, value))));

  /** Command. Show the readout bubble. */
  function readout(el) { onreadout?.({text: `${param.label} ${formatValue(param, value)}`, el}); }

  /** Command. Start a drag; a press on the track away from the thumb first jumps there. */
  function down(event) {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({preventScroll: true});
    if (event.timeStamp - lastPress < DOUBLE_PRESS_MS) { lastPress = 0; onchange(param.def); oncommit(); readout(event.currentTarget); return; }
    lastPress = event.timeStamp;
    const box = track.getBoundingClientRect();
    raw = norm;
    if (!event.target.closest(".thumb")) { raw = 1 - (event.clientY - box.top) / box.height; onchange(fromNorm(param, raw)); }
    dragging = true; lastY = pressY = event.clientY;
    readout(event.currentTarget);
  }

  /** Command. Move by the pointer travel (one track height = whole range). */
  function move(event) {
    if (!dragging) return;
    const height = track.getBoundingClientRect().height;
    if (Math.abs(event.clientY - pressY) > CLICK_SLOP) lastPress = 0;
    raw = Math.min(1, Math.max(0, raw + (lastY - event.clientY) / height / (event.shiftKey ? FINE : 1)));
    lastY = event.clientY;
    onchange(fromNorm(param, raw));
    readout(event.currentTarget);
  }

  /** Command. End a drag: one undo step. */
  function up() { if (dragging) { dragging = false; oncommit(); } }

  /** Command. Keyboard control: arrows step, PageUp/PageDown take bigger steps, Home and End go to the ends (as on a Knob). */
  function key(event) {
    const dir = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: PAGE_STEPS, PageDown: -PAGE_STEPS}[event.key];
    const ends = {Home: param.min, End: param.max}[event.key];
    if (!dir && ends === undefined) return;
    event.preventDefault(); event.stopPropagation();
    const next = ends !== undefined ? ends
      : param.step ? Math.min(param.max, Math.max(param.min, value + dir * param.step))
      : fromNorm(param, norm + dir * KEY_STEP / (event.shiftKey ? FINE : 1));
    onchange(next); oncommit(); readout(event.currentTarget);
  }
</script>

<div class="slider" class:dragging class:lit role="slider" tabindex="0" aria-label={param.label} aria-orientation="vertical"
  aria-valuemin={param.min} aria-valuemax={param.max} aria-valuenow={value} aria-valuetext={formatValue(param, value)}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={key}
  onpointerenter={event => readout(event.currentTarget)} onpointerleave={() => !dragging && onreadout?.(null)}
  onfocus={event => readout(event.currentTarget)} onblur={() => onreadout?.(null)}>
  <div class="track" bind:this={track}>
    <div class="fill" style:height="{norm * 100}%"></div>
    <div class="thumb" style:bottom="{norm * 100}%"></div>
  </div>
</div>

<style>
  .slider { width: var(--full); height: var(--full); display: flex; justify-content: center; padding: var(--slider-pad) var(--zero); cursor: ns-resize; outline: none; touch-action: none; }
  .track { position: relative; width: var(--slider-track); height: var(--full); background: var(--canvas); border: var(--line-width) solid var(--line); }
  .fill { position: absolute; left: var(--zero); right: var(--zero); bottom: var(--zero); background: color-mix(in srgb, var(--accent) 45%, transparent); }
  .thumb { position: absolute; left: 50%; width: var(--slider-thumb-width); height: var(--slider-thumb-height); transform: translate(-50%, 50%); background: var(--raised); border: var(--line-width) solid var(--strong-line); }
  .slider:hover .thumb, .slider:focus .thumb, .dragging .thumb { border-color: var(--accent); }
  .lit .track { border-color: var(--accent); }
</style>
