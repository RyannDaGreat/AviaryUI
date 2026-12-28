<!--
  BarSlider: a bar control holding a label, a range input and its value. It is a `.joined-control`, so it shares seams and raises like a
  button; give it a whole-square width with `sq-N` (class prop). Usage: <BarSlider class="sq-6" label="Size" bind:value min={8} max={200} step={1} />
-->
<script>
  let {label, value = $bindable(), min, max, step = 1, class: kind = "", format = number => String(number)} = $props();
</script>

<label class="joined-control bar-slider {kind}">
  <span class="slider-label">{label}</span>
  <input type="range" {min} {max} {step} bind:value aria-label={label} />
  <output class="slider-value">{format(value)}</output>
</label>

<style>
  .bar-slider { display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--text-inset); min-width: var(--zero); }
  .slider-label { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; white-space: nowrap; }
  .slider-value { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--text); min-width: 4ch; text-align: right; flex: none; }
  input[type="range"] { flex: 1; min-width: var(--zero); height: var(--full); margin: var(--zero); background: transparent; appearance: none; cursor: pointer; outline: none; }
  input[type="range"]::-webkit-slider-runnable-track { height: var(--line-width); background: var(--strong-line); }
  input[type="range"]::-moz-range-track { height: var(--line-width); background: var(--strong-line); }
  input[type="range"]::-webkit-slider-thumb { appearance: none; width: calc(var(--toolbar-height) / 8); height: calc(var(--toolbar-height) / 2); margin-top: calc((var(--line-width) - var(--toolbar-height) / 2) / 2); background: var(--accent); border: var(--zero); border-radius: var(--zero); }
  input[type="range"]::-moz-range-thumb { width: calc(var(--toolbar-height) / 8); height: calc(var(--toolbar-height) / 2); background: var(--accent); border: var(--zero); border-radius: var(--zero); }
  .bar-slider:hover { background: var(--hover); }
</style>
