<!-- A labelled slider row. <Slider label="Field of view" min={50} max={120} step={1} value={fov} onchange={v => ...} format={v => `${v}`} /> -->
<script>
  let {label, help = "", min, max, step = 1, value, onchange, format = v => String(v)} = $props();
</script>

<label class="slider-row"><span title={help || undefined}>{label}</span><input type="range" {min} {max} {step} {value} aria-label={label} oninput={e => onchange(Number(e.currentTarget.value))} /><span class="readout">{format(value)}</span></label>
