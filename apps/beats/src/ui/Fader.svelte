<!--
  Fader: a vertical volume control with dB marks. Two squares wide (marks, then the rail with the handle, which shows the
  value in dB); as tall as its parent. Drag the handle (Shift: fine), click the rail to jump, wheel or arrow keys to step,
  double-click to reset. Props: value (linear gain), onchange(gain), onbegin(), onend(), label, defaultValue.
-->
<script>
  import {faderPosition, faderGain, faderMarkPosition, formatDb, FADER_MARKS_DB, FADER_MAX_GAIN} from "./mixMath.js";

  let {value, onchange, onbegin = () => {}, onend = () => {}, label, defaultValue} = $props();

  const FINE = 0.1;  // Shift-drag speed
  const KEY_STEP = 0.01;  // fader travel per arrow press (Shift: ×10)
  const WHEEL_STEP = 0.02;  // fader travel per wheel notch

  let rail = $state();
  let start = null;
  const position = $derived(faderPosition(value));

  /** Query. Height in px of the handle and of the travel (rail height minus the handle), read from the elements. */
  function travel() {
    const box = rail.getBoundingClientRect(), handle = rail.querySelector(".handle").getBoundingClientRect().height;
    return {top: box.top, handle, length: box.height - handle};
  }
  /** Command. Set the fader position (0..1, clamped by faderGain). */
  function setPosition(next) { onchange(faderGain(next)); }

  /** Command. Press: a press off the handle jumps it to the pointer; then drag relatively. */
  function down(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    const {top, handle, length} = travel();
    const handleCenter = top + handle / 2 + (1 - position) * length;
    onbegin();
    start = {y: event.clientY, position, length};
    if (Math.abs(event.clientY - handleCenter) > handle / 2) {
      const jumped = 1 - (event.clientY - top - handle / 2) / length;
      setPosition(jumped);
      start.position = Math.min(1, Math.max(0, jumped));
    }
  }
  /** Command. Follow the drag. */
  function move(event) {
    if (!start) return;
    setPosition(start.position + (start.y - event.clientY) / start.length * (event.shiftKey ? FINE : 1));
  }
  /** Command. End the drag. */
  function up() { if (start) { start = null; onend(); } }
  /** Command. One undoable step: begin, change, end. */
  function step(next) { onbegin(); setPosition(next); onend(); }
  /** Command. Wheel steps the fader. */
  function wheel(event) { event.preventDefault(); step(position - Math.sign(event.deltaY) * WHEEL_STEP * (event.shiftKey ? FINE : 1)); }
  /** Svelte action: wheel listener that may call preventDefault (Svelte's onwheel is passive). */
  function wheelAction(node) {
    node.addEventListener("wheel", wheel, {passive: false});
    return {destroy() { node.removeEventListener("wheel", wheel); }};
  }
  /** Command. Arrow keys, Home, End. */
  function key(event) {
    const delta = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1}[event.key];
    if (delta) { event.preventDefault(); step(position + delta * KEY_STEP * (event.shiftKey ? 10 : 1)); }
    else if (event.key === "Home") { event.preventDefault(); step(0); }
    else if (event.key === "End") { event.preventDefault(); step(1); }
  }
</script>

<div class="fader" role="slider" tabindex="0" aria-label={label} aria-orientation="vertical" aria-valuemin="0" aria-valuemax={FADER_MAX_GAIN} aria-valuenow={value} aria-valuetext={`${formatDb(value)} dB`}
  use:wheelAction onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={key} ondblclick={() => step(faderPosition(defaultValue))}>
  <div class="marks" aria-hidden="true">
    {#each FADER_MARKS_DB as db}<span style:--at={faderMarkPosition(db)}>{db}</span>{/each}
  </div>
  <div class="rail" bind:this={rail} style:--pos={position}>
    <div class="line"></div>
    <div class="level"></div>
    <div class="handle">{formatDb(value)}</div>
  </div>
</div>

<style>
  .fader { --handle: calc(var(--toolbar-height) / 2); position: absolute; inset: var(--zero); display: grid; grid-template-columns: 1fr 1fr; cursor: ns-resize; touch-action: none; outline: none; }
  .marks { position: relative; color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-code); }
  .marks span { position: absolute; right: var(--space-small); bottom: calc(var(--handle) / 2 + var(--at) * (var(--full) - var(--handle))); transform: translateY(50%); line-height: 1; }
  .rail { position: relative; }
  .line { position: absolute; top: calc(var(--handle) / 2); bottom: calc(var(--handle) / 2); left: 50%; width: var(--line-width); background: var(--strong-line); }
  .level { position: absolute; bottom: calc(var(--handle) / 2); left: 50%; width: var(--line-width); height: calc(var(--pos) * (var(--full) - var(--handle))); background: var(--accent); }
  .handle { position: absolute; left: var(--line-width); right: var(--line-width); height: var(--handle); bottom: calc(var(--pos) * (var(--full) - var(--handle))); display: flex; align-items: center; justify-content: center; background: var(--raised); border: var(--line-width) solid var(--strong-line); font-family: var(--font-code); font-size: var(--font-size-small); color: var(--text); }
  .fader:hover .handle, .fader:focus .handle { border-color: var(--accent); }
</style>
