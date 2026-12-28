<!--
  Slider: a whole-width row that is a slider: label on the left, value on the right, the filled part showing the value
  (from the zero point when the range holds negatives). Drag or click sets it; Left/Right/Up/Down step, Home/End jump.
  One gesture = onbegin() once, then onchange(value) for each new value.
-->
<script>
  let {label, value, min, max, title, onbegin, onchange} = $props();
  let row;
  let dragging = false;

  const zero = $derived(Math.max(min, Math.min(max, 0)));
  const fill = $derived({from: (Math.min(value, zero) - min) / (max - min), to: (Math.max(value, zero) - min) / (max - min)});

  /** Command. Sets a value if it changed. @param {number} next */
  function set(next) {
    const clamped = Math.max(min, Math.min(max, next));
    if (clamped !== value) onchange(clamped);
  }

  /** Query. The value under the pointer: the row is cut into equal parts, one per value. */
  function valueAt(event) {
    const rect = row.getBoundingClientRect();
    return min + Math.floor((event.clientX - rect.left) / rect.width * (max - min + 1));
  }

  /** Command. Keys step the value (one undo step each). */
  function keydown(event) {
    const steps = {ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1}[event.key];
    const target = steps ? value + steps : event.key === "Home" ? min : event.key === "End" ? max : null;
    if (target === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (Math.max(min, Math.min(max, target)) === value) return;
    onbegin();
    set(target);
  }
</script>

<div bind:this={row} class="slider" role="slider" tabindex="0" aria-label={title ?? label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} {title}
  style:--from={fill.from} style:--to={fill.to}
  onpointerdown={event => { if (event.button !== 0) return; row.setPointerCapture(event.pointerId); dragging = true; onbegin(); set(valueAt(event)); }}
  onpointermove={event => { if (dragging) set(valueAt(event)); }} onpointerup={() => { dragging = false; }} onpointercancel={() => { dragging = false; }}
  onkeydown={keydown}><span class="label">{label}</span><span class="value">{value}</span></div>

<style>
  .slider { position: relative; flex: none; display: flex; align-items: center; justify-content: space-between; height: var(--slider-height); margin-top: calc(-1 * var(--line-width));
    padding: var(--zero) var(--text-inset); border-top: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line);
    background: linear-gradient(to right, transparent calc(var(--from) * 100%), var(--slider-fill) calc(var(--from) * 100%), var(--slider-fill) calc(var(--to) * 100%), transparent calc(var(--to) * 100%)), var(--panel);
    box-shadow: inset var(--line-width) var(--zero) var(--line); cursor: ew-resize; touch-action: none; outline: none; user-select: none; }
  .slider:hover, .slider:focus { z-index: var(--sticky-layer); border-color: var(--strong-line); box-shadow: inset var(--line-width) var(--zero) var(--strong-line), inset calc(-1 * var(--line-width)) var(--zero) var(--strong-line); }
  .label { color: var(--muted); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; }
  .value { color: var(--text); font-family: var(--font-code); font-size: var(--font-size-small); }
  :global(:root) {
    --slider-height: calc(var(--toolbar-height) / 2 + var(--line-width));  /* half a square plus the shared line: rows step by half a square */
    --slider-fill: color-mix(in srgb, var(--accent) 30%, transparent);
  }
</style>
