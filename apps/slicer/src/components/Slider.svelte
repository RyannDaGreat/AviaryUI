<!--
  Slider: a themed horizontal or vertical slider that fills its container. Drag, click, or use arrow / Home / End / PageUp / PageDown.
  The container sets the size; the thumb is a line across the track, the filled part is the selection colour.
  Usage: <Slider value={3} min={0} max={10} label="Layer" onchange={v => ...} vertical />
-->
<script>
  let {value, min = 0, max = 1, step = 1, label, vertical = false, onchange, valueText = undefined} = $props();
  const PAGE_STEPS = 10;  // PageUp / PageDown move this many steps
  let track;

  /** Pure function. Fraction 0..1 of a value in [min, max]. @example fraction(5, 0, 10) // 0.5 */
  const fraction = (v, lo, hi) => hi === lo ? 0 : Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  const position = $derived(fraction(value, min, max));

  /** Command. Sets the value from a pointer position on the track. */
  function setFromPointer(event) {
    const rect = track.getBoundingClientRect();
    const f = vertical ? 1 - (event.clientY - rect.top) / rect.height : (event.clientX - rect.left) / rect.width;
    const raw = min + Math.min(1, Math.max(0, f)) * (max - min);
    onchange(Math.min(max, Math.max(min, Math.round(raw / step) * step)));
  }

  /** Command. Starts a drag: the track keeps the pointer until release. */
  function down(event) {
    if (event.button !== 0) return;
    track.setPointerCapture(event.pointerId);
    setFromPointer(event);
  }
  const move = event => { if (track.hasPointerCapture(event.pointerId)) setFromPointer(event); };

  /** Command. Keyboard control. */
  function key(event) {
    const delta = {ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: PAGE_STEPS * step, PageDown: -PAGE_STEPS * step}[event.key];
    if (delta !== undefined) { event.preventDefault(); onchange(Math.min(max, Math.max(min, value + delta))); }
    else if (event.key === "Home") { event.preventDefault(); onchange(min); }
    else if (event.key === "End") { event.preventDefault(); onchange(max); }
  }
</script>

<div class="slider" class:vertical bind:this={track} role="slider" tabindex="0" aria-label={label} aria-orientation={vertical ? "vertical" : "horizontal"} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
  aria-valuetext={valueText} onpointerdown={down} onpointermove={move} onkeydown={key}>
  <div class="fill" style={vertical ? `height: ${position * 100}%` : `width: ${position * 100}%`}></div>
  <div class="thumb" style={vertical ? `bottom: ${position * 100}%` : `left: ${position * 100}%`}></div>
</div>

<style>
  .slider { position: relative; overflow: hidden; width: var(--full); height: var(--full); background: var(--panel); cursor: pointer; touch-action: none; outline: none; user-select: none; }
  .slider:hover, .slider:focus { background: var(--hover); }
  .fill { position: absolute; left: var(--zero); bottom: var(--zero); height: var(--full); background: color-mix(in srgb, var(--accent) var(--fill-mix), var(--panel)); pointer-events: none; }
  .vertical .fill { width: var(--full); }
  .thumb { position: absolute; background: var(--accent); pointer-events: none; top: var(--zero); height: var(--full); width: var(--thumb-width); transform: translateX(-50%); }
  .vertical .thumb { top: auto; left: var(--zero); width: var(--full); height: var(--thumb-width); transform: translateY(50%); }
  .slider:not(.vertical) .fill { width: auto; }
</style>
